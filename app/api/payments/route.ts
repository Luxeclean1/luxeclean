import { deletePayment, savePayment } from '@/lib/server/db';
import { body, denyIfLoggedOut, isDate, isStr, json } from '@/lib/server/http';
import type { Payment } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request) {
  const deny = denyIfLoggedOut();
  if (deny) return deny;
  const p = await body<Payment>(req);
  if (
    !p || !isStr(p.id, 64) || !isStr(p.client_id, 64) || !isDate(p.due_date) || !(Number(p.amount) > 0) ||
    !['pending', 'overdue', 'received', 'postponed'].includes(p.status) || (p.postponed_to !== null && !isDate(p.postponed_to))
  ) return json({ error: 'Dados do pagamento inválidos.' }, 400);
  await savePayment(p);
  return json({ ok: true });
}

export async function DELETE(req: Request) {
  const deny = denyIfLoggedOut();
  if (deny) return deny;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return json({ error: 'Falta o id.' }, 400);
  await deletePayment(id);
  return json({ ok: true });
}
