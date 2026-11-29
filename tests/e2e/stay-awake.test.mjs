// Tabs that must stay awake: typed text not sent yet, and sites allowed to send notifications.
// Also the toolbar count and "Put this tab to sleep".
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { applySettings, tabQuery } from '../support/actions.mjs';
import { copy } from '../../src/copy.js';
import { createPatience } from '../support/patience.mjs';

const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';
const QUICK = { idleMinutes: 0.01, pressureIdleMinutes: 0.01, keepAwake: [] };

let site;
let local; // the same site under a second host name, allowed to send notifications
let browser;
let worker;
const patience = createPatience();
const tabs = () => browser.evaluate(worker, tabQuery.replace('icon: t.favIconUrl ?? ""', 'icon: t.favIconUrl ?? "", autoDiscardable: t.autoDiscardable'));
const byPath = async (path) => (await tabs()).find((t) => t.url.endsWith(path));
const run = (code) => browser.evaluate(worker, `(async () => { ${code}; return true; })()`);
const sweep = () => run('await globalThis.trickleTabs.sweep()');
const openActive = async (url) => {
  await run(`await chrome.tabs.create({ url: '${url}', active: true })`);
  await patience.until(async () => (await tabs()).find((t) => t.url === url)?.status === 'complete', `${url} to finish loading`);
};
// The idle time of these tests is under a second: a sweep before a tab has been idle that long
// would leave it awake whatever the extension does, so a test that expects a sleep or a refusal waits for it.
// The path is matched anywhere in the URL: a sent form adds its query, as /sent?text=...
const idle = (path) => patience.until(
  () => browser.evaluate(worker, `chrome.tabs.query({}).then((ts) => { const t = ts.find((x) => x.url.includes('${path}')); return Boolean(t) && Date.now() - t.lastAccessed > 800; })`),
  `${path} to be idle for 800 ms`);

before(async () => {
  if (skip) return;
  site = await startServer({ pages: 3 });
  local = site.origin.replace('127.0.0.1', 'localhost');
  browser = await patience.measure(() => launch({ extensionDir, startUrl: `${site.origin}/`, port: 9372 }));
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  // The worker's target is listed before its script has run and its extension API exists.
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.storage && globalThis.trickleTabs)"), 'the extension worker to start');
  await applySettings(browser, worker, patience, QUICK);
  await run(`await chrome.contentSettings.notifications.set({ primaryPattern: '${local}/*', setting: 'allow' })`);
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('a tab with typed text stays awake until the text is sent', { skip }, async () => {
  await openActive(`${site.origin}/form`);
  const form = await browser.attach((t) => t.type === 'page' && t.url.endsWith('/form'), { timeoutMs: patience.budgets().limit });
  await browser.evaluate(form, "document.getElementById('text').focus(); true");
  await browser.send('Input.insertText', { text: 'a reply I am still writing' }, form);
  await patience.until(() => browser.evaluate(form, "document.getElementById('text').value === 'a reply I am still writing'"), 'the typed text to be in the field');
  await patience.settle(); // the page reports its typed text to the extension: nothing observable says when it has
  await openActive(`${site.origin}/page/1`);
  await idle('/form');
  await sweep();
  assert.equal((await byPath('/form')).discarded, false, 'the tab with typed text stays awake');

  const formTab = await byPath('/form');
  await run(`await chrome.tabs.update(${formTab.id}, { active: true })`);
  await patience.until(async () => (await byPath('/form'))?.active, 'the form tab to be active');
  await browser.evaluate(form, "document.getElementById('send').click(); true");
  await patience.until(async () => (await tabs()).find((t) => t.url.includes('/sent'))?.status === 'complete', 'the sent page to load');
  await openActive(`${site.origin}/page/2`);
  await idle('/sent');
  await patience.until(async () => { await sweep(); return (await tabs()).find((t) => t.url.includes('/sent')).discarded; }, 'the tab to sleep after sending');
  assert.equal((await tabs()).find((t) => t.url.includes('/sent')).discarded, true, 'after sending, the tab can sleep');
});

test('a site allowed to send notifications loads at once in the background and stays awake', { skip }, async () => {
  await run(`await chrome.tabs.create({ url: '${local}/page/3', active: false })`);
  await patience.until(async () => (await byPath('/page/3'))?.title === 'Page 3', 'the notification site to load in the background');
  await idle('/page/3');
  await sweep();
  const chat = await byPath('/page/3');
  assert.equal(chat.discarded, false);
  assert.equal(chat.title, 'Page 3');
  assert.equal(chat.autoDiscardable, false, 'Brave Memory Saver also leaves it awake');
});

test('the toolbar icon shows how many tabs sleep', { skip }, async () => {
  const sleeping = async () => (await tabs()).filter((t) => t.discarded || t.status === 'unloaded').length;
  const badge = () => browser.evaluate(worker, 'chrome.action.getBadgeText({})');
  const expected = async () => { const count = await sleeping(); return count > 0 ? String(count) : ''; };
  await patience.until(async () => (await badge()) === (await expected()), 'the toolbar count to match the sleeping tabs');
  assert.equal(await badge(), await expected());
});

test('"Put this tab to sleep" puts the current tab to sleep and goes back to the previous tab', { skip }, async () => {
  await openActive(`${site.origin}/page/1?current`);
  const before = await byPath('/page/1?current');
  assert.equal(await browser.evaluate(worker, 'globalThis.trickleTabs.sleepThisTab()'), true);
  await patience.until(async () => { const tab = await byPath('/page/1?current'); return !tab.active && tab.discarded; }, 'the current tab to sleep and hand over');
  const after = await byPath('/page/1?current');
  assert.equal(after.active, false);
  assert.equal(after.discarded, true);
  assert.notEqual(before.id, undefined);
  assert.equal(after.title, `${copy.sleepMark}Page 1`, 'the tab strip shows that Trickle Tabs put the tab to sleep');
});

test('a sleeping tab gets its own title back when it loads again', { skip }, async () => {
  const asleep = await byPath('/page/1?current');
  await run(`await chrome.tabs.update(${asleep.id}, { active: true })`);
  await patience.until(async () => (await byPath('/page/1?current')).title === 'Page 1', 'the tab to load again with its own title');
  assert.equal((await byPath('/page/1?current')).title, 'Page 1');
});
