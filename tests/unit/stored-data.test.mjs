import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENABLED_KEY, SETTINGS_KEY, STATS_KEY } from '../../src/rules.js';
import { STORED_DATA_VERSION, VERSION_KEY, upgradeStoredData } from '../../src/stored-data.js';

// Data kept before the version existed is version 1: it gains the number and no value changes (#41).
test('stored data with no version gains version 1 and keeps its values', () => {
  const before = { [ENABLED_KEY]: false, [SETTINGS_KEY]: { idleMinutes: 30 }, [STATS_KEY]: { day: '2026-12-01', slept: 4 } };
  assert.equal(STORED_DATA_VERSION, 1);
  assert.deepEqual(upgradeStoredData(before), { [VERSION_KEY]: 1 });
  assert.deepEqual(upgradeStoredData({}), { [VERSION_KEY]: 1 });
  assert.deepEqual(upgradeStoredData(undefined), { [VERSION_KEY]: 1 });
});

test('the current version needs no write', () => {
  assert.deepEqual(upgradeStoredData({ [VERSION_KEY]: STORED_DATA_VERSION }), {});
});

test('a newer version from a later release is never lowered', () => {
  assert.deepEqual(upgradeStoredData({ [VERSION_KEY]: STORED_DATA_VERSION + 1 }), {});
});

test('a version that is not a whole number is written again', () => {
  assert.deepEqual(upgradeStoredData({ [VERSION_KEY]: 'one' }), { [VERSION_KEY]: 1 });
});

test('the version key has the storage prefix of every key', () => {
  assert.ok(VERSION_KEY.startsWith('trickle-tabs.'));
});
