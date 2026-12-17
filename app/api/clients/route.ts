import { deleteClient, saveClient } from '@/lib/server/db';
import { body, denyIfLoggedOut, isDate, isStr, json } from '@/lib/server/http';
import type { Client } from '@/lib/types';

export const dynamic = 'force-dynamic';
const FREQ = ['daily', 'every_x_days', 'weekly', 'biweekly', 'monthly_day'];

export async function PUT(req: Request) {
  const deny = denyIfLoggedOut();
  if (deny) return deny;
  const c = await body<Client>(req);
  if (
    !c || !isStr(c.id, 64) || !isStr(c.name, 80) || !c.name.trim() || !(Number(c.amount) > 0) ||
    !FREQ.includes(c.freq_type) || !isDate(c.first_due_date) || !isDate(c.next_due_date) ||
    !['active', 'paused'].includes(c.status) || !['BRL', 'GBP', 'USD'].includes(c.currency)
  ) return json({ error: 'Dados do cliente inválidos.' }, 400);
  await saveClient({ ...c, amount: Math.round(Number(c.amount) * 100) / 100 });
  return json({ ok: true });
}

export async function DELETE(req: Request) {
  const deny = denyIfLoggedOut();
  if (deny) return deny;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return json({ error: 'Falta o id.' }, 400);
  await deleteClient(id);
  return json({ ok: true });
}
