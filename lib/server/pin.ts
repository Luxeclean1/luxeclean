import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { migrate, pool } from './db';
import { passwordOk } from './auth';

/**
 * PIN numérico de acesso. Fica no banco só como hash (scrypt + sal).
 * Erros contam no banco (valem para qualquer IP e sobrevivem a reinício):
 * a cada 5 erros seguidos o login trava 5 min, 10 min, 20 min… até 24 h.
 */
export const PIN_MIN = 4;
export const PIN_MAX = 8;
const STEP = 5;

type Row = { pin_hash: string | null; pin_len: number | null; fails: number; locked_until: Date | null };

async function row(): Promise<Row> {
  await migrate();
  await pool.query('insert into auth_state (id) values (1) on conflict (id) do nothing');
  const r = await pool.query('select pin_hash, pin_len, fails, locked_until from auth_state where id = 1');
  return r.rows[0];
}

function hash(pin: string) {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}.${scryptSync(pin, salt, 32).toString('base64')}`;
}

function matches(pin: string, stored: string) {
  const [s, h] = stored.split('.');
  if (!s || !h) return false;
  const a = scryptSync(pin, Buffer.from(s, 'base64'), 32);
  const b = Buffer.from(h, 'base64');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** PINs fáceis demais de chutar. */
export function weakPin(pin: string): string | null {
  if (!new RegExp(`^\\d{${PIN_MIN},${PIN_MAX}}$`).test(pin)) return `Use de ${PIN_MIN} a ${PIN_MAX} números.`;
  if (/^(\d)\1+$/.test(pin)) return 'Números todos iguais são fáceis de adivinhar.';
  const d = pin.split('').map(Number);
  const up = d.every((v, i) => i === 0 || v === (d[i - 1] + 1) % 10);
  const down = d.every((v, i) => i === 0 || v === (d[i - 1] + 9) % 10);
  if (up || down) return 'Sequências como 1234 são fáceis de adivinhar.';
  return null;
}

export async function pinInfo() {
  const r = await row();
  const lockedFor = r.locked_until ? Math.max(0, Math.ceil((r.locked_until.getTime() - Date.now()) / 1000)) : 0;
  return { pinSet: !!r.pin_hash, pinLength: r.pin_len ?? 0, lockedFor };
}

export type Attempt = { ok: true } | { ok: false; lockedFor: number; left: number; justLocked: boolean };

/** Confere um PIN ou a senha de recuperação (.env), contando erros. */
export async function attempt(kind: 'pin' | 'password', value: string): Promise<Attempt> {
  const r = await row();
  const now = Date.now();
  if (r.locked_until && r.locked_until.getTime() > now) {
    return { ok: false, lockedFor: Math.ceil((r.locked_until.getTime() - now) / 1000), left: 0, justLocked: false };
  }
  const good = kind === 'pin' ? !!r.pin_hash && matches(value, r.pin_hash) : passwordOk(value);
  if (good) {
    await pool.query('update auth_state set fails = 0, locked_until = null where id = 1');
    return { ok: true };
  }
  const fails = r.fails + 1;
  const left = STEP - (fails % STEP);
  if (fails % STEP === 0) {
    const round = fails / STEP;
    const secs = Math.min(5 * 60 * 2 ** (round - 1), 24 * 3600);
    await pool.query('update auth_state set fails = $1, locked_until = $2 where id = 1', [fails, new Date(now + secs * 1000)]);
    return { ok: false, lockedFor: secs, left: 0, justLocked: true };
  }
  await pool.query('update auth_state set fails = $1 where id = 1', [fails]);
  return { ok: false, lockedFor: 0, left, justLocked: false };
}

export async function setPin(pin: string) {
  await row();
  await pool.query('update auth_state set pin_hash = $1, pin_len = $2, fails = 0, locked_until = null where id = 1', [hash(pin), pin.length]);
}

export async function checkCurrent(value: string): Promise<boolean> {
  const r = await row();
  if (r.pin_hash && /^\d+$/.test(value) && matches(value, r.pin_hash)) return true;
  return passwordOk(value);
}
