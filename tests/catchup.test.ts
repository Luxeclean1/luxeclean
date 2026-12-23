import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missingDates, resumePlan } from '../lib/catchup';
import { forecast } from '../lib/forecast';
import type { Client, Payment } from '../lib/types';

const cl = (freq_type: Client['freq_type'], freq_value: number | null = null, status: Client['status'] = 'active') =>
  ({ id: 'c', name: 'Ana', amount: 10, currency: 'GBP', freq_type, freq_value, status } as Client);
const pay = (due: string, status: Payment['status'] = 'pending', postponed_to: string | null = null) =>
  ({ id: due, client_id: 'c', due_date: due, status, postponed_to, amount: 10, currency: 'GBP' } as Payment);

test('não pagou duas vezes: dois atrasados e o próximo em aberto', () => {
  const c = cl('weekly');
  const rows = [pay('2026-12-09')];
  const add = missingDates(c, rows, '2026-12-22');
  assert.deepEqual(add, ['2026-12-16', '2026-12-23']);
  const f = forecast([c], [...rows, ...add.map((d) => pay(d))], '2026-12-22', 10);
  assert.deepEqual(f.map((e) => [e.date, e.kind]), [['2026-12-09', 'late'], ['2026-12-16', 'late'], ['2026-12-23', 'open'], ['2026-12-30', 'projected']]);
});
test('diário: dois dias sem pagar = dois atrasados, e o de hoje', () => {
  assert.deepEqual(missingDates(cl('daily'), [pay('2026-12-21', 'overdue')], '2026-12-23'), ['2026-12-22', '2026-12-23']);
});
test('vence hoje ou no futuro: nada a lançar; rodar de novo não duplica', () => {
  assert.deepEqual(missingDates(cl('weekly'), [pay('2026-12-23')], '2026-12-23'), []);
  const c = cl('daily');
  const rows = [pay('2026-12-20')];
  rows.push(...missingDates(c, rows, '2026-12-23').map((d) => pay(d)));
  assert.deepEqual(missingDates(c, rows, '2026-12-23'), []);
});
test('recebeu o último: cria o próximo; recebeu um antigo: não cria', () => {
  assert.deepEqual(missingDates(cl('weekly'), [pay('2026-12-23', 'received')], '2026-12-22'), ['2026-12-30']);
  assert.deepEqual(missingDates(cl('weekly'), [pay('2026-12-16', 'received'), pay('2026-12-23')], '2026-12-22'), []);
});
test('mensal dia 31 não perde o dia nos meses curtos', () => {
  assert.deepEqual(missingDates(cl('monthly_day', 31), [pay('2027-01-31')], '2027-03-15'), ['2027-02-28', '2027-03-31']);
});
test('pausado não acumula; ao reativar pula a pausa e mantém o atraso antigo', () => {
  const rows = [pay('2026-11-04', 'overdue'), pay('2026-11-11')];
  assert.deepEqual(missingDates(cl('weekly', null, 'paused'), rows, '2026-12-22'), []);
  const r = resumePlan(cl('weekly'), rows, '2026-12-22')!;
  assert.equal(r.move!.due_date, '2026-11-11');
  assert.equal(r.date, '2026-12-23');
  assert.equal(resumePlan(cl('weekly'), [pay('2026-12-30')], '2026-12-22'), null);
  assert.deepEqual(resumePlan(cl('weekly'), [pay('2026-11-11', 'received')], '2026-12-22'), { date: '2026-12-23' });
});
