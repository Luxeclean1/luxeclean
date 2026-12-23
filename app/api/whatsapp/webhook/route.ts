import { timingSafeEqual } from 'crypto';
import { pool, getSettings, migrate } from '@/lib/server/db';
import * as wa from '@/lib/server/evolution';
import { confirmReceived, markNotReceived, postponeOneDay } from '@/lib/server/actions';
import { POLL_OPTIONS, queueNextLate, sendNext } from '@/lib/server/reminders';
import { json } from '@/lib/server/http';
import { dateBR, money, todayIn } from '@/lib/schedule';
import { TIMEZONE } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Msg = {
  key?: { remoteJid?: string; remoteJidAlt?: string; senderPn?: string; participant?: string; fromMe?: boolean; id?: string };
  message?: {
    conversation?: string;
    extendedTextMessage?: { text?: string; contextInfo?: { stanzaId?: string } };
    pollUpdateMessage?: { pollCreationMessageKey?: { id?: string }; vote?: { selectedOptions?: unknown[] } };
  };
};

const digits = (s?: string) => (s || '').split('@')[0].replace(/\D/g, '');
function tokenOk(t: string | null) {
  const real = process.env.WEBHOOK_TOKEN || '';
  if (!t || !real || t.length !== real.length) return false;
  return timingSafeEqual(Buffer.from(t), Buffer.from(real));
}
function answerOf(text: string): 1 | 2 | 3 | null {
  const t = text.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  if (/^(1|sim|recebi|s)$/.test(t)) return 1;
  if (/^(2|nao|n|nao recebi)$/.test(t)) return 2;
  if (/^(3|adiar|depois)$/.test(t)) return 3;
  return null;
}

export async function POST(req: Request) {
  if (!tokenOk(new URL(req.url).searchParams.get('token'))) return json({ error: 'token' }, 401);
  let payload: { event?: string; data?: Msg | Msg[] } | null = null;
  try {
    payload = await req.json();
  } catch {
    return json({ ok: true });
  }
  const event = (payload?.event || '').toLowerCase().replace(/_/g, '.');
  if (event !== 'messages.upsert') return json({ ok: true });
  await migrate();
  const s = await getSettings();
  if (!s.admin_whatsapp) return json({ ok: true });
  const admin = s.admin_whatsapp.slice(-10);
  const list = Array.isArray(payload?.data) ? payload!.data : [payload?.data as Msg];

  for (const m of list) {
    if (!m?.key || m.key.fromMe) continue;
    if ((m.key.remoteJid || '').endsWith('@g.us')) continue;
    const from = [m.key.remoteJid, m.key.remoteJidAlt, m.key.senderPn, m.key.participant].map(digits);
    if (!from.some((d) => d && d.endsWith(admin))) continue; // só o administrador responde
    // voto na enquete: a Evolution entrega o nome da opção tocada
    const poll = m.message?.pollUpdateMessage;
    let pollAns: 1 | 2 | 3 | null = null;
    if (poll) {
      const chosen = (poll.vote?.selectedOptions ?? []).filter((x): x is string => typeof x === 'string');
      const i = POLL_OPTIONS.findIndex((o) => chosen.includes(o));
      if (i < 0) continue; // desmarcou ou não deu para ler: ignora
      pollAns = (i + 1) as 1 | 2 | 3;
    }
    const text = m.message?.conversation ?? m.message?.extendedTextMessage?.text ?? '';
    const quoted = poll?.pollCreationMessageKey?.id || m.message?.extendedTextMessage?.contextInfo?.stanzaId;
    const today = todayIn(TIMEZONE);

    const q = (
      await pool.query(
        quoted
          ? `select * from wa_questions where wa_message_id = $1 limit 1`
          : `select * from wa_questions where status = 'sent' and sent_at > now() - interval '20 hours' and $1::text is not null order by sent_at desc limit 1`,
        [quoted || today],
      )
    ).rows[0] as { id: number; payment_id: string; status: string; day: string; slot: string } | undefined;

    const ans = pollAns ?? answerOf(text);
    if (!q) continue;
    if (!ans) {
      await wa.sendText(s.admin_whatsapp, 'Não entendi 🙂 Toque numa opção da enquete (ou responda *1*, *2* ou *3*).');
      continue;
    }
    if (q.status === 'answered') {
      await wa.sendText(s.admin_whatsapp, 'Esse já foi registrado ✅');
      continue;
    }
    let reply = '';
    if (ans === 1) {
      const r = await confirmReceived(q.payment_id);
      reply = r ? `✅ Registrado: recebido de *${r.c.name}* (${money(r.p.amount, r.p.currency)}).${'late' in r && r.late ? ` Ainda ${r.late === 1 ? 'falta 1 atrasado' : `faltam ${r.late} atrasados`}.` : 'next' in r && r.next ? ` Próximo: ${dateBR(r.next)}.` : ''}` : '';
      if (r) await queueNextLate(r.c.id, q.day, q.slot);
    } else if (ans === 2) {
      const r = await markNotReceived(q.payment_id);
      reply = r ? `❌ Não recebido: *${r.c.name}* foi para *Atrasados* no app.` : '';
    } else {
      const r = await postponeOneDay(q.payment_id);
      reply = r ? `⏰ Adiado para amanhã: *${r.c.name}*.` : '';
    }
    await pool.query(`update wa_questions set status = 'answered', answered_at = now(), answer = $2 where id = $1`, [q.id, String(ans)]);
    if (reply) await wa.sendText(s.admin_whatsapp, reply);
    const more = await sendNext(today);
    if (!more) {
      const left = await pool.query(`select 1 from wa_questions where status in ('queued','sent') limit 1`);
      if (!left.rowCount) await wa.sendText(s.admin_whatsapp, '🎉 Tudo conferido por agora. Bom trabalho!');
    }
  }
  return json({ ok: true });
}
