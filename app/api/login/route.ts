import { cookies } from 'next/headers';
import { COOKIE, cookieOptions, makeSession, passwordOk } from '@/lib/server/auth';
import { body, json } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
const tries = new Map<string, { n: number; until: number }>();

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const t = tries.get(ip);
  if (t && t.until > Date.now()) return json({ error: 'Muitas tentativas. Espere 5 minutos.' }, 429);
  const b = await body<{ password?: string }>(req);
  if (!b?.password || !passwordOk(b.password)) {
    const n = (t?.n ?? 0) + 1;
    tries.set(ip, { n, until: n >= 5 ? Date.now() + 5 * 60_000 : 0 });
    return json({ error: 'Senha errada.' }, 401);
  }
  tries.delete(ip);
  cookies().set(COOKIE, makeSession(), cookieOptions);
  return json({ ok: true });
}
