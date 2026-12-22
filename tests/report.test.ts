import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, dateFull, generatedAt } from '../lib/report';
import { reportPdf } from '../lib/reportPdf';
import type { Client, Payment } from '../lib/types';

const cl = (id: string, name: string) => ({ id, name }) as Client;
const pay = (id: string, cid: string, amount: number, at: string | null, status: Payment['status'] = 'received') =>
  ({ id, client_id: cid, amount, currency: 'GBP', status, received_at: at, due_date: '2026-12-01' }) as Payment;
const clients = [cl('a', 'Ana'), cl('b', 'Bruno')];
const ps = [
  pay('1', 'a', 60, '2026-12-01T10:00:00Z'),
  pay('2', 'a', 60, '2026-12-08T10:00:00Z'),
  pay('3', 'b', 450, '2026-12-05T10:00:00Z'),
  pay('4', 'b', 450, '2026-11-05T10:00:00Z'),
  pay('5', 'a', 99, null, 'pending'),
  pay('6', 'x', 10, '2026-12-02T10:00:00Z'),
  pay('7', 'a', 5, '2026-11-30T23:30:00Z'), // 30/11 23:30 UTC = 30/11 em Londres (inverno)
];

test('relatório do mês em andamento', () => {
  const r = buildReport(clients, ps, { kind: 'month', month: '2026-12' }, '2026-12-22', 'Europe/London');
  assert.equal(r.subtitle, 'Dezembro de 2026');
  assert.equal(r.note, 'Mês em andamento: valores até 22/12/2026.');
  assert.deepEqual(r.rows.map((x) => [x.name, x.count, x.total]), [['Bruno', 1, 450], ['Ana', 2, 120], ['Cliente removido', 1, 10]]);
  assert.equal(r.total, 580);
  assert.equal(r.count, 4);
  assert.equal(r.fileName, 'LuxeClean - Recebimentos 2026-12.pdf');
});

test('mês fechado não tem aviso', () => {
  const r = buildReport(clients, ps, { kind: 'month', month: '2026-11' }, '2026-12-22', 'Europe/London');
  assert.equal(r.note, null);
  assert.equal(r.total, 455);
});

test('últimos 30 dias', () => {
  const r = buildReport(clients, ps, { kind: '30d' }, '2026-12-22', 'Europe/London');
  assert.equal(r.from, '2026-11-23');
  assert.equal(r.note, 'De 23/11/2026 a 22/12/2026.');
  assert.equal(r.total, 585);
});

test('datas e PDF', async () => {
  assert.equal(dateFull('2026-01-09'), '09/01/2026');
  assert.equal(generatedAt(new Date('2026-07-01T22:30:00Z'), 'Europe/London'), 'Gerado em 01/07/2026, 23:30');
  const r = buildReport(clients, [], { kind: '30d' }, '2026-12-22', 'Europe/London');
  const bytes = await reportPdf(r, 'Gerado em 22/12/2026, 10:00');
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), '%PDF-');
});

test('evolução: mês em andamento compara até o mesmo dia do mês anterior', () => {
  const xs = [
    pay('a1', 'a', 100, '2026-11-10T10:00:00Z'),
    pay('a2', 'b', 100, '2026-11-25T10:00:00Z'), // depois do dia 22: fica de fora
    pay('a3', 'a', 120, '2026-12-05T10:00:00Z'),
    pay('a4', 'b', 30, '2026-12-06T10:00:00Z'),
  ];
  const r = buildReport(clients, xs, { kind: 'month', month: '2026-12' }, '2026-12-22', 'Europe/London');
  assert.equal(r.evo.first, false);
  assert.deepEqual([r.evo.received.before, r.evo.received.now, r.evo.received.pct], [100, 150, 50]);
  assert.deepEqual([r.evo.payers.before, r.evo.payers.diff], [1, 1]);
  assert.equal(r.evo.ticket.pct, -25);
  assert.equal(r.evo.sentence, 'Recebemos £50.00 a mais que no mesmo período de novembro (+50%).');
  assert.deepEqual(r.evo.bars.map((b) => b.label), ['jul', 'ago', 'set', 'out', 'nov', 'dez']);
  assert.equal(r.evo.bars[4].value, 200); // a barra do mês mostra o mês inteiro
  assert.equal(r.evo.bars[5].current, true);
});

test('evolução: mês fechado e 30 dias', () => {
  const xs = [pay('b1', 'a', 200, '2026-10-03T10:00:00Z'), pay('b2', 'a', 150, '2026-11-03T10:00:00Z')];
  const m = buildReport(clients, xs, { kind: 'month', month: '2026-11' }, '2026-12-22', 'Europe/London');
  assert.equal(m.evo.sentence, 'Recebemos £50.00 a menos que em outubro (-25%).');
  const d = buildReport(clients, [pay('c1', 'a', 80, '2026-11-10T10:00:00Z'), pay('c2', 'a', 80, '2026-12-10T10:00:00Z')], { kind: '30d' }, '2026-12-22', 'Europe/London');
  assert.equal(d.evo.versus, 'os 30 dias anteriores');
  assert.equal(d.evo.received.pct, 0);
  assert.equal(d.evo.sentence, 'Recebemos o mesmo valor que nos 30 dias anteriores.');
});

test('evolução: sem histórico', () => {
  const r = buildReport(clients, [pay('d1', 'a', 50, '2026-12-02T10:00:00Z')], { kind: 'month', month: '2026-12' }, '2026-12-22', 'Europe/London');
  assert.equal(r.evo.first, true);
});
