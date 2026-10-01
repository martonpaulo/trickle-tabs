// The popup and the settings page change what the extension does.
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
let extensionId;
const tabs = () => browser.evaluate(worker, tabQuery);
const settings = () => browser.evaluate(worker, "chrome.storage.local.get('trickle-tabs.settings').then((s) => s['trickle-tabs.settings'])");

async function openPage(path) {
  const { result } = await browser.send('Target.createTarget', { url: `chrome-extension://${extensionId}/${path}` });
  await sleep(1500);
  return (await browser.send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
}

before(async () => {
  if (skip) return;
  site = await startServer({ pages: 3 });
  browser = await launch({ extensionDir, startUrl: `${site.origin}/`, port: 9338 });
  await sleep(2000);
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'));
  extensionId = await browser.evaluate(worker, 'chrome.runtime.id');
  for (const n of [1, 2]) {
    await browser.evaluate(worker, `chrome.tabs.create({ url: '${site.origin}/page/${n}', active: true }).then(() => true)`);
    await sleep(2500);
  }
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('"Put other tabs to sleep now" puts every other web tab to sleep at once', { skip }, async () => {
  const popup = await openPage('popup.html');
  await browser.evaluate(popup, "document.getElementById('sleep-now').click(); true");
  await sleep(1500);
  const web = (await tabs()).filter((t) => t.url.startsWith(site.origin));
  assert.ok(web.length >= 3);
  assert.ok(web.every((t) => t.discarded), JSON.stringify(web.map((t) => [t.url, t.discarded])));
  assert.match(await browser.evaluate(popup, "document.getElementById('result').textContent"), /tabs are now sleeping/);
});

test('turning the extension off in the popup is remembered', { skip }, async () => {
  const popup = await openPage('popup.html');
  await browser.evaluate(popup, "document.getElementById('enabled').click(); true");
  await sleep(500);
  assert.equal(await browser.evaluate(worker, "chrome.storage.local.get('trickle-tabs.enabled').then((s) => s['trickle-tabs.enabled'])"), false);
  assert.equal(await browser.evaluate(worker, 'chrome.action.getBadgeText({})'), 'off');
  await browser.evaluate(popup, "document.getElementById('enabled').click(); true");
  await sleep(500);
  assert.notEqual(await browser.evaluate(worker, 'chrome.action.getBadgeText({})'), 'off');
});

test('a site added on the settings page is saved in its plain form', { skip }, async () => {
  const options = await openPage('options.html');
  await browser.evaluate(options, `(() => {
    document.getElementById('add-input').value = 'https://www.Support.Example.org/chat';
    document.getElementById('add-form').requestSubmit();
    return true;
  })()`);
  await sleep(500);
  assert.ok((await settings()).keepAwake.includes('support.example.org'));
});

test('the settings page refuses text that is not a site', { skip }, async () => {
  const options = await openPage('options.html');
  await browser.evaluate(options, `(() => {
    document.getElementById('add-input').value = 'not a site';
    document.getElementById('add-form').requestSubmit();
    return true;
  })()`);
  await sleep(300);
  assert.match(await browser.evaluate(options, "document.getElementById('error').textContent"), /Type a site/);
});
