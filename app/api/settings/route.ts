import { saveSettings } from '@/lib/server/db';
import { body, denyIfLoggedOut, json } from '@/lib/server/http';
import type { Settings } from '@/lib/types';

export const dynamic = 'force-dynamic';
const HM = /^\d{2}:\d{2}$/;

export async function PUT(req: Request) {
  const deny = denyIfLoggedOut();
  if (deny) return deny;
  const s = await body<Settings>(req);
  if (!s || !HM.test(s.reminder_time) || !HM.test(s.reminder_time_pm) || (s.admin_whatsapp !== null && !/^\d{10,15}$/.test(s.admin_whatsapp)))
    return json({ error: 'Ajustes inválidos.' }, 400);
  await saveSettings(s);
  return json({ ok: true });
}
