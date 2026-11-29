// The preview loads a page only as far as its title and icon need: no video, frames, fonts or
// scripts of other sites. Opening the tab loads the page in full.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { copy } from '../../src/copy.js';
import { cmdClick, tabQuery } from '../support/actions.mjs';
import { createPatience } from '../support/patience.mjs';

const PAGES = 4;
const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let worker;
const patience = createPatience();
const tabs = () => browser.evaluate(worker, tabQuery);
const hits = (prefix) => site.requests.filter((r) => r.path.startsWith(prefix)).length;

before(async () => {
  if (skip) return;
  site = await startServer({ pages: PAGES, heavy: true });
  browser = await patience.measure(() => launch({ extensionDir, startUrl: `${site.origin}/`, port: 9339 }));
  const page = await browser.attach((t) => t.type === 'page' && t.url.startsWith(site.origin), { timeoutMs: patience.budgets().limit });
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  // The worker's target is listed before its script has run and its extension API exists.
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.tabs)"), 'the extension worker to start');
  await patience.until(() => browser.evaluate(page, "Boolean(document.getElementById('l1'))"), 'the start page to show its links');
  await cmdClick(browser, page, Array.from({ length: PAGES }, (_, i) => `l${i + 1}`));
  await patience.until(async () => {
    const background = (await tabs()).filter((t) => t.index > 0);
    return background.length === PAGES && background.every((t) => t.discarded && t.icon);
    // the queue loads two tabs at a time: keep the 30 s bound the fixed loop had before #23
  }, 'every background tab to sleep with its icon', { minLimitMs: 30_000 });
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('the preview fetches the page and its icon, and no script when the page has a title', { skip }, async () => {
  assert.equal(hits('/icon/'), PAGES);
  assert.equal(hits('/first.js'), 0);
});

test('a page whose title a script sets gets its title from a second preview with its own scripts', { skip }, async () => {
  await browser.evaluate(worker, `chrome.tabs.create({ url: '${site.origin}/scripted/7', active: false }).then(() => true)`);
  await patience.until(async () => {
    const tab = (await tabs()).find((t) => t.url.endsWith('/scripted/7'));
    return tab?.discarded && tab.title === `${copy.sleepMark}Scripted 7`;
    // a second preview with its scripts: keep the 20 s bound the fixed loop had before #23
  }, 'the scripted page to sleep with its title', { minLimitMs: 20_000 });
  const tab = (await tabs()).find((t) => t.url.endsWith('/scripted/7'));
  assert.equal(tab.title, `${copy.sleepMark}Scripted 7`);
  assert.equal(tab.discarded, true);
  assert.equal(hits('/title.js'), 1, 'the script loads only in the second preview');
});

test('the preview fetches no video, frame, font or script of another site', { skip }, async () => {
  assert.deepEqual({ third: hits('/third.js'), frame: hits('/frame'), clip: hits('/clip'), font: hits('/font') },
    { third: 0, frame: 0, clip: 0, font: 0 });
});

test('opening the tab loads the page in full', { skip }, async () => {
  const tab = (await tabs()).find((t) => t.url.endsWith('/page/2'));
  await browser.evaluate(worker, `chrome.tabs.update(${tab.id}, { active: true }).then(() => true)`);
  await patience.until(() => hits('/third.js?2') >= 1 && hits('/frame?2') >= 1, 'the opened tab to load its script and frame');
  assert.ok(hits('/third.js?2') >= 1, 'the script of another site loads');
  assert.ok(hits('/frame?2') >= 1, 'the frame loads');
});
