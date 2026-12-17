import { body, denyIfLoggedOut, json } from '@/lib/server/http';
import { checkCurrent, pinInfo, setPin, weakPin } from '@/lib/server/pin';

export const dynamic = 'force-dynamic';

/** Cria ou troca o PIN. Se já existe um, pede o atual (ou a senha de recuperação). */
export async function PUT(req: Request) {
  const deny = denyIfLoggedOut();
  if (deny) return deny;
  const b = await body<{ current?: string; pin?: string }>(req);
  const pin = typeof b?.pin === 'string' ? b.pin : '';
  const weak = weakPin(pin);
  if (weak) return json({ error: weak }, 400);
  const info = await pinInfo();
  if (info.pinSet && !(typeof b?.current === 'string' && (await checkCurrent(b.current)))) {
    return json({ error: 'PIN atual errado.' }, 403);
  }
  await setPin(pin);
  return json({ ok: true });
}
