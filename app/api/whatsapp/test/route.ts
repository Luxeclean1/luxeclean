import { denyIfLoggedOut, json } from '@/lib/server/http';
import * as wa from '@/lib/server/evolution';
import { getSettings, migrate, pool } from '@/lib/server/db';
import { sendNext } from '@/lib/server/reminders';
import { todayIn } from '@/lib/schedule';
import { TIMEZONE } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Teste: manda a mensagem de abertura e já faz a fila de perguntas de hoje, como no horário real. */
export async function POST() {
  const deny = denyIfLoggedOut();
  if (deny) return deny;
  await migrate();
  const s = await getSettings();
  if (!s.admin_whatsapp) return json({ error: 'Salve o seu número primeiro.' }, 400);
  if ((await wa.state().catch(() => 'close')) !== 'open') return json({ error: 'Conecte o WhatsApp remetente primeiro.' }, 400);
  const today = todayIn(TIMEZONE);
  try {
    await pool.query(`update wa_questions set status = 'skipped' where status in ('queued','sent')`);
    const rows = await pool.query(
      `select p.id from payments p join clients c on c.id = p.client_id
        where p.status <> 'received' and c.status = 'active' and coalesce(p.postponed_to, p.due_date) <= $1
        order by coalesce(p.postponed_to, p.due_date)`,
      [today],
    );
    for (const r of rows.rows) {
      await pool.query(`insert into wa_questions (payment_id, day, slot) values ($1, $2, 'teste') on conflict (payment_id, day, slot) do update set status = 'queued', wa_message_id = null`, [r.id, today]);
    }
    await wa.sendText(
      s.admin_whatsapp,
      rows.rowCount
        ? `🧪 *Teste do LuxeClean*\nTem ${rows.rowCount} ${rows.rowCount === 1 ? 'recebimento' : 'recebimentos'} para conferir hoje. Vou perguntar um de cada vez: toque na opção da enquete, vale de verdade e o app atualiza.`
        : '🧪 *Teste do LuxeClean*\nTudo certo com o WhatsApp! Hoje não há recebimentos para conferir.',
    );
    await sendNext(today);
    return json({ ok: true, count: rows.rowCount });
  } catch (e) {
    console.error('test', e);
    return json({ error: 'O WhatsApp não aceitou a mensagem. Confira o número.' }, 502);
  }
}
