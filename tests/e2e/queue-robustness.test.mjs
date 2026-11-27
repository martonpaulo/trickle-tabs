// Regressions found by the edge-case probes on 2026-10-01 (docs/research/2026-10-field-test.md).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { copy } from '../../src/copy.js';
import { cmdClick, tabQuery } from '../support/actions.mjs';

const PAGES = 8;
const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let page;
let worker;
const tabs = async () => browser.evaluate(worker, tabQuery);
const pageRequests = (n) => site.requests.filter((r) => r.path === `/page/${n}`).length;

before(async () => {
  if (skip) return;
  site = await startServer({ pages: PAGES });
  browser = await launch({ extensionDir, startUrl: `${site.origin}/`, port: 9336 });
  await sleep(2000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  page = await browser.attach((t) => t.type === 'page' && t.url.startsWith(site.origin));
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'));
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('a tab opened before its turn loads its page instead of staying blank', { skip }, async () => {
  await cmdClick(browser, page, Array.from({ length: PAGES }, (_, i) => `l${i + 1}`));
  await sleep(500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  const last = (await tabs()).find((t) => t.index === PAGES);
  await browser.evaluate(worker, `chrome.tabs.update(${last.id}, { active: true }).then(() => true)`);
  for (let i = 0; i < 40; i++) {
    const tab = (await tabs()).find((t) => t.index === PAGES);
    if (tab.status === 'complete' && tab.title === `Page ${PAGES}`) return;
    await sleep(250);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  }
  assert.fail('the tab opened before its turn did not load');
});

test('the worker can stop in the middle of the queue: every tab still ends discarded with its title', { skip }, async () => {
  await browser.send('ServiceWorker.enable', {}, page);
  await browser.send('ServiceWorker.stopAllWorkers', {}, page);
  let background = [];
  for (let i = 0; i < 120; i++) {
    worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://')).catch(() => worker);
    background = (await tabs().catch(() => [])).filter((t) => t.index > 0 && t.index < PAGES);
    if (background.length === PAGES - 1 && background.every((t) => t.discarded && t.title.startsWith(`${copy.sleepMark}Page`))) break;
    await sleep(1000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  }
  for (const tab of background) {
    assert.equal(tab.discarded, true, `${tab.url} is discarded`);
    assert.match(tab.title, new RegExp(`^${copy.sleepMark}Page \\d$`), `${tab.url} has its title`);
  }
});

test('a queued page is requested once before it is opened', { skip }, async () => {
  for (let n = 1; n < PAGES; n++) assert.equal(pageRequests(n), 1, `requests for /page/${n}`);
});

test('opening a queued tab does not add a history entry', { skip }, async () => {
  const third = (await tabs()).find((t) => t.url.endsWith('/page/3'));
  await browser.evaluate(worker, `chrome.tabs.update(${third.id}, { active: true }).then(() => true)`);
  await sleep(2500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  const tab = await browser.attach((t) => t.type === 'page' && t.url.endsWith('/page/3'));
  assert.equal(await browser.evaluate(tab, 'history.length'), 1);
});
