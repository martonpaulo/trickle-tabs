// A tab whose player plays with sound on stays awake, even when the browser hears nothing for a
// moment: the browser's "audible" flag turns false during a quiet passage or at a low volume.
// A paused or muted player does not keep its tab awake.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { applySettings, tabQuery } from '../support/actions.mjs';
import { createPatience } from '../support/patience.mjs';

const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';
// Players of the same site must not pause each other here; only sleep is tested.
const QUIET = { idleMinutes: null, pressureIdleMinutes: null, maxAwakeTabs: null, keepAwake: [], onePlayerPerSite: false };
// So quiet that the browser hears nothing, while the player still plays with its sound on.
const NEAR_SILENT = 0.0001;

let site;
let browser;
let worker;
const patience = createPatience();
const run = (code) => browser.evaluate(worker, `(async () => { ${code}; return true; })()`);
const setSettings = (fields) => applySettings(browser, worker, patience, { ...QUIET, ...fields });
const sweep = () => run('await globalThis.trickleTabs.sweep()');
const tabs = () => browser.evaluate(worker, tabQuery.replace('icon: t.favIconUrl ?? ""', 'icon: t.favIconUrl ?? "", audible: t.audible'));
const byPath = async (path) => (await tabs()).find((t) => t.url.endsWith(path));

// Opens a player page as the person does, then starts its player in the page or in its frame.
async function openPlaying(path, { volume = NEAR_SILENT, muted = false, play = true, frame = false } = {}) {
  await run(`await chrome.tabs.create({ url: '${site.origin}${path}', active: true })`);
  await patience.until(async () => (await byPath(path))?.status === 'complete', `${path} to finish loading`);
  if (!play) return;
  const page = await browser.attach((t) => t.type === 'page' && t.url.endsWith(path), { timeoutMs: patience.budgets().limit });
  // A frame of the same site runs in the page's process, so it is reached through the page.
  const doc = frame ? 'document.querySelector("iframe").contentDocument' : 'document';
  await browser.evaluate(page, `(async () => { const m = ${doc}.getElementById('a'); m.volume = ${volume}; m.muted = ${muted}; await m.play(); return true; })()`, { userGesture: true });
}

before(async () => {
  if (skip) return;
  site = await startServer({ pages: 1 });
  browser = await patience.measure(() => launch({
    extensionDir, startUrl: `${site.origin}/page/1`, port: 9375, extraArgs: ['--autoplay-policy=no-user-gesture-required'],
  }));
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  // The worker's target is listed before its script has run and its extension API exists.
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.storage && globalThis.trickleTabs)"), 'the extension worker to start');
  await setSettings({});
  await openPlaying('/player?quiet');
  await openPlaying('/embed', { frame: true });
  await openPlaying('/player?muted', { volume: 1, muted: true });
  await openPlaying('/player?paused', { play: false });
  // The person goes back to another tab; the players keep playing in the background.
  await run(`const [tab] = await chrome.tabs.query({ url: '${site.origin}/page/1' }); await chrome.tabs.update(tab.id, { active: true })`);
  // The browser stops counting a tab as audible about two seconds after it hears nothing. The
  // paused and muted players sleep only at a test's sweep.
  await patience.until(async () => (await byPath('/player?quiet')).audible === false && (await byPath('/embed')).audible === false,
    'the quiet players to go inaudible');
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('the browser hears nothing from the quiet players', { skip }, async () => {
  assert.equal((await byPath('/player?quiet')).audible, false);
  assert.equal((await byPath('/embed')).audible, false);
});

test('a tab whose player plays quietly stays awake past the limit of awake tabs', { skip }, async () => {
  await setSettings({ maxAwakeTabs: 0 });
  await sweep();
  assert.equal((await byPath('/player?quiet')).discarded, false);
  assert.equal((await byPath('/embed')).discarded, false);
});

test('a tab whose player plays quietly stays awake past the idle time', { skip }, async () => {
  await setSettings({ idleMinutes: 0.01, pressureIdleMinutes: 0.01 });
  await sweep();
  assert.equal((await byPath('/player?quiet')).discarded, false);
  assert.equal((await byPath('/embed')).discarded, false);
});

test('a tab whose player is paused or muted goes to sleep', { skip }, async () => {
  assert.equal((await byPath('/player?muted')).discarded, true);
  assert.equal((await byPath('/player?paused')).discarded, true);
});
