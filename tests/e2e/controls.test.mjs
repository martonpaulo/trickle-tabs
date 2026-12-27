// The popup and the settings page change what the extension does.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
const settings = () => browser.evaluate(worker, "chrome.storage.local.get('trickle-tabs.settings').then((s) => s['trickle-tabs.settings'])");

async function openPage(path) {
  const { result } = await browser.send('Target.createTarget', { url: `chrome-extension://${extensionId}/${path}` });
  const session = (await browser.send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  // A new target starts on about:blank, already complete: wait for the extension page itself.
  const ready = path.startsWith('popup') ? popupReady : "location.protocol === 'chrome-extension:' && document.readyState === 'complete'";
  await patience.until(() => browser.evaluate(session, ready), `${path} to be ready`);
  return session;
}

before(async () => {
  if (skip) return;
  site = await startServer({ pages: 3 });
  browser = await patience.measure(() => launch({ extensionDir, startUrl: `${site.origin}/`, port: 9338 }));
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  // The worker's target is listed before its script has run and its extension API exists.
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.storage && globalThis.trickleTabs)"), 'the extension worker to start');
  extensionId = await browser.evaluate(worker, 'chrome.runtime.id');
  for (const n of [1, 2]) {
    await browser.evaluate(worker, `chrome.tabs.create({ url: '${site.origin}/page/${n}', active: true }).then(() => true)`);
    await patience.until(async () => (await tabs()).find((t) => t.url.endsWith(`/page/${n}`))?.status === 'complete', `page ${n} to finish loading`);
  }
});

after(async () => {
  await browser?.close();
  await site?.close();
});

// A new profile holds no data yet; the worker's start writes the version of the stored data (#41).
test('the worker records the version of the stored data', { skip }, async () => {
  const version = () => browser.evaluate(worker, "chrome.storage.local.get('trickle-tabs.version').then((s) => s['trickle-tabs.version'] ?? null)");
  await patience.until(async () => (await version()) === 1, 'the worker to record the stored data version');
  assert.equal(await version(), 1);
});

test('"Put other tabs to sleep now" puts every other web tab to sleep at once', { skip }, async () => {
  const popup = await openPage('popup.html');
  await browser.evaluate(popup, "document.getElementById('sleep-now').click(); true");
  await patience.until(async () => {
    const found = (await tabs()).filter((t) => t.url.startsWith(site.origin));
    return found.length >= 3 && found.every((t) => t.discarded);
  }, 'every web tab to sleep');
  const web = (await tabs()).filter((t) => t.url.startsWith(site.origin));
  assert.ok(web.length >= 3);
  assert.ok(web.every((t) => t.discarded), JSON.stringify(web.map((t) => [t.url, t.discarded])));
  // The popup writes its result after it renders again, a step after the tabs sleep.
  const result = () => browser.evaluate(popup, "document.getElementById('result').textContent");
  await patience.until(async () => /tabs are now sleeping/.test(await result()), 'the popup to say the tabs sleep');
  assert.match(await result(), /tabs are now sleeping/);
});

test('turning the extension off in the popup is remembered', { skip }, async () => {
  const popup = await openPage('popup.html');
  await browser.evaluate(popup, "document.getElementById('enabled').click(); true");
  const enabled = () => browser.evaluate(worker, "chrome.storage.local.get('trickle-tabs.enabled').then((s) => s['trickle-tabs.enabled'])");
  const badge = () => browser.evaluate(worker, 'chrome.action.getBadgeText({})');
  await patience.until(async () => (await enabled()) === false && (await badge()) === 'off', 'the popup to turn the extension off');
  assert.equal(await enabled(), false);
  assert.equal(await badge(), 'off');
  await browser.evaluate(popup, "document.getElementById('enabled').click(); true");
  await patience.until(async () => (await badge()) !== 'off', 'the popup to turn the extension on');
  assert.notEqual(await badge(), 'off');
});

test('a site added on the settings page is saved in its plain form', { skip }, async () => {
  const options = await openPage('options.html');
  await browser.evaluate(options, `(() => {
    document.getElementById('add-input').value = 'https://www.Support.Example.org/chat';
    document.getElementById('add-form').requestSubmit();
    return true;
  })()`);
  await patience.until(async () => (await settings())?.keepAwake?.includes('support.example.org'), 'the settings page to save the site');
  assert.ok((await settings()).keepAwake.includes('support.example.org'));
});

test('the settings page refuses text that is not a site', { skip }, async () => {
  const options = await openPage('options.html');
  await browser.evaluate(options, `(() => {
    document.getElementById('add-input').value = 'not a site';
    document.getElementById('add-form').requestSubmit();
    return true;
  })()`);
  const message = () => browser.evaluate(options, "document.getElementById('error').textContent");
  await patience.until(async () => /This is not a site address/.test(await message()), 'the settings page to refuse the text');
  assert.match(await message(), /This is not a site address/);
});

test('the settings page shows one section at a time, chosen from its side navigation', { skip }, async () => {
  const options = await openPage('options.html#always-awake');
  const state = () => browser.evaluate(options, `JSON.stringify({
    visible: [...document.querySelectorAll('section')].filter((s) => !s.hidden).map((s) => s.id),
    current: [...document.querySelectorAll('nav a[aria-current="page"]')].map((a) => a.textContent),
    names: [...document.querySelectorAll('nav a')].map((a) => a.textContent),
    label: document.querySelector('nav').getAttribute('aria-label'),
  })`).then(JSON.parse);
  let now = await state();
  assert.deepEqual(now.visible, ['always-awake']);
  assert.deepEqual(now.current, ['Always awake']);
  assert.deepEqual(now.names, ['Sleep', 'Sound and video', 'Always awake', 'About']);
  assert.ok(now.label);
  await browser.evaluate(options, "document.getElementById('nav-player').click(); true");
  await patience.until(async () => (await state()).visible.join() === 'sound-and-video', 'the settings page to show the sound and video section');
  now = await state();
  assert.deepEqual(now.visible, ['sound-and-video']);
  assert.deepEqual(now.current, ['Sound and video']);
  assert.equal(await browser.evaluate(options, 'location.hash'), '#sound-and-video');
});

test('the About section shows the manifest version, the author, the license, the Leo notice and labelled links', { skip }, async () => {
  const options = await openPage('options.html#about');
  const about = JSON.parse(await browser.evaluate(options, `JSON.stringify({
    visible: !document.getElementById('about').hidden,
    version: document.getElementById('about-version').textContent,
    manifest: chrome.runtime.getManifest().version,
    text: document.getElementById('about').textContent,
    links: [...document.querySelectorAll('#about a')].map((a) => ({ href: a.href, target: a.target, label: a.getAttribute('aria-label') })),
  })`));
  assert.ok(about.visible);
  assert.equal(about.version, `Version ${about.manifest}`);
  assert.match(about.text, /Made by\s+Marton Paulo/);
  assert.match(about.text, /© 2026 Marton Paulo\. MIT License\./);
  assert.match(about.text, /Leo.*Mozilla Public License 2\.0/);
  assert.equal(about.links.length, 5);
  for (const link of about.links) {
    assert.ok(link.label, `${link.href} has an accessible name`);
    assert.equal(link.target, '_blank');
  }
});

test('the popup and the settings page keep readable contrast in both schemes, and the navigation is reached with the keyboard', { skip }, async () => {
  for (const path of ['popup.html', 'options.html', 'options.html#always-awake']) {
    const page = await openPage(path);
    for (const scheme of ['light', 'dark']) {
      // Reduced motion, so no colour is read halfway through its transition when the Mac starts in the other scheme.
      const features = [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'reduce' }];
      await browser.send('Emulation.setEmulatedMedia', { features }, page);
      // Every visible text against the surface behind it, and the knob of a switch that is on against its track.
      const found = JSON.parse(await browser.evaluate(page, `(() => {
        // A switch the page has just turned on is still changing colour, from before the reduced motion (#35).
        document.getAnimations().forEach((animation) => animation.finish());
        const rgb = (c) => c.match(/[\\d.]+/g).map(Number);
        const lum = (c) => { const [r, g, b] = rgb(c).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
        const surface = (el) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (rgb(c)[3] !== 0) return c; } return getComputedStyle(document.body).backgroundColor; };
        const low = [...document.querySelectorAll('body *')]
          .filter((el) => el.getClientRects().length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
          .map((el) => [el.id || el.className || el.tagName, ratio(getComputedStyle(el).color, surface(el))])
          .filter(([, r]) => r < 4.5);
        const on = document.querySelector('.toggle:checked');
        return JSON.stringify({ low, knob: on ? ratio(getComputedStyle(on, '::after').backgroundColor, getComputedStyle(on).backgroundColor) : 3 });
      })()`));
      assert.deepEqual(found.low, [], `${path} ${scheme}`);
      assert.ok(found.knob >= 3, `${path} ${scheme}: switch knob ${found.knob}`);
    }
    await browser.send('Emulation.setEmulatedMedia', { features: [] }, page);
  }
  const options = await openPage('options.html');
  const focused = [];
  for (let i = 0; i < 4; i++) {
    for (const type of ['keyDown', 'keyUp']) await browser.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, options);
    focused.push(await browser.evaluate(options, 'document.activeElement.id'));
  }
  assert.ok(['nav-sleep', 'nav-player', 'nav-awake'].every((id) => focused.includes(id)), focused.join());
});

test('the settings page links Report a bug to the prefilled bug form (#26)', { skip }, async () => {
  const options = await openPage('options.html#about');
  const href = () => browser.evaluate(options, "document.getElementById('about-report').href");
  await patience.until(async () => new URL(await href()).searchParams.has('system'), 'the settings page to fill the report link');
  const url = new URL(await href());
  assert.equal(url.pathname, '/martonpaulo/trickle-tabs/issues/new');
  assert.equal(url.searchParams.get('template'), 'bug_report.yml');
  assert.equal(url.searchParams.get('title'), 'Trickle Tabs: ');
  assert.equal(url.searchParams.get('version'), JSON.parse(readFileSync(new URL('../../src/manifest.json', import.meta.url), 'utf8')).version);
  assert.equal(url.searchParams.get('system'), await browser.evaluate(options, 'navigator.userAgent'));
});
