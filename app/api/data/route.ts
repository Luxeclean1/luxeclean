import { loadAll } from '@/lib/server/db';
import { denyIfLoggedOut, json } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
export async function GET() {
  return denyIfLoggedOut() ?? json(await loadAll());
}
