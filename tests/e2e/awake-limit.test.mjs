// With a limit of awake tabs, opening one more tab puts the least recently used tab to sleep at
// once, and the popup counts the tabs put to sleep today.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { tabQuery } from '../support/actions.mjs';

const LIMIT = 2;
const PAGES = 4;
const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let worker;
const tabs = () => browser.evaluate(worker, tabQuery);

before(async () => {
  if (skip) return;
  site = await startServer({ pages: PAGES });
  browser = await launch({ extensionDir, startUrl: `${site.origin}/`, port: 9373 });
  await sleep(2000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'));
  const settings = { idleMinutes: null, pressureIdleMinutes: null, maxAwakeTabs: LIMIT, keepAwake: [] };
  await browser.evaluate(worker, `chrome.storage.local.set({ 'trickle-tabs.settings': ${JSON.stringify(settings)} }).then(() => true)`);
  // A person reads one page after another, each in a new tab.
  for (let n = 1; n <= PAGES; n++) {
    await browser.evaluate(worker, `chrome.tabs.create({ url: '${site.origin}/page/${n}', active: true }).then(() => true)`);
    await sleep(2500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  }
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('beyond the limit, the least recently used tabs sleep without waiting for the idle time', { skip }, async () => {
  const web = (await tabs()).filter((t) => t.url.startsWith(site.origin));
  const awakeBackground = web.filter((t) => !t.active && !t.discarded && t.status !== 'unloaded');
  assert.ok(awakeBackground.length <= LIMIT, `${awakeBackground.length} background tabs awake`);
  assert.equal(web.find((t) => t.url.endsWith('/page/1')).discarded, true, 'the least recently used page sleeps');
  assert.equal(web.find((t) => t.url.endsWith(`/page/${PAGES}`)).active, true);
});

test('the popup counts the tabs put to sleep today', { skip }, async () => {
  const id = await browser.evaluate(worker, 'chrome.runtime.id');
  const { result } = await browser.send('Target.createTarget', { url: `chrome-extension://${id}/popup.html` });
  await sleep(1500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  const popup = (await browser.send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  assert.match(await browser.evaluate(popup, "document.getElementById('today').textContent"), /^Today, [1-9]\d* tabs? went to sleep\.$/);
});
