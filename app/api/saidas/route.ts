import { denyIfLoggedOut, json } from '@/lib/server/http';
import { loadTeamPayments } from '@/lib/server/ponto';

export const dynamic = 'force-dynamic';

export async function GET() {
  const deny = denyIfLoggedOut();
  if (deny) return deny;
  try {
    const payments = await loadTeamPayments();
    return json(payments ? { connected: true, payments } : { connected: false, payments: [] });
  } catch (e) {
    console.error('ponto:', (e as Error).message);
    return json({ error: 'Não deu para ler o sistema de ponto.' }, 502);
  }
}
