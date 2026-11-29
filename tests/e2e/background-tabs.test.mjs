// End-to-end: opening links in background tabs, in a real headless Brave with the extension.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { copy } from '../../src/copy.js';
import { createPatience } from '../support/patience.mjs';

const PAGES = 8;
const extensionDir = fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let page;
let worker;
const patience = createPatience();

const tabs = () => browser.evaluate(worker,
  'chrome.tabs.query({}).then((ts) => ts.map((t) => ({ id: t.id, active: t.active, discarded: t.discarded, title: t.title, url: t.url, icon: t.favIconUrl ?? "" })))');

before(async () => {
  if (skip) return;
  site = await startServer({ pages: PAGES });
  browser = await patience.measure(() => launch({ extensionDir, startUrl: `${site.origin}/` }));
  page = await browser.attach((t) => t.type === 'page' && t.url.startsWith(site.origin), { timeoutMs: patience.budgets().limit });
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  // The worker's target is listed before its script has run and its extension API exists.
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.tabs)"), 'the extension worker to start');
  await patience.until(() => browser.evaluate(page, "Boolean(document.getElementById('l1'))"), 'the start page to show its links');

  // Cmd+click every link, the way a person opens many background tabs at once.
  for (let i = 1; i <= PAGES; i++) {
    const box = JSON.parse(await browser.evaluate(page, `JSON.stringify(document.getElementById('l${i}').getBoundingClientRect())`));
    for (const type of ['mousePressed', 'mouseReleased']) {
      await browser.send('Input.dispatchMouseEvent', {
        type, x: box.x + box.width / 2, y: box.y + box.height / 2, button: 'left', clickCount: 1, modifiers: 4,
      }, page);
    }
  }
  // Wait until every background tab has its title and icon. The queue loads two tabs at a time, so
  // the wait keeps at least the 40 s bound the fixed loop had before #23.
  await patience.until(async () => {
    const background = (await tabs()).filter((t) => !t.active);
    return background.length === PAGES && background.every((t) => t.discarded && t.icon);
  }, 'every background tab to sleep with its icon', { minLimitMs: 40_000 });
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('every background tab ends discarded, with its title and icon', { skip }, async () => {
  const background = (await tabs()).filter((t) => !t.active);
  assert.equal(background.length, PAGES);
  for (const tab of background) {
    const n = tab.url.match(/\/page\/(\d+)$/)[1];
    assert.equal(tab.discarded, true, `tab ${n} is discarded`);
    assert.equal(tab.title, `${copy.sleepMark}Page ${n}`, `tab ${n} has its title, marked as sleeping`);
    assert.match(tab.icon, new RegExp(`/icon/${n}\\.svg$`), `tab ${n} has its icon`);
  }
});

test('no more than two background tabs fetch their content at the same time', { skip }, async () => {
  // Images are requested only by a tab that is loading for real, so they show the parallelism.
  const images = site.requests.filter((r) => r.path.startsWith('/img/'));
  assert.equal(images.length, PAGES);
  for (const image of images) {
    const overlapping = images.filter((other) => Math.abs(other.at - image.at) < 900);
    assert.ok(overlapping.length <= 2, `${overlapping.length} image requests at ${image.path}`);
  }
});

test('opening a background tab loads its page', { skip }, async () => {
  const target = (await tabs()).find((t) => t.url.endsWith('/page/3'));
  await browser.evaluate(worker, `chrome.tabs.update(${target.id}, { active: true }).then(() => true)`);
  await patience.until(async () => {
    const tab = (await tabs()).find((t) => t.url.endsWith('/page/3'));
    return tab?.active && !tab.discarded;
  }, 'page 3 to load after it was opened');
});
