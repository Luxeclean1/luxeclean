import type { Client, Currency, FreqType, Payment } from './types';

/* ---------- Datas como texto YYYY-MM-DD (sem problemas de fuso) ---------- */

export function todayIn(timezone: string, now: Date = new Date()): string {
  // en-CA formata como YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function parse(d: string): [number, number, number] {
  const [y, m, day] = d.split('-').map(Number);
  return [y, m, day];
}

function fmt(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function addDays(d: string, n: number): string {
  const [y, m, day] = parse(d);
  const dt = new Date(Date.UTC(y, m - 1, day + n));
  return fmt(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffDays(a: string, b: string): number {
  const [ya, ma, da] = parse(a);
  const [yb, mb, db] = parse(b);
  return Math.round((Date.UTC(ya, ma - 1, da) - Date.UTC(yb, mb - 1, db)) / 86400000);
}

export function monthKey(d: string): string {
  return d.slice(0, 7);
}

export function endOfMonth(d: string): string {
  const [y, m] = parse(d);
  return fmt(y, m, daysInMonth(y, m));
}

/** Dia X no mês seguinte; se o mês não tiver o dia X, usa o último dia. */
function nextMonthDay(d: string, day: number): string {
  const [y, m] = parse(d);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return fmt(ny, nm, Math.min(day, daysInMonth(ny, nm)));
}

/**
 * Próxima data a partir do VENCIMENTO anterior (regra 1):
 * pagar atrasado não empurra o calendário do cliente.
 */
export function nextDueDate(
  from: string,
  freq: { freq_type: FreqType; freq_value: number | null },
): string {
  switch (freq.freq_type) {
    case 'daily':
      return addDays(from, 1);
    case 'every_x_days':
      return addDays(from, Math.max(1, freq.freq_value ?? 1));
    case 'weekly':
      return addDays(from, 7);
    case 'biweekly':
      return addDays(from, 15);
    case 'monthly_day':
      return nextMonthDay(from, freq.freq_value ?? parse(from)[2]);
  }
}

/** Ajusta a primeira data do mensal ao dia escolhido (ex.: dia 31 em fevereiro → 28/29). */
export function normalizeFirstDate(first: string, freq_type: FreqType, freq_value: number | null): string {
  if (freq_type !== 'monthly_day' || !freq_value) return first;
  const [y, m] = parse(first);
  return fmt(y, m, Math.min(freq_value, daysInMonth(y, m)));
}

/** Todas as datas de um cliente entre start e end (inclusive), começando em fromDate. */
export function occurrencesBetween(
  client: Pick<Client, 'freq_type' | 'freq_value'>,
  fromDate: string,
  start: string,
  end: string,
  limit = 400,
): string[] {
  const out: string[] = [];
  let d = fromDate;
  let i = 0;
  while (d <= end && i < limit) {
    if (d >= start) out.push(d);
    d = nextDueDate(d, client);
    i++;
  }
  return out;
}

/* ---------- Status na tela "Hoje" ---------- */

export function effectiveDate(p: Payment): string {
  return p.postponed_to ?? p.due_date;
}

export function isOpen(p: Payment): boolean {
  return p.status !== 'received';
}

export type Bucket = 'late' | 'today' | 'soon' | 'later' | 'received';

export function bucketOf(p: Payment, today: string): Bucket {
  if (p.status === 'received') return 'received';
  const eff = effectiveDate(p);
  if (p.status === 'overdue' || eff < today) return 'late';
  if (eff === today) return 'today';
  if (diffDays(eff, today) <= 7) return 'soon';
  return 'later';
}

/* ---------- Formatação ---------- */

const CURRENCY_LOCALE: Record<Currency, string> = { BRL: 'pt-BR', GBP: 'en-GB', USD: 'en-US' };

export function money(value: number, currency: Currency): string {
  return new Intl.NumberFormat(CURRENCY_LOCALE[currency], { style: 'currency', currency }).format(value);
}

/** Soma por moeda e mostra "R$ 1.200,00 + £ 250.00" quando há mais de uma. */
export function moneyTotals(items: { amount: number; currency: Currency }[], fallback: Currency): string {
  return moneyParts(items, fallback).join(' + ');
}

/** Um texto por moeda, a moeda padrão primeiro. */
export function moneyParts(items: { amount: number; currency: Currency }[], fallback: Currency): string[] {
  const totals = new Map<Currency, number>();
  for (const it of items) totals.set(it.currency, (totals.get(it.currency) ?? 0) + it.amount);
  if (totals.size === 0) return [money(0, fallback)];
  return [...totals.entries()]
    .sort(([a]) => (a === fallback ? -1 : 1))
    .map(([c, v]) => money(Math.round(v * 100) / 100, c));
}

export function dateBR(d: string): string {
  const [, m, day] = parse(d);
  return `${String(day).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

export function dateLong(d: string): string {
  const [y, m, day] = parse(d);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString('pt-BR', {
    timeZone: 'UTC',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

export function freqLabel(c: Pick<Client, 'freq_type' | 'freq_value'>): string {
  switch (c.freq_type) {
    case 'daily':
      return 'Diário';
    case 'every_x_days':
      return `A cada ${c.freq_value} dias`;
    case 'weekly':
      return 'Semanal';
    case 'biweekly':
      return 'Quinzenal';
    case 'monthly_day':
      return `Mensal, dia ${c.freq_value}`;
  }
}

export function relativeLabel(d: string, today: string): string {
  const n = diffDays(d, today);
  if (n === 0) return 'Hoje';
  if (n === 1) return 'Amanhã';
  if (n === -1) return 'Ontem';
  if (n < 0) return `Há ${-n} dias`;
  return `Em ${n} dias`;
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
