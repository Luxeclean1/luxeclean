import type { Client, Currency, Payment } from './types';
import { addDays, todayIn } from './schedule';
import { buildReport, dateFull, monthName, type Report, type ReportPeriod } from './report';
import { shiftMonth } from './evolution';

/** Um pagamento feito à equipe, como está no sistema de ponto. */
export interface TeamPayment {
  person: string;
  name: string;
  hours: number;
  amount: number;
  paid_at: string;
}

export interface TeamRow {
  person: string;
  name: string;
  hours: number;
  total: number;
}

export interface TeamReport {
  subtitle: string;
  note: string | null;
  rows: TeamRow[];
  hours: number;
  total: number;
  fileName: string;
}

export interface Balance {
  subtitle: string;
  note: string | null;
  incoming: Report;
  outgoing: TeamReport;
  /** entrou - saiu */
  left: number;
  currency: Currency;
  /** um dos lados está zerado: o resultado provavelmente está incompleto */
  missing: 'in' | 'out' | null;
  fileName: string;
  /** últimos 6 meses, terminando no mês do relatório */
  months: { month: string; label: string; in: number; out: number; current: boolean }[];
}

/** "93h15" */
export function hoursLabel(h: number): string {
  const min = Math.round(h * 60);
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}

/**
 * Mesma regra do relatório do ponto: vale a data em que foi pago (horário de Londres)
 * e a soma é feita em centavos.
 */
export function buildTeamReport(items: TeamPayment[], period: ReportPeriod, today: string, timezone: string): TeamReport {
  const month = period.kind === 'month' ? period.month : null;
  const current = month === today.slice(0, 7);
  const from = addDays(today, -29);
  const inPeriod = (day: string) => (month ? day.slice(0, 7) === month : day >= from && day <= today);
  const by = new Map<string, { person: string; name: string; hours: number; pence: number }>();
  for (const p of items) {
    if (!inPeriod(todayIn(timezone, new Date(p.paid_at)))) continue;
    const row = by.get(p.person) ?? { person: p.person, name: p.name, hours: 0, pence: 0 };
    row.hours += p.hours;
    row.pence += Math.round(p.amount * 100);
    by.set(p.person, row);
  }
  const all = [...by.values()];
  const rows = all
    .map((r) => ({ person: r.person, name: r.name, hours: Math.round(r.hours * 10000) / 10000, total: r.pence / 100 }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'pt-BR'));
  return {
    subtitle: month ? monthName(month) : 'Últimos 30 dias',
    note: month ? (current ? `Mês em andamento: valores até ${dateFull(today)}.` : null) : `De ${dateFull(from)} a ${dateFull(today)}.`,
    rows,
    hours: Math.round(all.reduce((a, r) => a + r.hours, 0) * 10000) / 10000,
    total: all.reduce((a, r) => a + r.pence, 0) / 100,
    fileName: month ? `LuxeClean - Pagamentos ${month}.pdf` : `LuxeClean - Pagamentos ultimos 30 dias ${today}.pdf`,
  };
}

export function buildBalance(clients: Client[], payments: Payment[], team: TeamPayment[], period: ReportPeriod, today: string, timezone: string, currency: Currency = 'GBP'): Balance {
  const incoming = buildReport(clients, payments, period, today, timezone, currency);
  const outgoing = buildTeamReport(team, period, today, timezone);
  const end = period.kind === 'month' ? period.month : today.slice(0, 7);
  const months = Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(end, i - 5);
    const inc = buildReport(clients, payments, { kind: 'month', month: m }, today, timezone, currency);
    const label = monthName(m).slice(0, 3).toLowerCase();
    return { month: m, label, in: inc.total, out: buildTeamReport(team, { kind: 'month', month: m }, today, timezone).total, current: i === 5 };
  });
  return {
    subtitle: incoming.subtitle,
    note: incoming.note,
    incoming,
    outgoing,
    left: (Math.round(incoming.total * 100) - Math.round(outgoing.total * 100)) / 100,
    currency: 'GBP', // a empresa trabalha só em libras; o ponto também
    missing: incoming.total === 0 && outgoing.total > 0 ? 'in' : outgoing.total === 0 && incoming.total > 0 ? 'out' : null,
    fileName: period.kind === 'month' ? `LuxeClean - Entrada e Saida ${period.month}.pdf` : `LuxeClean - Entrada e Saida ultimos 30 dias ${today}.pdf`,
    months,
  };
}
