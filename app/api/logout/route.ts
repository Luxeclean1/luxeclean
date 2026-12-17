import { cookies } from 'next/headers';
import { COOKIE } from '@/lib/server/auth';
import { json } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
export async function POST() {
  cookies().delete(COOKIE);
  return json({ ok: true });
}
