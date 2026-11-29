// How long a browser test waits, taken from how long the browser took on this machine just now
// (#20). A fixed delay is right on an idle Mac and short on a busy one; a wait that polls the
// state it needs ends as soon as the state holds, and its limit grows with the measured baseline.
import { setTimeout as sleep } from 'node:timers/promises';

const POLL_MS = 50;
// The floor outlasts the browser's own 5 s user-activation window, which a test may wait out.
const MIN_LIMIT_MS = 10000;
const MAX_LIMIT_MS = 120000;
const MIN_SETTLE_MS = 500;
const MAX_SETTLE_MS = 10000;
// A wait may take this many times the baseline step before it fails; a settle, this many.
const LIMIT_FACTOR = 20;
const SETTLE_FACTOR = 2;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export const medianOf = (samples) => {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
};

// The limit of one wait and the settle after a change that must not cascade, from the baseline
// step in milliseconds. An unmeasured baseline (0) gives the floors.
export const budgetsFor = (baselineMs) => ({
  limit: clamp(baselineMs * LIMIT_FACTOR, MIN_LIMIT_MS, MAX_LIMIT_MS),
  settle: clamp(baselineMs * SETTLE_FACTOR, MIN_SETTLE_MS, MAX_SETTLE_MS),
});

export function createPatience() {
  const samples = [];
  const budgets = () => budgetsFor(medianOf(samples));

  // Runs one step the test needs anyway, such as opening a page, and keeps how long it took.
  async function measure(step) {
    const started = performance.now();
    const value = await step();
    samples.push(performance.now() - started);
    return value;
  }

  // Polls check() until it returns a truthy value, up to the measured limit; says what it waited
  // for when the limit passes. minLimitMs raises the limit for a wait the test itself makes slow,
  // such as a server that delays every answer.
  async function until(check, what, { minLimitMs = 0 } = {}) {
    const limit = Math.max(budgets().limit, minLimitMs);
    const deadline = performance.now() + limit;
    for (;;) {
      const value = await check();
      if (value) return value;
      if (performance.now() >= deadline) throw new Error(`Waited ${Math.round(limit)} ms for ${what}.`);
      await sleep(POLL_MS); // timing-independent: the poll interval of a bounded wait
    }
  }

  // For something that must not happen: a quiet period that lasts as long as the browser's own
  // steps do on this machine, after the change that could have set it off.
  const settle = () => sleep(budgets().settle); // timing-independent: a quiet period scaled to the measured baseline

  return { measure, until, settle, budgets, samples };
}
