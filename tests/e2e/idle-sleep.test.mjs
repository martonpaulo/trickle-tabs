// Tabs nobody looked at go to sleep; tabs that must stay awake do not.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { tabQuery } from '../support/actions.mjs';

const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let worker;
let local; // the same site under a second host name, to test the keep-awake list
const tabs = () => browser.evaluate(worker, tabQuery.replace('icon: t.favIconUrl ?? ""', 'icon: t.favIconUrl ?? "", pinned: t.pinned, autoDiscardable: t.autoDiscardable'));
const byPath = async (path) => (await tabs()).find((t) => t.url.endsWith(path));
const setSettings = (value) => browser.evaluate(worker, `chrome.storage.local.set({ 'trickle-tabs.settings': ${JSON.stringify(value)} }).then(() => true)`);
const sweep = () => browser.evaluate(worker, 'globalThis.trickleTabs.sweep().then(() => true)');

before(async () => {
  if (skip) return;
  site = await startServer({ pages: 4 });
  local = site.origin.replace('127.0.0.1', 'localhost');
  browser = await launch({ extensionDir, startUrl: `${site.origin}/`, port: 9337 });
  await sleep(2000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'));
  // Tabs a person opened and read: each was the active tab once, so none waits in the queue.
  for (const url of [`${local}/page/1`, `${site.origin}/page/2`, `${site.origin}/page/3`, `${site.origin}/page/4`]) {
    await browser.evaluate(worker, `chrome.tabs.create({ url: '${url}', active: true }).then(() => true)`);
    await sleep(2500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  }
  const pinned = await byPath('/page/3');
  await browser.evaluate(worker, `chrome.tabs.update(${pinned.id}, { pinned: true }).then(() => true)`);
  await setSettings({ idleMinutes: 0.01, pressureIdleMinutes: 0.01, keepAwake: ['localhost'] });
  await sleep(1500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  await sweep();
  await sleep(1000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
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
  await sleep(4000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  const tab = await byPath('/page/2?chat');
  assert.equal(tab.discarded, false);
  assert.equal(tab.title, 'Page 2');
});

test('a site removed from the list can sleep again', { skip }, async () => {
  await setSettings({ idleMinutes: 0.01, pressureIdleMinutes: 0.01, keepAwake: [] });
  await sleep(1000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  assert.equal((await byPath('/page/1')).autoDiscardable, true);
  await sweep();
  await sleep(1000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  assert.equal((await byPath('/page/1')).discarded, true);
});
