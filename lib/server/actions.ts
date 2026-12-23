import { catchUp, pool, savePayment } from './db';
import { addDays, todayIn } from '../schedule';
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
  await savePayment({ ...x.p, status: 'received', received_at: new Date().toISOString(), source: 'whatsapp' });
  await catchUp(x.c.id);
  const today = todayIn(TIMEZONE);
  const open = (
    await pool.query(`select due_date, coalesce(postponed_to, due_date) as eff from payments where client_id = $1 and status <> 'received' order by eff`, [x.c.id])
  ).rows as { due_date: string; eff: string }[];
  return { ...x, next: open.find((o) => o.eff >= today)?.eff, late: open.filter((o) => o.eff < today).length };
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
