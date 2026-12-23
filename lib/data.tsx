'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Client, ClientInput, Payment, Settings } from './types';
import { DEFAULT_SETTINGS, TIMEZONE } from './types';
import { recolor } from './colors';
import { effectiveDate, nextDueDate, normalizeFirstDate, todayIn } from './schedule';
import { hasServer, hasSupabase, localStore, newId, serverStore, supabaseStore, type Store } from './store';

export interface Toast {
  id: number;
  text: string;
  tone?: 'success' | 'info' | 'danger';
  undo?: () => void;
}

interface DataCtx {
  ready: boolean;
  mode: Store['mode'];
  clients: Client[];
  payments: Payment[];
  settings: Settings;
  today: string;
  clientById: Map<string, Client>;
  toasts: Toast[];
  toast(t: Omit<Toast, 'id'>): void;
  dismissToast(id: number): void;
  addClient(input: ClientInput): Promise<void>;
  updateClient(id: string, input: ClientInput): Promise<void>;
  setPaused(id: string, paused: boolean): Promise<void>;
  removeClient(id: string): Promise<void>;
  confirmReceived(paymentId: string): Promise<void>;
  markNotReceived(paymentId: string): Promise<void>;
  postpone(paymentId: string, date: string): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  resetDemo(): Promise<void>;
}

const Ctx = createContext<DataCtx | null>(null);

export function useData(): DataCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useData fora do DataProvider');
  return c;
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const store = useMemo<Store>(() => (hasServer ? serverStore() : hasSupabase ? supabaseStore() : localStore()), []);
  const [ready, setReady] = useState(false);
  const [clients, setClients] = useState<Client[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [today, setToday] = useState(() => todayIn(DEFAULT_SETTINGS.timezone));
  const toastSeq = useRef(0);

  // refs para as ações sempre lerem o estado mais novo
  const ref = useRef({ clients, payments, settings });
  ref.current = { clients, payments, settings };

  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++toastSeq.current;
    setToasts((xs) => [...xs.slice(-2), { ...t, id }]);
    setTimeout(() => setToasts((xs) => xs.filter((x) => x.id !== id)), t.undo ? 6000 : 3500);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((xs) => xs.filter((x) => x.id !== id)), []);

  const reload = useCallback(async () => {
    const d = await store.load();
    setClients(d.clients.map(recolor));
    setPayments(d.payments);
    setSettings({ ...DEFAULT_SETTINGS, ...d.settings, timezone: TIMEZONE });
    setToday(todayIn(TIMEZONE));
    setReady(true);
  }, [store]);

  useEffect(() => {
    reload().catch((e) => {
      console.error(e);
      toast({ text: 'Não deu para carregar os dados. Confira a conexão.', tone: 'danger' });
      setReady(true);
    });
  }, [reload, toast]);

  // no servidor: o que você responde no WhatsApp aparece sozinho (a cada 20 s e ao voltar para o app)
  useEffect(() => {
    if (!hasServer) return;
    let busy = false;
    const pull = async () => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const d = await store.load();
        setClients(d.clients.map(recolor));
        setPayments(d.payments);
      } catch {
        /* tenta de novo no próximo ciclo */
      } finally {
        busy = false;
      }
    };
    const t = setInterval(pull, 20_000);
    document.addEventListener('visibilitychange', pull);
    window.addEventListener('focus', pull);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', pull);
      window.removeEventListener('focus', pull);
    };
  }, [store]);

  // vira o dia sozinho se o app ficar aberto
  useEffect(() => {
    const t = setInterval(() => setToday(todayIn(TIMEZONE)), 60_000);
    return () => clearInterval(t);
  }, []);

  // modo escuro
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.dark_mode);
  }, [settings.dark_mode]);

  /** Aplica a mudança na tela na hora e salva em seguida; se falhar, recarrega. */
  const persist = useCallback(
    async (work: () => Promise<void>) => {
      try {
        await work();
      } catch (e) {
        console.error(e);
        toast({ text: 'Não deu para salvar. Tente de novo.', tone: 'danger' });
        await reload().catch(() => undefined);
      }
    },
    [reload, toast],
  );

  const putClient = (c: Client) => setClients((xs) => upsert(xs, c));
  const putPayment = (p: Payment) => setPayments((xs) => upsert(xs, p));
  const openPaymentOf = (clientId: string) =>
    ref.current.payments
      .filter((p) => p.client_id === clientId && p.status !== 'received')
      .sort((a, b) => effectiveDate(a).localeCompare(effectiveDate(b)))[0];

  const addClient = useCallback(
    async (input: ClientInput) => {
      const first = normalizeFirstDate(input.first_due_date, input.freq_type, input.freq_value);
      const c: Client = {
        ...input,
        id: newId(),
        first_due_date: first,
        next_due_date: first,
        status: 'active',
        created_at: new Date().toISOString(),
      };
      const p: Payment = newPayment(c, first);
      putClient(c);
      putPayment(p);
      await persist(async () => {
        await store.saveClient(c);
        await store.savePayment(p);
      });
      toast({ text: `${c.name} cadastrado`, tone: 'success' });
    },
    [persist, store, toast],
  );

  const updateClient = useCallback(
    async (id: string, input: ClientInput) => {
      const old = ref.current.clients.find((c) => c.id === id);
      if (!old) return;
      const first = normalizeFirstDate(input.first_due_date, input.freq_type, input.freq_value);
      const c: Client = { ...old, ...input, first_due_date: first, status: old.status };
      const open = openPaymentOf(id);
      let p: Payment | undefined;
      if (open) {
        p = { ...open, amount: c.amount, currency: c.currency };
        // trocou a data do primeiro recebimento: o recebimento em aberto passa a ser nessa data
        if (first !== old.first_due_date) {
          p = { ...p, due_date: first, postponed_to: null, status: 'pending' };
          c.next_due_date = first;
        }
      }
      putClient(c);
      if (p) putPayment(p);
      await persist(async () => {
        await store.saveClient(c);
        if (p) await store.savePayment(p);
      });
      toast({ text: 'Alterações salvas', tone: 'success' });
    },
    [persist, store, toast],
  );

  const setPaused = useCallback(
    async (id: string, paused: boolean) => {
      const old = ref.current.clients.find((c) => c.id === id);
      if (!old) return;
      const c: Client = { ...old, status: paused ? 'paused' : 'active' };
      let p: Payment | undefined;
      const open = openPaymentOf(id);
      if (!paused && open) {
        // ao reativar, pula os períodos em que o cliente ficou pausado
        const t = todayIn(TIMEZONE);
        let d = effectiveDate(open);
        let guard = 0;
        while (d < t && guard++ < 1000) d = nextDueDate(d, c);
        if (d !== effectiveDate(open)) {
          p = { ...open, due_date: d, postponed_to: null, status: 'pending' };
          c.next_due_date = d;
        }
      }
      putClient(c);
      if (p) putPayment(p);
      await persist(async () => {
        await store.saveClient(c);
        if (p) await store.savePayment(p);
      });
      toast({ text: paused ? `${c.name} pausado` : `${c.name} reativado`, tone: 'info' });
    },
    [persist, store, toast],
  );

  const removeClient = useCallback(
    async (id: string) => {
      const c = ref.current.clients.find((x) => x.id === id);
      setClients((xs) => xs.filter((x) => x.id !== id));
      setPayments((xs) => xs.filter((x) => x.client_id !== id));
      await persist(() => store.deleteClient(id));
      toast({ text: `${c?.name ?? 'Cliente'} excluído`, tone: 'info' });
    },
    [persist, store, toast],
  );

  const confirmReceived = useCallback(
    async (paymentId: string) => {
      const p = ref.current.payments.find((x) => x.id === paymentId);
      const c = p && ref.current.clients.find((x) => x.id === p.client_id);
      if (!p || !c) return;
      const received: Payment = { ...p, status: 'received', received_at: new Date().toISOString() };
      // regra 1: a próxima data conta a partir do vencimento original
      const next = nextDueDate(p.due_date, c);
      const nextPayment = newPayment(c, next);
      const updatedClient: Client = { ...c, next_due_date: next };
      putPayment(received);
      putPayment(nextPayment);
      putClient(updatedClient);
      await persist(async () => {
        await store.savePayment(received);
        await store.savePayment(nextPayment);
        await store.saveClient(updatedClient);
      });
      toast({
        text: `Recebido de ${c.name}`,
        tone: 'success',
        undo: () => {
          setPayments((xs) => upsert(xs.filter((x) => x.id !== nextPayment.id), p));
          putClient(c);
          persist(async () => {
            await store.deletePayment(nextPayment.id);
            await store.savePayment(p);
            await store.saveClient(c);
          });
        },
      });
    },
    [persist, store, toast],
  );

  const markNotReceived = useCallback(
    async (paymentId: string) => {
      const p = ref.current.payments.find((x) => x.id === paymentId);
      if (!p) return;
      const u: Payment = { ...p, status: 'overdue' };
      putPayment(u);
      await persist(() => store.savePayment(u));
      toast({ text: 'Marcado como atrasado', tone: 'danger', undo: () => {
        putPayment(p);
        persist(() => store.savePayment(p));
      } });
    },
    [persist, store, toast],
  );

  const postpone = useCallback(
    async (paymentId: string, date: string) => {
      const p = ref.current.payments.find((x) => x.id === paymentId);
      if (!p) return;
      const u: Payment = { ...p, status: 'postponed', postponed_to: date };
      putPayment(u);
      await persist(() => store.savePayment(u));
      toast({ text: `Adiado para ${date.split('-').reverse().slice(0, 2).join('/')}`, tone: 'info' });
    },
    [persist, store, toast],
  );

  const saveSettings = useCallback(
    async (s: Settings) => {
      const fixed = { ...s, timezone: TIMEZONE };
      setSettings(fixed);
      await persist(() => store.saveSettings(fixed));
    },
    [persist, store],
  );

  const resetDemo = useCallback(async () => {
    await store.reset?.();
    await reload();
    toast({ text: 'Dados de exemplo restaurados', tone: 'info' });
  }, [reload, store, toast]);

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const value: DataCtx = {
    ready,
    mode: store.mode,
    clients,
    payments,
    settings,
    today,
    clientById,
    toasts,
    toast,
    dismissToast,
    addClient,
    updateClient,
    setPaused,
    removeClient,
    confirmReceived,
    markNotReceived,
    postpone,
    saveSettings,
    resetDemo,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function upsert<T extends { id: string }>(xs: T[], item: T): T[] {
  const i = xs.findIndex((x) => x.id === item.id);
  if (i < 0) return [...xs, item];
  const copy = xs.slice();
  copy[i] = item;
  return copy;
}

function newPayment(c: Client, due: string): Payment {
  return {
    id: newId(),
    client_id: c.id,
    due_date: due,
    amount: c.amount,
    currency: c.currency,
    status: 'pending',
    received_at: null,
    postponed_to: null,
    source: 'app',
    created_at: new Date().toISOString(),
  };
}
