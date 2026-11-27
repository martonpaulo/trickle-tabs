// End-to-end: opening links in background tabs, in a real headless Brave with the extension.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { copy } from '../../src/copy.js';

const PAGES = 8;
const extensionDir = fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let page;
let worker;

const tabs = () => browser.evaluate(worker,
  'chrome.tabs.query({}).then((ts) => ts.map((t) => ({ id: t.id, active: t.active, discarded: t.discarded, title: t.title, url: t.url, icon: t.favIconUrl ?? "" })))');

before(async () => {
  if (skip) return;
  site = await startServer({ pages: PAGES });
  browser = await launch({ extensionDir, startUrl: `${site.origin}/` });
  await sleep(2000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  page = await browser.attach((t) => t.type === 'page' && t.url.startsWith(site.origin));
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'));

  // Cmd+click every link, the way a person opens many background tabs at once.
  for (let i = 1; i <= PAGES; i++) {
    const box = JSON.parse(await browser.evaluate(page, `JSON.stringify(document.getElementById('l${i}').getBoundingClientRect())`));
    for (const type of ['mousePressed', 'mouseReleased']) {
      await browser.send('Input.dispatchMouseEvent', {
        type, x: box.x + box.width / 2, y: box.y + box.height / 2, button: 'left', clickCount: 1, modifiers: 4,
      }, page);
    }
  }
  // Wait until every background tab has its title and icon, or give up after 40 seconds.
  for (let i = 0; i < 80; i++) {
    const background = (await tabs()).filter((t) => !t.active);
    if (background.length === PAGES && background.every((t) => t.discarded && t.icon)) break;
    await sleep(500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  }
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
  for (let i = 0; i < 20; i++) {
    const tab = (await tabs()).find((t) => t.url.endsWith('/page/3'));
    if (tab.active && !tab.discarded) return;
    await sleep(250);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  }
  assert.fail('page 3 did not load after it was opened');
});
