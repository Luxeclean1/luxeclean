import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBalance, buildTeamReport, hoursLabel, type TeamPayment } from '../lib/balance';
import { balancePdf, teamPdf } from '../lib/balancePdf';
import type { Client, Payment } from '../lib/types';

const tp = (person: string, name: string, hours: number, amount: number, paid_at: string): TeamPayment => ({ person, name, hours, amount, paid_at });
const team = [
  tp('1', 'Jessica', 40.25, 0.1, '2026-12-01T10:00:00Z'),
  tp('1', 'Jessica', 53, 0.2, '2026-12-20T10:00:00Z'),
  tp('2', 'Vera', 10.5, 155.2, '2026-12-05T10:00:00Z'),
  tp('2', 'Vera', 1, 20, '2026-09-30T23:30:00Z'), // 00:30 de 1/10 em Londres (verão)
];
const clients = [{ id: 'a', name: 'Ana' } as Client];
const payments = [{ id: 'p', client_id: 'a', amount: 100, currency: 'GBP', status: 'received', received_at: '2026-12-02T10:00:00Z', due_date: '2026-12-02' } as Payment];

test('saídas: agrupa por pessoa, soma em centavos, data de Londres', () => {
  const r = buildTeamReport(team, { kind: 'month', month: '2026-12' }, '2026-12-23', 'Europe/London');
  assert.deepEqual(r.rows.map((x) => [x.name, x.total, hoursLabel(x.hours)]), [['Vera', 155.2, '10h30'], ['Jessica', 0.3, '93h15']]);
  assert.equal(r.total, 155.5);
  assert.equal(hoursLabel(r.hours), '103h45');
  assert.equal(buildTeamReport(team, { kind: 'month', month: '2026-10' }, '2026-12-23', 'Europe/London').total, 20);
});

test('balanço: entrou - saiu, e os PDFs são gerados', async () => {
  const b = buildBalance(clients, payments, team, { kind: 'month', month: '2026-12' }, '2026-12-23', 'Europe/London');
  assert.equal(b.left, -55.5);
  assert.equal(b.months.length, 6);
  assert.equal(b.months.at(-1)!.out, 155.5);
  assert.ok((await balancePdf(b, 'Gerado em 23/12/2026, 10:00')).length > 1000);
  assert.ok((await teamPdf(b.outgoing, 'Gerado em 23/12/2026, 10:00')).length > 1000);
});
