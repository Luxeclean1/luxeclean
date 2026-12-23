import type { Client, Payment } from './types';
import { forecast, total } from './forecast';
import { receivedMonth } from './summary';
import { todayIn } from './schedule';

/** Conta de meses no formato YYYY-MM. */
export function shiftMonth(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function lastDayOf(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
}

/** Quanto um cliente ativo rende por mês, em média, pela frequência. */
export function monthlyValue(c: Client): number {
  const d = 365.25 / 12;
  const f =
    c.freq_type === 'daily' ? d
    : c.freq_type === 'weekly' ? d / 7
    : c.freq_type === 'biweekly' ? d / 14
    : c.freq_type === 'every_x_days' ? d / Math.max(1, c.freq_value ?? 30)
    : 1; // mensal
  return c.amount * f;
}

export interface MonthStat {
  month: string;
  received: number;
  /** só no mês atual: o que ainda deve entrar até o fim do mês (hoje + próximos dias) */
  expected: number;
  /** o que estava previsto para o mês, pelo vencimento (no mês atual inclui as próximas datas) */
  planned: number;
  payments: number;
  payers: number;
  newClients: number;
  ticket: number;
  /** média móvel de 3 meses (meses fechados; o atual entra pela previsão) */
  avg3: number | null;
}

export type Trend = 'up' | 'flat' | 'down' | 'new';

export interface Evolution {
  months: MonthStat[];
  current: MonthStat;
  /** variação da média dos 3 últimos meses fechados contra os 3 anteriores */
  growth: number | null;
  trend: Trend;
  recent3: number;
  previous3: number;
  best: MonthStat | null;
  recurring: number;
  activeClients: number;
}

/**
 * Evolução mês a mês: quanto entrou em cada mês (pela data em que foi recebido, no horário de Londres),
 * a previsão do mês atual e se a empresa está crescendo.
 */
export function evolution(clients: Client[], payments: Payment[], today: string, timezone: string, count = 12): Evolution {
  const thisMonth = today.slice(0, 7);
  const byMonth = new Map<string, Payment[]>();
  for (const p of payments) {
    if (p.status !== 'received') continue;
    const m = receivedMonth(p, timezone);
    if (m) byMonth.set(m, [...(byMonth.get(m) ?? []), p]);
  }
  const created = (c: Client) => (c.created_at ? todayIn(timezone, new Date(c.created_at)).slice(0, 7) : null);

  // o que falta entrar no mês atual (de hoje até o último dia; atrasados ficam de fora)
  const end = lastDayOf(thisMonth);
  const days = Math.round((Date.parse(end) - Date.parse(today)) / 86_400_000) + 1;
  const ahead = forecast(clients, payments, today, days).filter((e) => e.kind !== 'late' && e.date <= end);
  const expected = total(ahead);
  const activeIds = new Set(clients.filter((c) => c.status === 'active').map((c) => c.id));
  const dueIn = (month: string) =>
    payments.filter((p) => p.due_date.slice(0, 7) === month && (p.status === 'received' || activeIds.has(p.client_id)));

  const span = Math.max(count, 7) + 2; // meses extras para a média móvel e o crescimento
  const all: MonthStat[] = Array.from({ length: span }, (_, i) => {
    const month = shiftMonth(thisMonth, i - span + 1);
    const ps = byMonth.get(month) ?? [];
    const received = total(ps);
    return {
      month,
      received,
      expected: month === thisMonth ? expected : 0,
      planned: total(month === thisMonth ? [...dueIn(month), ...ahead.filter((e) => e.kind === 'projected')] : dueIn(month)),
      payments: ps.length,
      payers: new Set(ps.map((p) => p.client_id)).size,
      newClients: clients.filter((c) => created(c) === month).length,
      ticket: ps.length ? Math.round((received / ps.length) * 100) / 100 : 0,
      avg3: null,
    };
  });
  const value = (s: MonthStat) => s.received + s.expected;
  const first = all.findIndex((s) => s.received > 0);
  all.forEach((s, i) => {
    // a média só começa quando já existe histórico (não desenha "zero" antes do primeiro recebimento)
    if (i >= 2 && first >= 0 && i >= first) s.avg3 = Math.round(((value(all[i]) + value(all[i - 1]) + value(all[i - 2])) / 3) * 100) / 100;
  });

  const current = all[all.length - 1];
  const closed = all.slice(0, -1); // meses já fechados
  const recent = closed.slice(-3);
  const previous = closed.slice(-6, -3);
  const recent3 = total(recent.map((s) => ({ amount: s.received }))) / 3;
  const previous3 = total(previous.map((s) => ({ amount: s.received }))) / 3;
  const hasHistory = previous.some((s) => s.received > 0);
  const growth = hasHistory && previous3 > 0 ? Math.round(((recent3 - previous3) / previous3) * 100) : null;
  const trend: Trend = growth === null ? 'new' : growth >= 5 ? 'up' : growth <= -5 ? 'down' : 'flat';

  const months = all.slice(-count);
  const best = closed.filter((s) => s.received > 0).sort((a, b) => b.received - a.received)[0] ?? null;
  const active = clients.filter((c) => c.status === 'active');
  return {
    months,
    current,
    growth,
    trend,
    recent3: Math.round(recent3 * 100) / 100,
    previous3: Math.round(previous3 * 100) / 100,
    best,
    recurring: Math.round(active.reduce((a, c) => a + monthlyValue(c), 0) * 100) / 100,
    activeClients: active.length,
  };
}
