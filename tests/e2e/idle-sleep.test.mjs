// Tabs nobody looked at go to sleep; tabs that must stay awake do not.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { applySettings, tabQuery } from '../support/actions.mjs';
import { createPatience } from '../support/patience.mjs';

const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let worker;
let local; // the same site under a second host name, to test the keep-awake list
const patience = createPatience();
const tabs = () => browser.evaluate(worker, tabQuery.replace('icon: t.favIconUrl ?? ""', 'icon: t.favIconUrl ?? "", pinned: t.pinned, autoDiscardable: t.autoDiscardable'));
const byPath = async (path) => (await tabs()).find((t) => t.url.endsWith(path));
const setSettings = (value) => applySettings(browser, worker, patience, value);
const sweep = () => browser.evaluate(worker, 'globalThis.trickleTabs.sweep().then(() => true)');

before(async () => {
  if (skip) return;
  site = await startServer({ pages: 4 });
  local = site.origin.replace('127.0.0.1', 'localhost');
  browser = await patience.measure(() => launch({ extensionDir, startUrl: `${site.origin}/`, port: 9337 }));
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  // The worker's target is listed before its script has run and its extension API exists.
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.storage && globalThis.trickleTabs)"), 'the extension worker to start');
  // Tabs a person opened and read: each was the active tab once, so none waits in the queue.
  for (const url of [`${local}/page/1`, `${site.origin}/page/2`, `${site.origin}/page/3`, `${site.origin}/page/4`]) {
    await browser.evaluate(worker, `chrome.tabs.create({ url: '${url}', active: true }).then(() => true)`);
    await patience.until(async () => (await byPath(url.slice(url.indexOf('/page/'))))?.status === 'complete', `${url} to finish loading`);
  }
  const pinned = await byPath('/page/3');
  await browser.evaluate(worker, `chrome.tabs.update(${pinned.id}, { pinned: true }).then(() => true)`);
  await setSettings({ idleMinutes: 0.01, pressureIdleMinutes: 0.01, keepAwake: ['localhost'] });
  await patience.until(async () => (await byPath('/page/1')).autoDiscardable === false, 'the keep-awake site to be protected from Memory Saver');
  // The idle time is under a second, so a sweep before it passes leaves the tab awake: sweep until it sleeps.
  await patience.until(async () => { await sweep(); return (await byPath('/page/2')).discarded; }, 'the idle tab to sleep');
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('a tab nobody looked at goes to sleep', { skip }, async () => {
  assert.equal((await byPath('/page/2')).discarded, true);
});

test('the active tab and a pinned tab stay awake', { skip }, async () => {
  assert.equal((await byPath('/page/4')).discarded, false);
  assert.equal((await byPath('/page/3')).discarded, false);
});

test('a keep-awake site stays awake and is protected from Memory Saver', { skip }, async () => {
  const awake = await byPath('/page/1');
  assert.equal(awake.discarded, false);
  assert.equal(awake.autoDiscardable, false);
});

test('a keep-awake site opened in the background loads at once, without waiting in the queue', { skip }, async () => {
  await browser.evaluate(worker, `chrome.tabs.create({ url: '${local}/page/2?chat', active: false }).then(() => true)`);
  await patience.until(async () => (await byPath('/page/2?chat'))?.status === 'complete', 'the keep-awake tab to load');
  const tab = await byPath('/page/2?chat');
  assert.equal(tab.discarded, false);
  assert.equal(tab.title, 'Page 2');
});

test('a site removed from the list can sleep again', { skip }, async () => {
  await setSettings({ idleMinutes: 0.01, pressureIdleMinutes: 0.01, keepAwake: [] });
  await patience.until(async () => (await byPath('/page/1')).autoDiscardable === true, 'the removed site to lose its protection');
  assert.equal((await byPath('/page/1')).autoDiscardable, true);
  await patience.until(async () => { await sweep(); return (await byPath('/page/1')).discarded; }, 'the removed site to sleep');
  assert.equal((await byPath('/page/1')).discarded, true);
});
