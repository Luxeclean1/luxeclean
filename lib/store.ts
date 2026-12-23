import { createClient as createSupabase, type SupabaseClient } from '@supabase/supabase-js';
import type { Client, Payment, Settings } from './types';
import { DEFAULT_SETTINGS } from './types';
import { TIMEZONE } from './types';
import { buildDemoData } from './demo';
import { missingDates } from './catchup';
import { todayIn } from './schedule';

/**
 * Camada de dados. O app só conversa com esta interface,
 * então dá para trocar o modo demonstração pelo Supabase sem mexer nas telas.
 */
export interface Store {
  mode: 'demo' | 'supabase' | 'server';
  load(): Promise<{ clients: Client[]; payments: Payment[]; settings: Settings }>;
  saveClient(c: Client): Promise<void>;
  deleteClient(id: string): Promise<void>;
  savePayment(p: Payment): Promise<void>;
  deletePayment(id: string): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  reset?(): Promise<void>;
}

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const hasSupabase = Boolean(supabaseUrl && supabaseKey);
/** App rodando no VPS, com banco próprio e login por senha. */
export const hasServer = process.env.NEXT_PUBLIC_BACKEND === 'server';

let sb: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!sb) sb = createSupabase(supabaseUrl, supabaseKey);
  return sb;
}

export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Vencimentos que passaram sem lançamento (no servidor próprio, quem faz isso é o servidor). */
function catchUp(clients: Client[], payments: Payment[]): Payment[] {
  const today = todayIn(TIMEZONE);
  return clients.flatMap((c) => {
    const dates = missingDates(c, payments.filter((p) => p.client_id === c.id), today);
    if (dates.length) c.next_due_date = dates[dates.length - 1];
    return dates.map((d) => ({
      id: newId(), client_id: c.id, due_date: d, amount: c.amount, currency: c.currency, status: 'pending' as const,
      received_at: null, postponed_to: null, source: 'app' as const, created_at: new Date().toISOString(),
    }));
  });
}

/* ---------- Modo demonstração: dados salvos no navegador ---------- */

const KEY = 'luxeclean:v3';

type DemoState = { clients: Client[]; payments: Payment[]; settings: Settings };

function readDemo(): DemoState | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DemoState) : null;
  } catch {
    return null;
  }
}

function writeDemo(s: DemoState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* navegador sem armazenamento: segue só em memória */
  }
}

export function localStore(): Store {
  let state: DemoState | null = null;
  const get = () => {
    if (!state) state = readDemo() ?? buildDemoData();
    return state;
  };
  const commit = () => state && writeDemo(state);
  const upsert = <T extends { id: string }>(list: T[], item: T) => {
    const i = list.findIndex((x) => x.id === item.id);
    if (i >= 0) list[i] = item;
    else list.push(item);
  };
  return {
    mode: 'demo',
    async load() {
      const s = get();
      s.payments.push(...catchUp(s.clients, s.payments));
      commit();
      return structuredClone(s);
    },
    async saveClient(c) {
      upsert(get().clients, c);
      commit();
    },
    async deleteClient(id) {
      const s = get();
      s.clients = s.clients.filter((c) => c.id !== id);
      s.payments = s.payments.filter((p) => p.client_id !== id);
      commit();
    },
    async savePayment(p) {
      upsert(get().payments, p);
      commit();
    },
    async deletePayment(pid) {
      const s = get();
      s.payments = s.payments.filter((p) => p.id !== pid);
      commit();
    },
    async saveSettings(settings) {
      get().settings = settings;
      commit();
    },
    async reset() {
      state = buildDemoData();
      commit();
    },
  };
}

/* ---------- Supabase: banco real com login ---------- */

export function supabaseStore(): Store {
  const db = supabase();
  const check = (error: { message: string } | null) => {
    if (error) throw new Error(error.message);
  };
  const num = <T extends { amount: number | string }>(r: T): T => ({ ...r, amount: Number(r.amount) });
  return {
    mode: 'supabase',
    async load() {
      const [c, p, s] = await Promise.all([
        db.from('clients').select('*').order('name'),
        db.from('payments').select('*'),
        db.from('settings').select('*').maybeSingle(),
      ]);
      check(c.error);
      check(p.error);
      check(s.error);
      let settings = s.data as Settings | null;
      if (!settings) {
        const ins = await db.from('settings').insert({ ...DEFAULT_SETTINGS }).select().single();
        check(ins.error);
        settings = ins.data as Settings;
      }
      const { user_id: _u, ...cleanSettings } = settings as Settings & { user_id?: string };
      const clients = (c.data ?? []).map(num) as Client[];
      const payments = (p.data ?? []).map(num) as Payment[];
      const added = catchUp(clients, payments);
      if (added.length) check((await db.from('payments').upsert(added)).error);
      return {
        clients,
        payments: [...payments, ...added],
        settings: cleanSettings,
      };
    },
    async saveClient(c) {
      check((await db.from('clients').upsert(c)).error);
    },
    async deleteClient(id) {
      check((await db.from('clients').delete().eq('id', id)).error);
    },
    async savePayment(p) {
      check((await db.from('payments').upsert(p)).error);
    },
    async deletePayment(pid) {
      check((await db.from('payments').delete().eq('id', pid)).error);
    },
    async saveSettings(s) {
      const { data } = await db.auth.getUser();
      check((await db.from('settings').upsert({ ...s, user_id: data.user?.id })).error);
    },
  };
}

/* ---------- Servidor próprio (VPS): rotas /api ---------- */

export function serverStore(): Store {
  const call = async (path: string, init?: RequestInit) => {
    const res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', cache: 'no-store' });
    if (res.status === 401) {
      window.location.reload();
      throw new Error('Sessão expirou');
    }
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `Erro ${res.status}`);
    return res.json();
  };
  return {
    mode: 'server',
    load: () => call('/api/data'),
    saveClient: (c) => call('/api/clients', { method: 'PUT', body: JSON.stringify(c) }),
    deleteClient: (id) => call(`/api/clients?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
    savePayment: (p) => call('/api/payments', { method: 'PUT', body: JSON.stringify(p) }),
    deletePayment: (id) => call(`/api/payments?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
    saveSettings: (st) => call('/api/settings', { method: 'PUT', body: JSON.stringify(st) }),
  };
}
