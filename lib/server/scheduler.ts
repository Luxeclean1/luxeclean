import { migrate } from './db';
import { tick } from './reminders';

const g = globalThis as unknown as { __lcScheduler?: boolean };
if (process.env.DATABASE_URL && !g.__lcScheduler) {
  g.__lcScheduler = true;
  migrate().catch((e) => console.error('migrate', e));
  const run = () => tick().catch((e) => console.error('lembretes', e?.message || e));
  setTimeout(run, 15_000);
  setInterval(run, 60_000);
}
