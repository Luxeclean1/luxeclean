import { Pool } from 'pg';
import type { TeamPayment } from '../balance';

/**
 * Leitura do sistema de ponto (saídas). Usa um usuário que só consegue ler a visão
 * luxeclean_leitura.pagamentos (deploy/ponto-leitura.sql). Nada é gravado no ponto.
 */
const g = globalThis as unknown as { __lcPonto?: Pool };

export async function loadTeamPayments(): Promise<TeamPayment[] | null> {
  const url = process.env.PONTO_DATABASE_URL;
  if (!url) return null; // ponto não configurado
  const pool = g.__lcPonto ?? (g.__lcPonto = new Pool({ connectionString: url, max: 2, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30_000 }));
  if (!pool.listenerCount('error')) pool.on('error', (e) => console.error('ponto:', e.message));
  const r = await pool.query(
    'select user_id::text as person, nome, coalesce(hours,0)::float8 as hours, coalesce(amount,0)::float8 as amount, paid_at from luxeclean_leitura.pagamentos where paid_at is not null',
  );
  return r.rows.map((x) => ({ person: x.person, name: x.nome, hours: x.hours, amount: x.amount, paid_at: new Date(x.paid_at).toISOString() }));
}
