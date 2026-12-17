import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextDueDate, normalizeFirstDate, occurrencesBetween, bucketOf, todayIn, moneyTotals } from '../lib/schedule';

test('frequências simples', () => {
  assert.equal(nextDueDate('2026-12-30', { freq_type: 'daily', freq_value: null }), '2026-12-31');
  assert.equal(nextDueDate('2026-12-30', { freq_type: 'weekly', freq_value: null }), '2027-01-06');
  assert.equal(nextDueDate('2026-12-20', { freq_type: 'biweekly', freq_value: null }), '2027-01-04');
  assert.equal(nextDueDate('2026-02-27', { freq_type: 'every_x_days', freq_value: 3 }), '2026-03-02');
});

test('mensal no dia 31 cai no último dia do mês e volta ao 31', () => {
  const f = { freq_type: 'monthly_day' as const, freq_value: 31 };
  assert.equal(nextDueDate('2027-01-31', f), '2027-02-28');
  assert.equal(nextDueDate('2027-02-28', f), '2027-03-31');
  assert.equal(nextDueDate('2028-01-31', f), '2028-02-29');
  assert.equal(nextDueDate('2026-12-31', f), '2027-01-31');
});

test('a cada 30 dias é diferente de mensal', () => {
  assert.equal(nextDueDate('2027-01-31', { freq_type: 'every_x_days', freq_value: 30 }), '2027-03-02');
});

test('primeira data do mensal é ajustada', () => {
  assert.equal(normalizeFirstDate('2027-02-10', 'monthly_day', 30), '2027-02-28');
  assert.equal(normalizeFirstDate('2027-03-10', 'monthly_day', 5), '2027-03-05');
});

test('ocorrências no intervalo', () => {
  assert.deepEqual(
    occurrencesBetween({ freq_type: 'weekly', freq_value: null }, '2026-12-01', '2026-12-10', '2026-12-31'),
    ['2026-12-15', '2026-12-22', '2026-12-29'],
  );
});

test('status na tela Hoje', () => {
  const base = { id: 'x', client_id: 'c', amount: 1, currency: 'BRL' as const, received_at: null, source: 'app' as const, created_at: '' };
  assert.equal(bucketOf({ ...base, due_date: '2026-12-10', status: 'pending', postponed_to: null }, '2026-12-14'), 'late');
  assert.equal(bucketOf({ ...base, due_date: '2026-12-10', status: 'postponed', postponed_to: '2026-12-14' }, '2026-12-14'), 'today');
  assert.equal(bucketOf({ ...base, due_date: '2026-12-20', status: 'pending', postponed_to: null }, '2026-12-14'), 'soon');
  assert.equal(bucketOf({ ...base, due_date: '2026-12-30', status: 'overdue', postponed_to: null }, '2026-12-14'), 'late');
});

test('fuso horário', () => {
  const t = new Date('2026-12-15T01:30:00Z');
  assert.equal(todayIn('Europe/London', t), '2026-12-15');
  assert.equal(todayIn('America/Sao_Paulo', t), '2026-12-14');
});

test('totais por moeda', () => {
  const s = moneyTotals([{ amount: 100, currency: 'BRL' }, { amount: 250, currency: 'GBP' }], 'BRL');
  assert.match(s, /R\$\s?100,00 \+ £250\.00/);
});
