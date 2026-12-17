import type { Client, Currency, Payment } from './types';
import { bucketOf, effectiveDate, endOfMonth, monthKey, nextDueDate, occurrencesBetween, todayIn } from './schedule';

export interface Item {
  amount: number;
  currency: Currency;
}

/** Mês em que o recebimento foi confirmado, no fuso configurado. */
export function receivedMonth(p: Payment, timezone: string): string | null {
  if (!p.received_at) return null;
  return monthKey(todayIn(timezone, new Date(p.received_at)));
}

/** Os 3 números do topo. */
export function monthSummary(clients: Client[], payments: Payment[], today: string, timezone: string) {
  const active = new Map(clients.filter((c) => c.status === 'active').map((c) => [c.id, c]));
  const month = monthKey(today);
  const end = endOfMonth(today);

  const received: Item[] = payments.filter((p) => p.status === 'received' && receivedMonth(p, timezone) === month);

  const late: Item[] = [];
  const toReceive: Item[] = [];
  for (const p of payments) {
    const c = active.get(p.client_id);
    if (!c || p.status === 'received') continue;
    const b = bucketOf(p, today);
    if (b === 'late') late.push(p);
    else if (effectiveDate(p) <= end) toReceive.push(p);
    // próximas datas do mesmo cliente que ainda caem neste mês
    const more = occurrencesBetween(c, nextDueDate(p.due_date, c), today, end).length;
    for (let i = 0; i < more; i++) toReceive.push({ amount: c.amount, currency: c.currency });
  }
  return { received, toReceive, late };
}
