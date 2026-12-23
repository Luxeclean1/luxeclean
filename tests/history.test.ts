import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupByClient, groupByMonth, matchesName, receivedEntries } from '../lib/history';
import type { Client, Payment } from '../lib/types';

const TZ = 'Europe/London';
const pay = (id: string, cid: string, due: string, at: string | null, extra: Partial<Payment> = {}): Payment => ({
  id, client_id: cid, due_date: due, amount: 10, currency: 'GBP', status: 'received', received_at: at, postponed_to: null, source: 'app', created_at: `${due}T08:00:00Z`, ...extra,
});

test('só entra o que foi recebido, mais novo primeiro', () => {
  const es = receivedEntries([
    pay('a', 'c1', '2026-12-01', '2026-12-01T12:00:00Z'),
    pay('b', 'c1', '2026-12-08', '2026-12-08T12:00:00Z'),
    pay('x', 'c1', '2026-12-15', null, { status: 'pending' }),
    pay('y', 'c1', '2026-12-15', null, { status: 'overdue' }),
  ], TZ);
  assert.deepEqual(es.map((e) => e.id), ['b', 'a']);
});

test('virada de mês usa o horário de Londres', () => {
  const [e] = receivedEntries([pay('a', 'c1', '2026-07-31', '2026-07-31T23:30:00Z')], TZ);
  assert.equal(e.day, '2026-08-01');
  assert.equal(groupByMonth([e])[0].month, '2026-08');
});

test('atraso respeita o adiamento; sem data de confirmação não some', () => {
  const es = receivedEntries([
    pay('late', 'c1', '2026-12-01', '2026-12-03T12:00:00Z'),
    pay('post', 'c1', '2026-12-05', '2026-12-06T12:00:00Z', { postponed_to: '2026-12-06' }),
    pay('early', 'c1', '2026-12-10', '2026-12-09T12:00:00Z'),
    pay('nodate', 'c1', '2026-11-10', null),
  ], TZ);
  const by = Object.fromEntries(es.map((e) => [e.id, e]));
  assert.equal(by.late.lateDays, 2);
  assert.equal(by.post.lateDays, 0);
  assert.equal(by.early.lateDays, 0);
  assert.equal(by.nodate.day, '2026-11-10');
});

test('agrupa por cliente, último a pagar primeiro; cliente removido continua na lista', () => {
  const c1 = { id: 'c1', name: 'Ana' } as Client;
  const gs = groupByClient(receivedEntries([
    pay('a', 'c1', '2026-12-01', '2026-12-01T12:00:00Z'),
    pay('b', 'zz', '2026-12-08', '2026-12-08T12:00:00Z'),
    pay('c', 'c1', '2026-12-02', '2026-12-02T12:00:00Z'),
  ], TZ), new Map([['c1', c1]]));
  assert.deepEqual(gs.map((g) => [g.clientId, g.entries.length, g.client?.name ?? null]), [['zz', 1, null], ['c1', 2, 'Ana']]);
});

test('busca ignora acento e maiúscula', () => {
  assert.ok(matchesName('Dona Lúcia', 'LUCIA'));
  assert.ok(!matchesName('Ana Souza', 'joao'));
});
