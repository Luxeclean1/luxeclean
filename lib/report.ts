import type { Client, Currency, Payment } from './types';
import { addDays, capitalize, money, todayIn } from './schedule';

export type ReportPeriod = { kind: 'month'; month: string } | { kind: '30d' };

export interface ReportRow {
  clientId: string;
  name: string;
  count: number;
  total: number;
}

export interface Report {
  title: string;
  subtitle: string;
  note: string | null;
  from: string;
  to: string;
  rows: ReportRow[];
  count: number;
  total: number;
  currency: Currency;
  fileName: string;
  evo: ReportEvolution;
}

export interface Change {
  now: number;
  before: number;
  diff: number;
  /** variação em %; null quando antes era zero */
  pct: number | null;
}

export interface ReportEvolution {
  /** sem recebimentos no período anterior: não dá para comparar */
  first: boolean;
  /** "novembro", "o mesmo período de novembro" ou "os 30 dias anteriores" */
  versus: string;
  /** a mesma coisa com preposição: "em novembro", "no mesmo período de novembro", "nos 30 dias anteriores" */
  versusIn: string;
  received: Change;
  payers: Change;
  ticket: Change;
  sentence: string;
  /** recebido nos últimos 6 meses, terminando no mês do relatório */
  bars: { month: string; label: string; value: number; current: boolean }[];
}

/** DD/MM/AAAA */
export function dateFull(d: string): string {
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

export function monthName(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return capitalize(new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
}

function lastDay(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
}

/** "Gerado em DD/MM/AAAA, HH:MM" no horário de Londres. */
export function generatedAt(now: Date, timezone: string): string {
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
  return `Gerado em ${dateFull(todayIn(timezone, now))}, ${time}`;
}

function change(now: number, before: number): Change {
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return { now: r2(now), before: r2(before), diff: r2(now - before), pct: before > 0 ? Math.round(((now - before) / before) * 100) : null };
}

function shift(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function shortMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' }).replace('.', '');
}

export const fmtMoney = (v: number, c: Currency) => money(v, c);

/**
 * Recebimentos por cliente num período, pela data em que o dinheiro entrou (horário de Londres).
 * Mês: o mês inteiro (se for o atual, até hoje). 30 dias: hoje e os 29 dias antes.
 */
export function buildReport(clients: Client[], payments: Payment[], period: ReportPeriod, today: string, timezone: string, fallback: Currency = 'GBP'): Report {
  let from: string;
  let to: string;
  let subtitle: string;
  let note: string | null = null;
  let fileName: string;
  if (period.kind === 'month') {
    from = `${period.month}-01`;
    to = period.month === today.slice(0, 7) ? today : lastDay(period.month);
    subtitle = monthName(period.month);
    if (period.month === today.slice(0, 7)) note = `Mês em andamento: valores até ${dateFull(today)}.`;
    fileName = `LuxeClean - Recebimentos ${period.month}.pdf`;
  } else {
    from = addDays(today, -29);
    to = today;
    subtitle = 'Últimos 30 dias';
    note = `De ${dateFull(from)} a ${dateFull(to)}.`;
    fileName = `LuxeClean - Recebimentos ultimos 30 dias ${today}.pdf`;
  }

  // período anterior equivalente
  let pFrom: string;
  let pTo: string;
  let versus: string;
  let versusIn: string;
  if (period.kind === 'month') {
    const prev = shift(period.month, -1);
    pFrom = `${prev}-01`;
    const prevLast = lastDay(prev);
    if (period.month === today.slice(0, 7)) {
      const same = `${prev}-${today.slice(8, 10)}`;
      pTo = same < prevLast ? same : prevLast;
      versus = `o mesmo período de ${monthName(prev).split(' ')[0].toLowerCase()}`;
      versusIn = `no mesmo período de ${monthName(prev).split(' ')[0].toLowerCase()}`;
    } else {
      pTo = prevLast;
      versus = monthName(prev).split(' ')[0].toLowerCase();
      versusIn = `em ${versus}`;
    }
  } else {
    pFrom = addDays(from, -30);
    pTo = addDays(from, -1);
    versus = 'os 30 dias anteriores';
    versusIn = 'nos 30 dias anteriores';
  }
  const dayOf = (p: Payment) => (p.status === 'received' && p.received_at ? todayIn(timezone, new Date(p.received_at)) : null);
  const agg = (a: string, b: string) => {
    let total = 0;
    let count = 0;
    const who = new Set<string>();
    for (const p of payments) {
      const d = dayOf(p);
      if (!d || d < a || d > b) continue;
      total += p.amount;
      count += 1;
      who.add(p.client_id);
    }
    return { total, count, payers: who.size };
  };
  const nowA = agg(from, to);
  const prevA = agg(pFrom, pTo);
  const received = change(nowA.total, prevA.total);
  const payers = change(nowA.payers, prevA.payers);
  const ticket = change(nowA.count ? nowA.total / nowA.count : 0, prevA.count ? prevA.total / prevA.count : 0);
  const first = prevA.count === 0;
  const cur0: Currency = payments.find((p) => p.status === 'received')?.currency ?? fallback;
  const pctTxt = received.pct === null ? '' : ` (${received.pct > 0 ? '+' : ''}${received.pct}%)`;
  const sentence = first
    ? 'Este é o primeiro período com recebimentos registrados.'
    : received.diff > 0
      ? `Recebemos ${money(received.diff, cur0)} a mais que ${versusIn}${pctTxt}.`
      : received.diff < 0
        ? `Recebemos ${money(-received.diff, cur0)} a menos que ${versusIn}${pctTxt}.`
        : `Recebemos o mesmo valor que ${versusIn}.`;
  const endMonth = period.kind === 'month' ? period.month : today.slice(0, 7);
  const bars = Array.from({ length: 6 }, (_, i) => {
    const month = shift(endMonth, i - 5);
    const end = month === today.slice(0, 7) ? today : lastDay(month);
    return { month, label: shortMonth(month), value: Math.round(agg(`${month}-01`, end).total * 100) / 100, current: i === 5 };
  });
  const evo: ReportEvolution = { first, versus, versusIn, received, payers, ticket, sentence, bars };

  const names = new Map(clients.map((c) => [c.id, c.name]));
  const byClient = new Map<string, ReportRow>();
  let currency: Currency | null = null;
  for (const p of payments) {
    if (p.status !== 'received' || !p.received_at) continue;
    const day = todayIn(timezone, new Date(p.received_at));
    if (day < from || day > to) continue;
    currency ??= p.currency;
    const row = byClient.get(p.client_id) ?? { clientId: p.client_id, name: names.get(p.client_id) ?? 'Cliente removido', count: 0, total: 0 };
    row.count += 1;
    row.total = Math.round((row.total + p.amount) * 100) / 100;
    byClient.set(p.client_id, row);
  }
  const rows = [...byClient.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'pt-BR'));
  return {
    title: 'Relatório de recebimentos',
    subtitle,
    note,
    from,
    to,
    rows,
    count: rows.reduce((a, r) => a + r.count, 0),
    total: Math.round(rows.reduce((a, r) => a + r.total, 0) * 100) / 100,
    currency: currency ?? fallback,
    fileName,
    evo,
  };
}
