import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { COOKIE, validSession } from './auth';

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

/** Devolve uma resposta 401 se não estiver logado; senão null. */
export function denyIfLoggedOut(): NextResponse | null {
  return validSession(cookies().get(COOKIE)?.value) ? null : json({ error: 'Faça login.' }, 401);
}

export async function body<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (v: unknown) => typeof v === 'string' && DATE.test(v);
export const isStr = (v: unknown, max = 500) => typeof v === 'string' && v.length <= max;
