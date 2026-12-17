import { randomUUID } from 'crypto';
import { pool, saveClient, savePayment } from './db';
import { addDays, nextDueDate, todayIn } from '../schedule';
import type { Client, Payment } from '../types';
import { TIMEZONE } from '../types';

/** As mesmas regras do app, do lado do servidor (respostas pelo WhatsApp). */
async function load(paymentId: string) {
  const p = (await pool.query('select * from payments where id = $1', [paymentId])).rows[0] as Payment | undefined;
  if (!p) return null;
  const c = (await pool.query('select * from clients where id = $1', [p.client_id])).rows[0] as Client | undefined;
  if (!c) return null;
  return { p: { ...p, amount: Number(p.amount) }, c: { ...c, amount: Number(c.amount) } };
}

export async function confirmReceived(paymentId: string) {
  const x = await load(paymentId);
  if (!x || x.p.status === 'received') return x;
  const next = nextDueDate(x.p.due_date, x.c);
  await savePayment({ ...x.p, status: 'received', received_at: new Date().toISOString(), source: 'whatsapp' });
  await savePayment({
    id: randomUUID(), client_id: x.c.id, due_date: next, amount: x.c.amount, currency: x.c.currency,
    status: 'pending', received_at: null, postponed_to: null, source: 'app', created_at: new Date().toISOString(),
  });
  await saveClient({ ...x.c, next_due_date: next });
  return { ...x, next };
}

export async function markNotReceived(paymentId: string) {
  const x = await load(paymentId);
  if (!x || x.p.status === 'received') return x;
  await savePayment({ ...x.p, status: 'overdue' });
  return x;
}

export async function postponeOneDay(paymentId: string) {
  const x = await load(paymentId);
  if (!x || x.p.status === 'received') return x;
  const to = addDays(todayIn(TIMEZONE), 1);
  await savePayment({ ...x.p, status: 'postponed', postponed_to: to });
  return { ...x, to };
}
