import { denyIfLoggedOut, json } from '@/lib/server/http';
import * as wa from '@/lib/server/evolution';

export const dynamic = 'force-dynamic';
export async function POST() {
  const deny = denyIfLoggedOut();
  if (deny) return deny;
  await wa.logout();
  return json({ ok: true });
}
