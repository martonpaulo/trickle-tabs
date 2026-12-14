// Regression (#30): a waiting tab whose server answers after the preview's time limit must keep
// its address. Discarding it before its first page commits left a blank tab, so the popup's copy
// and bookmark lists lost it and the tab could no longer load its page.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { createPatience } from '../support/patience.mjs';

const TABS = 3;
// Longer than the preview's 6 s time limit (PREVIEW_TIMEOUT_MS in src/background.js), so each
// preview reaches its limit before its page commits.
const HEADER_DELAY_MS = 7000;
const extensionDir = fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let worker;
const patience = createPatience();

const snapshot = async () => JSON.parse(await browser.evaluate(worker, `(async () => {
  const state = (await chrome.storage.session.get('trickle-tabs.state'))['trickle-tabs.state'] ?? {};
  const tabs = await chrome.tabs.query({ active: false });
  return JSON.stringify({
    busy: (state.queue ?? []).length + Object.keys(state.previewing ?? {}).length,
    tabs: tabs.map((t) => ({ discarded: t.discarded, url: t.url, pendingUrl: t.pendingUrl ?? '' })),
  });
})()`));

before(async () => {
  if (skip) return;
  site = await startServer({ pages: TABS, headerDelayMs: HEADER_DELAY_MS });
  browser = await patience.measure(() => launch({ extensionDir, startUrl: 'about:blank', port: 9377 }));
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.storage && globalThis.trickleTabs)"), 'the extension worker to start');
  await browser.evaluate(worker, `(async () => {
    for (let i = 1; i <= ${TABS}; i++) await chrome.tabs.create({ url: '${site.origin}/page/' + i, active: false });
    return true;
  })()`);
  // Done when no tab waits or previews and every background tab sleeps again.
  await patience.until(async () => {
    const { busy, tabs } = await snapshot();
    return busy === 0 && tabs.length === TABS && tabs.every((t) => t.discarded);
  }, 'every slow tab to finish its preview and sleep', { minLimitMs: TABS * HEADER_DELAY_MS * 3 });
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('a tab slower than the preview time limit keeps its address', { skip }, async () => {
  const { tabs } = await snapshot();
  const urls = tabs.map((t) => t.url || t.pendingUrl || 'a blank tab').sort();
  assert.deepEqual(urls, Array.from({ length: TABS }, (_, i) => `${site.origin}/page/${i + 1}`));
});
