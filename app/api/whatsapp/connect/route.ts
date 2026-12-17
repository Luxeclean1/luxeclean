import { denyIfLoggedOut, json } from '@/lib/server/http';
import * as wa from '@/lib/server/evolution';

export const dynamic = 'force-dynamic';
export async function POST() {
  const deny = denyIfLoggedOut();
  if (deny) return deny;
  try {
    return json(await wa.connect());
  } catch (e) {
    console.error('connect', e);
    return json({ error: 'Não deu para falar com o serviço do WhatsApp no servidor.' }, 502);
  }
}
