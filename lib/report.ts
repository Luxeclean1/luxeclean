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
  };
}
