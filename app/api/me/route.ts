import { denyIfLoggedOut, json } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
export async function GET() {
  return denyIfLoggedOut() ?? json({ ok: true });
}
