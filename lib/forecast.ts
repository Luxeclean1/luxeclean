import type { Client, Currency, Payment } from './types';
import { addDays, bucketOf, effectiveDate, nextDueDate, occurrencesBetween } from './schedule';

export type EntryKind = 'late' | 'open' | 'projected';

export interface Entry {
  key: string;
  date: string; // data em que deve entrar (atrasados: a data original)
  client: Client;
  amount: number;
  currency: Currency;
  kind: EntryKind;
  /** Recebimento real em aberto (tem botões). Os previstos não têm. */
  payment?: Payment;
}

/**
 * Tudo o que está para entrar: os atrasados e, para cada cliente ativo,
 * o recebimento em aberto e as próximas datas da frequência até `days` dias à frente.
 */
export function forecast(clients: Client[], payments: Payment[], today: string, days: number): Entry[] {
  const end = addDays(today, days);
  const active = new Map(clients.filter((c) => c.status === 'active').map((c) => [c.id, c]));
  const out: Entry[] = [];
  for (const p of payments) {
    const c = active.get(p.client_id);
    if (!c || p.status === 'received') continue;
    const eff = effectiveDate(p);
    const late = bucketOf(p, today) === 'late';
    if (late) out.push({ key: p.id, date: eff, client: c, amount: p.amount, currency: p.currency, kind: 'late', payment: p });
    else if (eff <= end) out.push({ key: p.id, date: eff, client: c, amount: p.amount, currency: p.currency, kind: 'open', payment: p });
    for (const d of occurrencesBetween(c, nextDueDate(p.due_date, c), today, end)) {
      if (!late && d === eff) continue;
      out.push({ key: `${c.id}:${d}`, date: d, client: c, amount: c.amount, currency: c.currency, kind: 'projected' });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
}

export const total = (xs: { amount: number }[]) => Math.round(xs.reduce((a, x) => a + x.amount, 0) * 100) / 100;
