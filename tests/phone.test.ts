import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPhone } from '../lib/phone';

test('Reino Unido: formas comuns viram 447700900123', () => {
  for (const raw of ['07700 900123', '7700900123', '+44 7700 900123', '+44 (0) 7700 900123', '0044 7700 900123', '4407700900123']) {
    const c = checkPhone(raw);
    assert.equal(c.value, '447700900123', raw);
    assert.ok(c.status === 'ok' || c.status === 'fixed', raw);
  }
  assert.equal(checkPhone('+44 7700 900123').status, 'ok');
  assert.equal(checkPhone('07700 900123').status, 'fixed');
  assert.equal(checkPhone('+44 7700 9001').status, 'short');
  assert.equal(checkPhone('+44 7700 9001234').status, 'long');
  assert.equal(checkPhone('+44 20 7946 0958').status, 'warn');
});

test('Brasil', () => {
  assert.equal(checkPhone('+55 11 98765-4321').value, '5511987654321');
  assert.equal(checkPhone('+55 011 98765-4321').value, '5511987654321');
  assert.equal(checkPhone('+55 11 3456-7890').status, 'warn');
  assert.equal(checkPhone('+55 11 9876').status, 'short');
});

test('sem país', () => {
  assert.equal(checkPhone('').status, 'empty');
  assert.equal(checkPhone('012345678').status, 'invalid');
});
