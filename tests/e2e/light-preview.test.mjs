// The preview loads a page only as far as its title and icon need: no video, frames, fonts or
// scripts of other sites. Opening the tab loads the page in full.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { copy } from '../../src/copy.js';
import { cmdClick, tabQuery } from '../support/actions.mjs';

const PAGES = 4;
const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let worker;
const tabs = () => browser.evaluate(worker, tabQuery);
const hits = (prefix) => site.requests.filter((r) => r.path.startsWith(prefix)).length;

before(async () => {
  if (skip) return;
  site = await startServer({ pages: PAGES, heavy: true });
  browser = await launch({ extensionDir, startUrl: `${site.origin}/`, port: 9339 });
  await sleep(2000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  const page = await browser.attach((t) => t.type === 'page' && t.url.startsWith(site.origin));
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'));
  await cmdClick(browser, page, Array.from({ length: PAGES }, (_, i) => `l${i + 1}`));
  for (let i = 0; i < 60; i++) {
    const background = (await tabs()).filter((t) => t.index > 0);
    if (background.length === PAGES && background.every((t) => t.discarded && t.icon)) break;
    await sleep(500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  }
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
  for (let i = 0; i < 40; i++) {
    const tab = (await tabs()).find((t) => t.url.endsWith('/scripted/7'));
    if (tab?.discarded && tab.title === `${copy.sleepMark}Scripted 7`) break;
    await sleep(500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  }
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
  await sleep(3500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  assert.ok(hits('/third.js?2') >= 1, 'the script of another site loads');
  assert.ok(hits('/frame?2') >= 1, 'the frame loads');
});
