// The popup's tools for the tabs of one window: copy as Markdown, close duplicates, bookmark.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { popupReady, tabQuery } from '../support/actions.mjs';
import { createPatience } from '../support/patience.mjs';

const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let worker;
let extensionId;
const patience = createPatience();
const tabs = () => browser.evaluate(worker, tabQuery);
const text = (page, id) => browser.evaluate(page, `document.getElementById('${id}').textContent`);
const click = (page, id) => browser.evaluate(page, `document.getElementById('${id}').click(); true`, { userGesture: true });

async function openPopup() {
  const { result } = await browser.send('Target.createTarget', { url: `chrome-extension://${extensionId}/popup.html` });
  const page = (await browser.send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  await patience.until(() => browser.evaluate(page, popupReady), 'the popup to be ready');
  // The clipboard accepts text only from a focused page.
  await browser.send('Emulation.setFocusEmulationEnabled', { enabled: true }, page);
  return page;
}

before(async () => {
  if (skip) return;
  site = await startServer({ pages: 3 });
  browser = await patience.measure(() => launch({ extensionDir, startUrl: `${site.origin}/`, port: 9376 }));
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  // The worker's target is listed before its script has run and its extension API exists.
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.storage && globalThis.trickleTabs)"), 'the extension worker to start');
  extensionId = await browser.evaluate(worker, 'chrome.runtime.id');
  await browser.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'], origin: `chrome-extension://${extensionId}` });
  // Each tab is found by the ID it was created with, as a URL can still be pending. A tab that
  // left the front before it loaded may sleep at once, which gives it a new ID: then its URL finds it.
  for (const path of ['page/1', 'page/2', 'page/1/?utm_source=mail&fbclid=x']) {
    const url = `${site.origin}/${path}`;
    const id = await browser.evaluate(worker, `chrome.tabs.create({ url: '${url}', active: true }).then((t) => t.id)`);
    let seen;
    try {
      await patience.until(async () => {
        seen = (await tabs()).find((t) => t.id === id || t.url === url);
        return seen?.status === 'complete' || seen?.discarded;
      }, `${path} to finish loading or sleep`);
    } catch (error) {
      error.message += ` Last seen: ${JSON.stringify(seen ?? null)}.`;
      throw error;
    }
  }
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('the web tabs of the window are copied as a Markdown list, and a sleeping tab stays asleep', { skip }, async () => {
  const page2 = (await tabs()).find((t) => t.url === `${site.origin}/page/2`);
  await browser.evaluate(worker, `chrome.tabs.discard(${page2.id}).then(() => true)`);
  await patience.until(async () => (await tabs()).find((t) => t.url === `${site.origin}/page/2`)?.discarded, 'page 2 to sleep');
  const popup = await openPopup();
  await click(popup, 'copy-tabs');
  await patience.until(async () => (await browser.evaluate(popup, 'navigator.clipboard.readText()')).includes(`- [Page 2](${site.origin}/page/2)`), 'the clipboard to hold the Markdown list');
  const clipboard = await browser.evaluate(popup, 'navigator.clipboard.readText()');
  const lines = clipboard.split('\n');
  assert.ok(lines.includes(`- [Page 2](${site.origin}/page/2)`), clipboard);
  assert.ok(lines.every((line) => /^- \[[^\]]+\]\(http:\/\/127\.0\.0\.1:\d+\/.*\)$/.test(line)), clipboard);
  assert.ok(!clipboard.includes('chrome-extension://'), clipboard);
  assert.match(await text(popup, 'result'), new RegExp(`Copied ${lines.length} links as Markdown`));
  assert.ok((await tabs()).find((t) => t.url === `${site.origin}/page/2`).discarded);
});

test('duplicate tabs close only after the person confirms, and cancel closes none', { skip }, async () => {
  let popup = await openPopup();
  const before = (await tabs()).length;
  await click(popup, 'find-duplicates');
  await patience.until(async () => (await browser.evaluate(popup, "document.getElementById('duplicates-view').hidden")) === false, 'the duplicates view to open');
  assert.equal(await browser.evaluate(popup, "document.getElementById('duplicates-view').hidden"), false);
  assert.match(await browser.evaluate(popup, "document.querySelector('#duplicates-groups .kept').textContent"), /^Page 1.*Stays open$/);
  assert.equal(await browser.evaluate(popup, "document.querySelectorAll('#duplicates-groups input:checked').length"), 1);
  assert.equal(await text(popup, 'duplicates-close'), 'Close 1 tab');
  // Unchecking every tab leaves nothing to close, so the button waits.
  assert.equal(await browser.evaluate(popup, `(() => {
    const box = document.querySelector('#duplicates-groups input');
    box.checked = false;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    const button = document.getElementById('duplicates-close');
    const state = [button.textContent, button.disabled].join();
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    return state;
  })()`), 'Close tabs,true');
  await click(popup, 'duplicates-cancel');
  await patience.until(async () => (await browser.evaluate(popup, "document.getElementById('duplicates-view').hidden")) === true, 'the duplicates view to close');
  await patience.settle(); // cancel must close no tab: a quiet period, since nothing observable says a close is not coming
  assert.equal((await tabs()).length, before);

  await click(popup, 'find-duplicates');
  await patience.until(async () => (await browser.evaluate(popup, "document.getElementById('duplicates-view').hidden")) === false, 'the duplicates view to open again');
  await browser.evaluate(popup, "document.getElementById('duplicates-view').requestSubmit(); true");
  await patience.until(async () => (await tabs()).length === before - 1 && /Closed 1 tab/.test(await text(popup, 'result')), 'the duplicate to close');
  const left = await tabs();
  assert.equal(left.length, before - 1);
  assert.equal(left.filter((t) => t.url.startsWith(`${site.origin}/page/1`)).length, 1);
  assert.match(await text(popup, 'result'), /Closed 1 tab/);

  popup = await openPopup();
  await click(popup, 'find-duplicates');
  await patience.until(async () => /no duplicate tabs/.test(await text(popup, 'result')), 'the popup to say there are no duplicates');
  assert.match(await text(popup, 'result'), /no duplicate tabs/);
});

test('checked tabs are saved as bookmarks in the chosen folder, with their clean titles', { skip }, async () => {
  const popup = await openPopup();
  await click(popup, 'bookmark-tabs');
  const folderNames = () => browser.evaluate(popup, "[...document.getElementById('folder').options].map((o) => o.textContent)");
  await patience.until(async () => (await folderNames()).length >= 2 && (await browser.evaluate(popup, "document.querySelectorAll('#bookmarks-list label').length > 0")), 'the bookmark folders and tabs to be listed');
  const folders = await folderNames();
  assert.ok(folders.length >= 2, folders.join());
  // Uncheck every tab but Page 2, and choose the second folder.
  const button = await browser.evaluate(popup, `(() => {
    for (const label of document.querySelectorAll('#bookmarks-list label')) document.getElementById(label.htmlFor).checked = label.firstChild.textContent === 'Page 2';
    document.getElementById('bookmarks-list').dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('folder').selectedIndex = 1;
    const text = document.getElementById('bookmarks-save').textContent;
    document.getElementById('bookmarks-view').requestSubmit();
    return text;
  })()`);
  assert.equal(button, 'Save 1 bookmark');
  const search = () => browser.evaluate(worker, `chrome.bookmarks.search({ url: '${site.origin}/page/2' })`);
  await patience.until(async () => (await search()).length === 1, 'the bookmark to be saved');
  const saved = await search();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].title, 'Page 2');
  const [folder] = await browser.evaluate(worker, `chrome.bookmarks.get('${saved[0].parentId}')`);
  assert.equal(folder.title, folders[1].split(' / ').at(-1));
  assert.match(await text(popup, 'result'), /Saved 1 bookmark in /);
});

test('a tab waiting in the queue to load is copied and saved with its address', { skip }, async () => {
  // A background tab is held at creation: its tab object has no address yet, only the queue has it.
  // At most two load at a time, so of five tabs opened at once the last ones wait.
  await browser.evaluate(worker, `Promise.all([1, 2, 3, 4, 5].map((n) => chrome.tabs.create({ url: '${site.origin}/page/3?waiting=' + n, active: false }))).then(() => true)`);
  const waiting = await patience.until(async () => (await tabs()).find((t) => t.url === '' && t.discarded), 'a tab to wait in the queue');
  assert.ok(waiting, 'no tab is waiting in the queue');
  const popup = await openPopup();
  const addresses = (value) => [1, 2, 3, 4, 5].every((n) => value.includes(`/page/3?waiting=${n}`));
  await click(popup, 'copy-tabs');
  await patience.until(async () => addresses(await browser.evaluate(popup, 'navigator.clipboard.readText()')), 'the clipboard to hold every waiting address');
  const clipboard = await browser.evaluate(popup, 'navigator.clipboard.readText()');
  await click(popup, 'bookmark-tabs');
  await patience.until(async () => addresses(await text(popup, 'bookmarks-list')), 'the bookmark list to hold every waiting address');
  const list = await text(popup, 'bookmarks-list');
  for (const n of [1, 2, 3, 4, 5]) {
    assert.ok(clipboard.includes(`(${site.origin}/page/3?waiting=${n})`), `waiting=${n} not copied`);
    assert.ok(list.includes(`/page/3?waiting=${n}`), `waiting=${n} not listed`);
  }
});

