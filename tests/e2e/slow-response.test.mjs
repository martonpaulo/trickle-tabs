// Regression: a background tab whose server answers slowly must keep its URL and title.
// Discarding a tab before its first page commits leaves the tab blank.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { copy } from '../../src/copy.js';
import { createPatience } from '../support/patience.mjs';

const PAGES = 3;
// Each page answers after this delay; six slow tabs at once may take several times that to sleep.
const HEADER_DELAY_MS = 1500;
const extensionDir = fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let worker;
const patience = createPatience();

const tabs = () => browser.evaluate(worker,
  'chrome.tabs.query({}).then((ts) => ts.map((t) => ({ active: t.active, discarded: t.discarded, title: t.title, url: t.url, pendingUrl: t.pendingUrl ?? "" })))');

before(async () => {
  if (skip) return;
  site = await startServer({ pages: PAGES, headerDelayMs: HEADER_DELAY_MS });
  browser = await patience.measure(() => launch({ extensionDir, startUrl: `${site.origin}/`, port: 9334 }));
  const page = await browser.attach((t) => t.type === 'page' && t.url.startsWith(site.origin), { timeoutMs: patience.budgets().limit });
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  // The worker's target is listed before its script has run and its extension API exists.
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.tabs)"), 'the extension worker to start');
  await patience.until(() => browser.evaluate(page, "Boolean(document.getElementById('l1'))"), 'the start page to show its links');
  // Two ways to open background tabs: Cmd+click on links (pages 1-3), and the browser creating
  // the tabs itself, as "Open all bookmarks" does (pages 4-6).
  for (let i = 1; i <= PAGES; i++) {
    const box = JSON.parse(await browser.evaluate(page, `JSON.stringify(document.getElementById('l${i}').getBoundingClientRect())`));
    for (const type of ['mousePressed', 'mouseReleased']) {
      await browser.send('Input.dispatchMouseEvent', {
        type, x: box.x + box.width / 2, y: box.y + box.height / 2, button: 'left', clickCount: 1, modifiers: 4,
      }, page);
    }
  }
  await browser.evaluate(worker, `(async () => {
    for (let i = ${PAGES} + 1; i <= ${PAGES} * 2; i++) await chrome.tabs.create({ url: '${site.origin}/page/' + i, active: false });
    return true;
  })()`);
  await patience.until(async () => {
    const background = (await tabs()).filter((t) => !t.active);
    return background.length === PAGES * 2 && background.every((t) => t.discarded && t.title.startsWith(`${copy.sleepMark}Page`));
  }, 'every background tab to sleep with its title', { minLimitMs: PAGES * 2 * HEADER_DELAY_MS * 3 });
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('slow background tabs keep their URL and title', { skip }, async () => {
  const background = (await tabs()).filter((t) => !t.active);
  assert.equal(background.length, PAGES * 2);
  const urls = background.map((t) => t.url || t.pendingUrl).sort();
  assert.deepEqual(urls, Array.from({ length: PAGES * 2 }, (_, i) => `${site.origin}/page/${i + 1}`));
  for (const tab of background) {
    assert.match(tab.title, new RegExp(`^${copy.sleepMark}Page \\d$`), `title of ${tab.url || tab.pendingUrl || 'a blank tab'}`);
    assert.equal(tab.discarded, true);
  }
});
