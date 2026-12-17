import { denyIfLoggedOut, json } from '@/lib/server/http';
import * as wa from '@/lib/server/evolution';

export const dynamic = 'force-dynamic';
export async function GET() {
  const deny = denyIfLoggedOut();
  if (deny) return deny;
  try {
    const state = await wa.state();
    return json({ state, number: state === 'open' ? await wa.ownerNumber() : null });
  } catch {
    return json({ state: 'offline' });
  }
}
