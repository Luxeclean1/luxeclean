import { cookies } from 'next/headers';
import { COOKIE, cookieOptions, makeSession } from '@/lib/server/auth';
import { body, json } from '@/lib/server/http';
import { attempt, pinInfo } from '@/lib/server/pin';
import { getSettings } from '@/lib/server/db';
import * as wa from '@/lib/server/evolution';

export const dynamic = 'force-dynamic';

/** O que a tela de login precisa saber: se já tem PIN, quantos dígitos e se está travado. */
export async function GET() {
  return json(await pinInfo());
}

function waitText(secs: number) {
  if (secs >= 3600) return `${Math.round(secs / 3600)} h`;
  return `${Math.max(1, Math.round(secs / 60))} min`;
}

async function alertAdmin(secs: number) {
  try {
    const s = await getSettings();
    if (!s.admin_whatsapp || (await wa.state()) !== 'open') return;
    await wa.sendText(s.admin_whatsapp, `⚠️ LuxeClean: várias tentativas erradas de entrar no painel. O acesso ficou travado por ${waitText(secs)}. Se não foi você, troque o PIN em Ajustes.`);
  } catch {
    /* aviso é só um extra */
  }
}

export async function POST(req: Request) {
  const b = await body<{ pin?: string; password?: string }>(req);
  const kind = typeof b?.pin === 'string' ? 'pin' : 'password';
  const value = (kind === 'pin' ? b?.pin : b?.password) ?? '';
  if (!value || value.length > 200) return json({ error: kind === 'pin' ? 'Digite o PIN.' : 'Digite a senha.' }, 400);

  const r = await attempt(kind, value);
  if (!r.ok) {
    if (r.justLocked) void alertAdmin(r.lockedFor);
    if (r.lockedFor) return json({ error: `Muitas tentativas. Tente de novo em ${waitText(r.lockedFor)}.`, lockedFor: r.lockedFor }, 429);
    const what = kind === 'pin' ? 'PIN errado' : 'Senha errada';
    return json({ error: r.left <= 2 ? `${what}. Mais ${r.left} ${r.left === 1 ? 'tentativa' : 'tentativas'} antes de travar.` : `${what}.` }, 401);
  }
  cookies().set(COOKIE, makeSession(), cookieOptions);
  return json({ ok: true, ...(await pinInfo()) });
}
