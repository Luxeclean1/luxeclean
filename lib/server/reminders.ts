import { catchUp, pool, getSettings, migrate } from './db';
import * as wa from './evolution';
import { dateBR, effectiveDate, money, todayIn } from '../schedule';
import { repeatLate } from '../forecast';
import { londonHM } from '../notify-time';
import type { Client, Payment } from '../types';
import { TIMEZONE } from '../types';
import { chargeMessage } from '../whatsapp/link';

/**
 * Lembretes do WhatsApp:
 * - nos horários da manhã e da tarde (Londres), entram na fila os recebimentos do dia e os atrasados;
 * - o sistema pergunta UM de cada vez no WhatsApp do administrador, como enquete de toque
 *   (Sim, recebi / Não recebi / Adiar 1 dia); digitar 1, 2 ou 3 também vale;
 * - quando chega a resposta, registra e manda a próxima pergunta.
 */
type Row = Payment & { name: string; client_status: string; whatsapp: string | null; auto_remind_client: boolean };

async function dueToday(today: string): Promise<Row[]> {
  const r = await pool.query(
    `select p.*, c.name, c.status as client_status, c.whatsapp, c.auto_remind_client
       from payments p join clients c on c.id = p.client_id
      where p.status <> 'received' and c.status = 'active'
        and coalesce(p.postponed_to, p.due_date) <= $1
      order by coalesce(p.postponed_to, p.due_date), c.name`,
    [today],
  );
  return r.rows.map((x) => ({ ...x, amount: Number(x.amount) }));
}

/** Opções da enquete, na ordem das respostas 1, 2 e 3. */
export const POLL_OPTIONS = ['✅ Sim, recebi', '❌ Não recebi', '⏰ Adiar 1 dia'] as const;

export function questionText(p: Row, today: string, owes = 0): string {
  const eff = effectiveDate(p);
  const when = eff < today ? `venceu ${dateBR(eff)}` : 'vence hoje';
  return `💰 ${p.name} · ${money(p.amount, p.currency)} (${when}). Já recebeu?${owes > 1 && eff < today ? ` Deve ${owes} pagamentos.` : ''}`;
}

/** Uma pergunta por cliente: o atrasado mais antigo e, se houver, o de hoje. Evita uma fila enorme. */
export function toAsk<T extends Payment>(rows: T[], today: string): T[] {
  const seen = new Set<string>();
  return rows.filter((p) => {
    if (effectiveDate(p) >= today) return true;
    if (seen.has(p.client_id)) return false;
    seen.add(p.client_id);
    return true;
  });
}

/** Recebeu um atrasado e ainda deve outro: a próxima pergunta é sobre ele. */
export async function queueNextLate(clientId: string, day: string, slot: string) {
  const today = todayIn(TIMEZONE);
  const p = (await dueToday(today)).find((x) => x.client_id === clientId && effectiveDate(x) < today);
  if (p) await pool.query('insert into wa_questions (payment_id, day, slot) values ($1, $2, $3) on conflict do nothing', [p.id, day, slot]);
}


/** Manda a próxima pergunta da fila, se nenhuma estiver esperando resposta. */
export async function sendNext(today = todayIn(TIMEZONE)): Promise<boolean> {
  const s = await getSettings();
  if (!s.admin_whatsapp) return false;
  // a fila vale até o próximo horário, mesmo virando a meia-noite
  const waiting = await pool.query(`select 1 from wa_questions where status = 'sent' and sent_at > now() - interval '20 hours' limit 1`);
  if (waiting.rowCount) return false;
  const q = await pool.query(
    `select q.id, q.payment_id from wa_questions q join payments p on p.id = q.payment_id
      where q.status = 'queued' and p.status <> 'received' order by q.id limit 1`,
  );
  if (!q.rowCount) return false;
  const rows = await dueToday(today);
  const p = rows.find((x) => x.id === q.rows[0].payment_id);
  if (!p) {
    await pool.query(`update wa_questions set status = 'skipped' where id = $1`, [q.rows[0].id]);
    return sendNext(today);
  }
  const msgId = await wa.sendPoll(s.admin_whatsapp, questionText(p, today, rows.filter((x) => x.client_id === p.client_id && effectiveDate(x) < today).length), [...POLL_OPTIONS]);
  await pool.query(`update wa_questions set status = 'sent', wa_message_id = $2, sent_at = now() where id = $1`, [q.rows[0].id, msgId]);
  return true;
}

/** Roda a cada minuto: dispara os horários que já passaram hoje. */
export async function tick(now = new Date()) {
  await migrate();
  const s = await getSettings();
  if (!s.admin_whatsapp) return;
  if ((await wa.state().catch(() => 'close')) !== 'open') return;
  const today = todayIn(TIMEZONE, now);
  const hm = londonHM(now);
  const slots = [s.reminder_time, s.reminder_time_pm].filter((t) => t && t <= hm).sort();
  if (!slots.length) return;
  const slot = slots[slots.length - 1];
  const ran = await pool.query('select 1 from wa_slots where day = $1 and slot = $2', [today, slot]);
  if (ran.rowCount) return sendNext(today).then(() => undefined);
  await pool.query('insert into wa_slots (day, slot) values ($1, $2) on conflict do nothing', [today, slot]);
  // perguntas antigas sem resposta dão lugar às novas
  await pool.query(`update wa_questions set status = 'skipped' where status in ('queued', 'sent')`);

  await catchUp(undefined, today);
  const rows = await dueToday(today);
  if (!rows.length) return;
  for (const p of toAsk(rows, today)) {
    await pool.query(
      `insert into wa_questions (payment_id, day, slot) values ($1, $2, $3) on conflict do nothing`,
      [p.id, today, slot],
    );
  }
  const total = rows.reduce((a, p) => a + p.amount, 0);
  const lates = rows.filter((p) => effectiveDate(p) < today);
  const late = lates.length;
  const repeat = repeatLate(lates);
  const warn = repeat.length
    ? `\n\n⚠️ *Atrasados mais de uma vez:*\n${repeat.slice(0, 15).map((r) => `• ${r.name}: ${r.n} pagamentos, ${money(r.total, rows[0].currency)}`).join('\n')}${repeat.length > 15 ? `\n• e mais ${repeat.length - 15}` : ''}\n`
    : '';
  await wa.sendText(
    s.admin_whatsapp,
    `${slot < '12:00' ? 'Bom dia' : 'Boa tarde'}! ☀️ *LuxeClean*\n${rows.length} ${rows.length === 1 ? 'recebimento' : 'recebimentos'} para conferir hoje (${money(Math.round(total * 100) / 100, rows[0].currency)})${late ? `, ${late} em atraso` : ''}.${warn}\nVou perguntar um de cada vez: é só tocar na opção.`,
  );
  await sendNext(today);

  // lembrete direto para o cliente (opcional, só de manhã e só no dia do vencimento)
  if (slot === [s.reminder_time, s.reminder_time_pm].sort()[0]) {
    for (const p of rows) {
      if (!p.auto_remind_client || !p.whatsapp || effectiveDate(p) !== today) continue;
      const done = await pool.query('select 1 from wa_client_reminders where payment_id = $1 and day = $2', [p.id, today]);
      if (done.rowCount) continue;
      await wa.sendText(p.whatsapp, chargeMessage({ name: p.name } as Client, p)).catch(() => undefined);
      await pool.query('insert into wa_client_reminders (payment_id, day) values ($1, $2) on conflict do nothing', [p.id, today]);
    }
  }
}
