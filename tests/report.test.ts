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
