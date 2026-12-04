// Regressions found by the edge-case probes on 2026-10-01 (docs/research/2026-10-field-test.md).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { copy } from '../../src/copy.js';
import { cmdClick, tabQuery } from '../support/actions.mjs';
import { createPatience } from '../support/patience.mjs';

const PAGES = 8;
// A stopped worker restarts only on the browser's next event; the fixed-delay loop this replaced allowed two minutes.
const WORKER_RESTART_LIMIT_MS = 120000;
const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let page;
let worker;
const patience = createPatience();
const tabs = async () => browser.evaluate(worker, tabQuery);
const pageRequests = (n) => site.requests.filter((r) => r.path === `/page/${n}`).length;

before(async () => {
  if (skip) return;
  site = await startServer({ pages: PAGES });
  browser = await patience.measure(() => launch({ extensionDir, startUrl: `${site.origin}/`, port: 9336 }));
  page = await browser.attach((t) => t.type === 'page' && t.url.startsWith(site.origin), { timeoutMs: patience.budgets().limit });
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  // The worker's target is listed before its script has run and its extension API exists.
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.tabs)"), 'the extension worker to start');
  await patience.until(() => browser.evaluate(page, "Boolean(document.getElementById('l1'))"), 'the start page to show its links');
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('a tab opened before its turn loads its page instead of staying blank', { skip }, async () => {
  await cmdClick(browser, page, Array.from({ length: PAGES }, (_, i) => `l${i + 1}`));
  const last = await patience.until(async () => (await tabs()).find((t) => t.index === PAGES), 'the last tab to open');
  await browser.evaluate(worker, `chrome.tabs.update(${last.id}, { active: true }).then(() => true)`);
  await patience.until(async () => {
    const tab = (await tabs()).find((t) => t.index === PAGES);
    return tab?.status === 'complete' && tab.title === `Page ${PAGES}`;
  }, 'the tab opened before its turn to load its page');
});

test('the worker can stop in the middle of the queue: every tab still ends discarded with its title', { skip }, async () => {
  await browser.send('ServiceWorker.enable', {}, page);
  await browser.send('ServiceWorker.stopAllWorkers', {}, page);
  let background = [];
  await patience.until(async () => {
    worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: 1 }).catch(() => worker);
    background = (await tabs().catch(() => [])).filter((t) => t.index > 0 && t.index < PAGES);
    return background.length === PAGES - 1 && background.every((t) => t.discarded && t.title.startsWith(`${copy.sleepMark}Page`));
  }, 'every queued tab to end discarded with its title', { minLimitMs: WORKER_RESTART_LIMIT_MS });
  for (const tab of background) {
    assert.equal(tab.discarded, true, `${tab.url} is discarded`);
    assert.match(tab.title, new RegExp(`^${copy.sleepMark}Page \\d$`), `${tab.url} has its title`);
  }
});

// The browser can start loading a background tab before the extension discards it, as when it
// creates the tab before its URL is known and no preview slot is free; that page is requested once
// more in its turn. A preview that loads a page again after its title arrived was a defect (#29).
const MAX_REQUESTS_PER_PAGE = 2;

test('a queued page is requested at most once more before it is opened', { skip }, async () => {
  for (let n = 1; n < PAGES; n++) {
    const count = pageRequests(n);
    assert.ok(count >= 1 && count <= MAX_REQUESTS_PER_PAGE, `/page/${n} was requested ${count} times`);
  }
});

test('opening a queued tab does not add a history entry', { skip }, async () => {
  const third = (await tabs()).find((t) => t.url.endsWith('/page/3'));
  await browser.evaluate(worker, `chrome.tabs.update(${third.id}, { active: true }).then(() => true)`);
  await patience.until(async () => {
    const opened = (await tabs()).find((t) => t.url.endsWith('/page/3'));
    return opened?.active && !opened.discarded && opened.status === 'complete';
  }, 'the third page to load once it was opened');
  const tab = await browser.attach((t) => t.type === 'page' && t.url.endsWith('/page/3'), { timeoutMs: patience.budgets().limit });
  assert.equal(await browser.evaluate(tab, 'history.length'), 1);
});
