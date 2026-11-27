// Tabs that must stay awake: typed text not sent yet, and sites allowed to send notifications.
// Also the toolbar count and "Put this tab to sleep".
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { tabQuery } from '../support/actions.mjs';
import { copy } from '../../src/copy.js';

const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';
const QUICK = { idleMinutes: 0.01, pressureIdleMinutes: 0.01, keepAwake: [] };

let site;
let local; // the same site under a second host name, allowed to send notifications
let browser;
let worker;
const tabs = () => browser.evaluate(worker, tabQuery.replace('icon: t.favIconUrl ?? ""', 'icon: t.favIconUrl ?? "", autoDiscardable: t.autoDiscardable'));
const byPath = async (path) => (await tabs()).find((t) => t.url.endsWith(path));
const run = (code) => browser.evaluate(worker, `(async () => { ${code}; return true; })()`);
const sweep = () => run('await globalThis.trickleTabs.sweep()');
const openActive = async (url) => { await run(`await chrome.tabs.create({ url: '${url}', active: true })`); await sleep(2000); };  // timing-dependent (#20): a fixed wait, to become a wait on the condition

before(async () => {
  if (skip) return;
  site = await startServer({ pages: 3 });
  local = site.origin.replace('127.0.0.1', 'localhost');
  browser = await launch({ extensionDir, startUrl: `${site.origin}/`, port: 9372 });
  await sleep(2000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'));
  await run(`await chrome.storage.local.set({ 'trickle-tabs.settings': ${JSON.stringify(QUICK)} })`);
  await run(`await chrome.contentSettings.notifications.set({ primaryPattern: '${local}/*', setting: 'allow' })`);
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('a tab with typed text stays awake until the text is sent', { skip }, async () => {
  await openActive(`${site.origin}/form`);
  const form = await browser.attach((t) => t.type === 'page' && t.url.endsWith('/form'));
  await browser.evaluate(form, "document.getElementById('text').focus(); true");
  await browser.send('Input.insertText', { text: 'a reply I am still writing' }, form);
  await sleep(500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  await openActive(`${site.origin}/page/1`);
  await sweep();
  assert.equal((await byPath('/form')).discarded, false, 'the tab with typed text stays awake');

  const formTab = await byPath('/form');
  await run(`await chrome.tabs.update(${formTab.id}, { active: true })`);
  await sleep(500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  await browser.evaluate(form, "document.getElementById('send').click(); true");
  await sleep(1500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  await openActive(`${site.origin}/page/2`);
  await sleep(1000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  await sweep();
  await sleep(500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  assert.equal((await tabs()).find((t) => t.url.includes('/sent')).discarded, true, 'after sending, the tab can sleep');
});

test('a site allowed to send notifications loads at once in the background and stays awake', { skip }, async () => {
  await run(`await chrome.tabs.create({ url: '${local}/page/3', active: false })`);
  await sleep(3000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  await sweep();
  await sleep(500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  const chat = await byPath('/page/3');
  assert.equal(chat.discarded, false);
  assert.equal(chat.title, 'Page 3');
  assert.equal(chat.autoDiscardable, false, 'Brave Memory Saver also leaves it awake');
});

test('the toolbar icon shows how many tabs sleep', { skip }, async () => {
  const sleeping = (await tabs()).filter((t) => t.discarded || t.status === 'unloaded').length;
  await sleep(500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  assert.equal(await browser.evaluate(worker, 'chrome.action.getBadgeText({})'), sleeping > 0 ? String(sleeping) : '');
});

test('"Put this tab to sleep" puts the current tab to sleep and goes back to the previous tab', { skip }, async () => {
  await openActive(`${site.origin}/page/1?current`);
  const before = await byPath('/page/1?current');
  assert.equal(await browser.evaluate(worker, 'globalThis.trickleTabs.sleepThisTab()'), true);
  await sleep(500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  const after = await byPath('/page/1?current');
  assert.equal(after.active, false);
  assert.equal(after.discarded, true);
  assert.notEqual(before.id, undefined);
  assert.equal(after.title, `${copy.sleepMark}Page 1`, 'the tab strip shows that Trickle Tabs put the tab to sleep');
});

test('a sleeping tab gets its own title back when it loads again', { skip }, async () => {
  const asleep = await byPath('/page/1?current');
  await run(`await chrome.tabs.update(${asleep.id}, { active: true })`);
  await sleep(2500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  assert.equal((await byPath('/page/1?current')).title, 'Page 1');
});
