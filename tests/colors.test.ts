import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextColor, PEOPLE, recolor } from '../lib/colors';
import type { Client } from '../lib/types';

test('cor automática: não repete até usar todas e depois distribui por igual', () => {
  const cs: { color: string }[] = [];
  for (let i = 0; i < 24; i++) cs.push({ color: nextColor(cs) });
  assert.equal(new Set(cs.slice(0, 12).map((c) => c.color)).size, 12);
  for (const p of PEOPLE) assert.equal(cs.filter((c) => c.color === p.strong).length, 2);
});
test('cor liberada por um cliente excluído volta a ser usada', () => {
  const cs = PEOPLE.filter((_, i) => i !== 4).map((p) => ({ color: p.strong }));
  assert.equal(nextColor(cs), PEOPLE[4].strong);
});
test('cores antigas viram cores novas, sem duas iguais', () => {
  const old = ['#007834', '#0465AF', '#714CA6', '#9B3B6E', '#905300', '#007A7C'];
  const now = old.map((color) => recolor({ color } as Client).color);
  assert.equal(new Set(now).size, 6);
  assert.ok(now.every((c) => PEOPLE.some((p) => p.strong === c)));
});
