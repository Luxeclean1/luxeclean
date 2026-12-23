import { Pool, type PoolClient } from 'pg';
import type { Client, Payment, Settings } from '../types';
import { DEFAULT_SETTINGS, TIMEZONE } from '../types';
import { randomUUID } from 'crypto';
import { lastRow, missingDates } from '../catchup';
import { todayIn } from '../schedule';

/** Conexão com o PostgreSQL do VPS (DATABASE_URL no .env do servidor). */
const g = globalThis as unknown as { __lcPool?: Pool; __lcMigrated?: Promise<void> };
export const pool: Pool = g.__lcPool ?? (g.__lcPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 }));

const SCHEMA = `
create table if not exists clients (
  id text primary key,
  name text not null,
  whatsapp text,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'GBP',
  freq_type text not null,
  freq_value int,
  first_due_date text not null,
  next_due_date text not null,
  color text not null,
  emoji text not null default '',
  notes text,
  status text not null default 'active',
  auto_remind_client boolean not null default false,
  created_at text not null
);
create table if not exists payments (
  id text primary key,
  client_id text not null references clients(id) on delete cascade,
  due_date text not null,
  amount numeric(12,2) not null,
  currency text not null,
  status text not null,
  received_at text,
  postponed_to text,
  source text not null default 'app',
  created_at text not null
);
create index if not exists payments_client_idx on payments(client_id);
create table if not exists settings (id int primary key default 1, data jsonb not null);
-- perguntas enviadas no WhatsApp: uma por recebimento, por horário do dia
create table if not exists wa_questions (
  id serial primary key,
  payment_id text not null references payments(id) on delete cascade,
  day text not null,
  slot text not null,
  status text not null default 'queued',
  wa_message_id text,
  sent_at timestamptz,
  answered_at timestamptz,
  answer text,
  unique (payment_id, day, slot)
);
create table if not exists auth_state (id int primary key default 1, pin_hash text, pin_len int, fails int not null default 0, locked_until timestamptz);
create table if not exists wa_slots (day text not null, slot text not null, ran_at timestamptz not null default now(), primary key (day, slot));
create table if not exists wa_client_reminders (payment_id text not null references payments(id) on delete cascade, day text not null, sent_at timestamptz not null default now(), primary key (payment_id, day));
`;

export function migrate(): Promise<void> {
  if (!g.__lcMigrated) g.__lcMigrated = pool.query(SCHEMA).then(() => undefined);
  return g.__lcMigrated;
}

const num = <T extends { amount: unknown }>(r: T) => ({ ...r, amount: Number(r.amount) });

export async function loadAll() {
  await migrate();
  await catchUp().catch((e) => console.error('vencimentos', e));
  const [c, p, s] = await Promise.all([
    pool.query('select * from clients order by name'),
    pool.query('select * from payments'),
    pool.query('select data from settings where id = 1'),
  ]);
  return {
    clients: c.rows.map(num) as Client[],
    payments: p.rows.map(num) as Payment[],
    settings: { ...DEFAULT_SETTINGS, ...(s.rows[0]?.data ?? {}), timezone: TIMEZONE } as Settings,
  };
}

export async function getSettings(): Promise<Settings> {
  await migrate();
  const s = await pool.query('select data from settings where id = 1');
  return { ...DEFAULT_SETTINGS, ...(s.rows[0]?.data ?? {}), timezone: TIMEZONE };
}

export async function saveSettings(s: Settings) {
  await migrate();
  await pool.query(
    'insert into settings (id, data) values (1, $1) on conflict (id) do update set data = excluded.data',
    [JSON.stringify({ ...s, timezone: TIMEZONE })],
  );
}

const CLIENT_COLS = ['id', 'name', 'whatsapp', 'amount', 'currency', 'freq_type', 'freq_value', 'first_due_date', 'next_due_date', 'color', 'emoji', 'notes', 'status', 'auto_remind_client', 'created_at'] as const;
const PAYMENT_COLS = ['id', 'client_id', 'due_date', 'amount', 'currency', 'status', 'received_at', 'postponed_to', 'source', 'created_at'] as const;

function upsertSql(table: string, cols: readonly string[]) {
  const ph = cols.map((_, i) => `$${i + 1}`).join(', ');
  const upd = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ');
  return `insert into ${table} (${cols.join(', ')}) values (${ph}) on conflict (id) do update set ${upd}`;
}

export async function saveClient(c: Client, db: Pool | PoolClient = pool) {
  await migrate();
  await db.query(upsertSql('clients', CLIENT_COLS), CLIENT_COLS.map((k) => (c as unknown as Record<string, unknown>)[k] ?? null));
}
export async function savePayment(p: Payment, db: Pool | PoolClient = pool) {
  await migrate();
  await db.query(upsertSql('payments', PAYMENT_COLS), PAYMENT_COLS.map((k) => (p as unknown as Record<string, unknown>)[k] ?? null));
}
export async function deleteClient(id: string) {
  await migrate();
  await pool.query('delete from clients where id = $1', [id]);
}
export async function deletePayment(id: string) {
  await migrate();
  await pool.query('delete from payments where id = $1', [id]);
}

/** Lança um vencimento, a não ser que o cliente já tenha um nessa data (dois aparelhos abertos não duplicam). */
export async function insertDue(p: Payment): Promise<boolean> {
  await migrate();
  const db = await pool.connect();
  try {
    await db.query('begin');
    await db.query('select 1 from clients where id = $1 for update', [p.client_id]);
    const has = await db.query('select 1 from payments where client_id = $1 and due_date = $2 limit 1', [p.client_id, p.due_date]);
    if (!has.rowCount) await savePayment(p, db);
    await db.query('commit');
    return !has.rowCount;
  } catch (e) {
    await db.query('rollback').catch(() => undefined);
    throw e;
  } finally {
    db.release();
  }
}

/** Cada vencimento que passou sem pagamento vira um atrasado próprio, e sempre fica um próximo em aberto. */
export async function catchUp(clientId?: string, today = todayIn(TIMEZONE)) {
  await migrate();
  const cs = (await pool.query(`select * from clients where status = 'active' and ($1::text is null or id = $1)`, [clientId ?? null])).rows.map(num) as Client[];
  if (!cs.length) return;
  const rows = (await pool.query('select client_id, due_date, status from payments where client_id = any($1)', [cs.map((c) => c.id)])).rows as Pick<Payment, 'client_id' | 'due_date' | 'status'>[];
  const by = new Map<string, typeof rows>();
  for (const r of rows) by.set(r.client_id, [...(by.get(r.client_id) ?? []), r]);
  for (const c of cs) {
    const mine = by.get(c.id) ?? [];
    const dates = missingDates(c, mine, today);
    for (const d of dates) {
      await insertDue({
        id: randomUUID(), client_id: c.id, due_date: d, amount: c.amount, currency: c.currency, status: 'pending',
        received_at: null, postponed_to: null, source: 'app', created_at: new Date().toISOString(),
      });
    }
    const next = dates[dates.length - 1] ?? lastRow(mine)?.due_date;
    if (next && next !== c.next_due_date) await pool.query('update clients set next_due_date = $2 where id = $1', [c.id, next]);
  }
}
