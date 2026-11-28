import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgetsFor, createPatience, medianOf } from '../support/patience.mjs';

test('the limits come from the baseline, never below their floors or above their ceilings', () => {
  assert.deepEqual(budgetsFor(0), { limit: 10000, settle: 500 });
  assert.deepEqual(budgetsFor(100), { limit: 10000, settle: 500 });
  assert.deepEqual(budgetsFor(1000), { limit: 20000, settle: 2000 });
  assert.deepEqual(budgetsFor(1_000_000), { limit: 120000, settle: 10000 });
});

test('the baseline is the median, so one slow step does not stretch every wait', () => {
  assert.equal(medianOf([]), 0);
  assert.equal(medianOf([300, 9000, 310]), 310);
});

test('a wait ends as soon as its state holds', async () => {
  const patience = createPatience();
  let calls = 0;
  const value = await patience.until(() => (++calls >= 3 ? 'ready' : null), 'the third call');
  assert.equal(value, 'ready');
  assert.equal(calls, 3);
});

test('a measured step raises the next wait\'s limit', async () => {
  const patience = createPatience();
  assert.equal(patience.budgets().limit, 10000);
  await patience.measure(async () => {});
  assert.equal(patience.samples.length, 1);
  patience.samples.push(2000, 2000);
  assert.equal(patience.budgets().limit, 40000);
});
