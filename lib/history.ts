import type { Client, Payment } from './types';
import { diffDays, effectiveDate, monthKey, todayIn } from './schedule';

/** Um recebimento já confirmado, com o dia em que entrou. */
export interface Entry {
  id: string;
  day: string; // YYYY-MM-DD, no fuso do app
  payment: Payment;
  /** dias de atraso em relação à data combinada (0 = em dia) */
  lateDays: number;
}
export interface ClientGroup {
  clientId: string;
  client: Client | null;
  entries: Entry[]; // mais novo primeiro
}

/** Só o que foi recebido, do mais novo para o mais antigo. Sem data de confirmação, vale a data combinada. */
export function receivedEntries(payments: Payment[], timezone: string): Entry[] {
  return payments
    .filter((p) => p.status === 'received')
    .map((p) => {
      const agreed = effectiveDate(p);
      const day = p.received_at ? todayIn(timezone, new Date(p.received_at)) : agreed;
      return { id: p.id, day, payment: p, lateDays: Math.max(0, diffDays(day, agreed)) };
    })
    .sort((a, b) => b.day.localeCompare(a.day) || (b.payment.received_at ?? '').localeCompare(a.payment.received_at ?? '') || a.id.localeCompare(b.id));
}

/** Uma linha por cliente; quem pagou por último vem primeiro. */
export function groupByClient(entries: Entry[], clientById: Map<string, Client>): ClientGroup[] {
  const map = new Map<string, ClientGroup>();
  for (const e of entries) {
    const id = e.payment.client_id;
    const g = map.get(id) ?? { clientId: id, client: clientById.get(id) ?? null, entries: [] };
    g.entries.push(e);
    map.set(id, g);
  }
  return [...map.values()];
}

/** Meses que têm recebimento, do mais novo para o mais antigo. */
export function groupByMonth(entries: Entry[]): { month: string; entries: Entry[] }[] {
  const map = new Map<string, Entry[]>();
  for (const e of entries) {
    const m = monthKey(e.day);
    map.set(m, [...(map.get(m) ?? []), e]);
  }
  return [...map.entries()].map(([month, es]) => ({ month, entries: es }));
}

const norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
/** Busca por nome, sem ligar para acento nem maiúscula. */
export function matchesName(name: string, q: string): boolean {
  return norm(name).includes(norm(q));
}
