import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evolution, monthlyValue, shiftMonth } from '../lib/evolution';
import type { Client, Payment } from '../lib/types';

const client = (id: string, amount: number, freq: Client['freq_type'], created: string, status: Client['status'] = 'active'): Client => ({
  id, name: id, whatsapp: null, amount, currency: 'GBP', freq_type: freq, freq_value: freq === 'monthly_day' ? 1 : null,
  first_due_date: '2026-01-01', next_due_date: '2027-01-01', color: 'teal', emoji: '', notes: null, status, auto_remind_client: false, created_at: created,
});
const paid = (id: string, cid: string, amount: number, day: string): Payment => ({
  id, client_id: cid, due_date: day, amount, currency: 'GBP', status: 'received', received_at: `${day}T12:00:00Z`, postponed_to: null, source: 'app', created_at: `${day}T12:00:00Z`,
});

test('meses e crescimento', () => {
  // jun–ago: £100/mês; set–nov: £150/mês -> +50%
  const ps: Payment[] = [];
  ['2026-06', '2026-07', '2026-08'].forEach((m, i) => ps.push(paid('a' + i, 'c1', 100, `${m}-10`)));
  ['2026-09', '2026-10', '2026-11'].forEach((m, i) => ps.push(paid('b' + i, 'c1', 100, `${m}-10`), paid('x' + i, 'c2', 50, `${m}-20`)));
  ps.push(paid('d1', 'c1', 100, '2026-12-05'));
  const cs = [client('c1', 100, 'monthly_day', '2026-06-01T09:00:00Z'), client('c2', 50, 'monthly_day', '2026-09-01T09:00:00Z')];
  const ev = evolution(cs, ps, '2026-12-22', 'Europe/London', 12);
  assert.equal(ev.months.length, 12);
  assert.equal(ev.months.at(-1)!.month, '2026-12');
  assert.equal(ev.current.received, 100);
  assert.equal(ev.growth, 50);
  assert.equal(ev.trend, 'up');
  assert.equal(ev.recent3, 150);
  assert.equal(ev.previous3, 100);
  assert.equal(ev.best!.received, 150);
  const sep = ev.months.find((m) => m.month === '2026-09')!;
  assert.equal(sep.payers, 2);
  assert.equal(sep.newClients, 1);
  assert.equal(sep.ticket, 75);
});

test('sem histórico = começando', () => {
  const ev = evolution([client('c1', 40, 'weekly', '2026-12-01T00:00:00Z')], [paid('p', 'c1', 40, '2026-12-03')], '2026-12-22', 'Europe/London');
  assert.equal(ev.trend, 'new');
  assert.equal(ev.growth, null);
});

test('receita fixa por frequência', () => {
  assert.equal(Math.round(monthlyValue(client('w', 70, 'weekly', '')) * 100) / 100, 304.38);
  assert.equal(monthlyValue(client('m', 500, 'monthly_day', '')), 500);
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
});

test('previsto do mês pelo vencimento, contra o recebido', () => {
  const cs = [client('c1', 100, 'monthly_day', '2026-06-01T09:00:00Z')];
  // novembro: venciam 100, entrou 100 em nov + 100 atrasado de outubro
  const late: Payment = { ...paid('o', 'c1', 100, '2026-10-10'), received_at: '2026-11-02T12:00:00Z' };
  const ev = evolution(cs, [late, paid('n', 'c1', 100, '2026-11-10')], '2026-12-22', 'Europe/London', 6);
  const nov = ev.months.find((m) => m.month === '2026-11')!;
  assert.equal(nov.planned, 100);
  assert.equal(nov.received, 200);
});
