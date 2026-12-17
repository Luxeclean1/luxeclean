import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Login de um administrador só: senha no .env (ADMIN_PASSWORD) e
 * cookie assinado (SESSION_SECRET), válido por 60 dias.
 */
export const COOKIE = 'lc_session';
const MAX_AGE = 60 * 24 * 3600;

function sign(v: string) {
  return createHmac('sha256', process.env.SESSION_SECRET || 'dev-secret').update(v).digest('base64url');
}

export function makeSession(): string {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const v = `admin.${exp}`;
  return `${v}.${sign(v)}`;
}

export function validSession(token: string | undefined): boolean {
  if (!token) return false;
  const i = token.lastIndexOf('.');
  if (i < 0) return false;
  const v = token.slice(0, i);
  const sig = token.slice(i + 1);
  const good = sign(v);
  if (sig.length !== good.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return false;
  const exp = Number(v.split('.')[1]);
  return Number.isFinite(exp) && exp > Date.now() / 1000;
}

export function passwordOk(pw: string): boolean {
  const real = process.env.ADMIN_PASSWORD || '';
  if (!real) return false;
  const a = Buffer.from(sign(pw));
  const b = Buffer.from(sign(real));
  return a.length === b.length && timingSafeEqual(a, b);
}

export const cookieOptions = { httpOnly: true, sameSite: 'lax' as const, path: '/', maxAge: MAX_AGE, secure: process.env.COOKIE_SECURE === 'true' };
