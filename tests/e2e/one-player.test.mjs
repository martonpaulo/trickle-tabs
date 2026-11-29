// When the person starts a player with sound, the other players of the same site pause, in every
// tab. A player that starts on its own while another one of the site plays pauses itself instead.
// A tab the person chose to keep playing is left alone, and the setting turns all of this off.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { browserPath, launch } from '../support/browser.mjs';
import { applySettings } from '../support/actions.mjs';
import { createPatience } from '../support/patience.mjs';
import { startServer } from '../support/server.mjs';

const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';
// No tab sleeps during this test, so only the players change.
const AWAKE = { idleMinutes: null, pressureIdleMinutes: null, maxAwakeTabs: null, keepAwake: [] };

let site;
let other; // a second site: 127.0.0.1 and localhost are two different sites
let browser;
let worker;
const players = {};
// Every wait below polls the state it needs, with a limit taken from how long the first pages took
// to open on this machine, so a busy Mac gets a longer limit and a red run means a real fault (#20).
const patience = createPatience();
const run = (code) => browser.evaluate(worker, `(async () => { ${code}; return true; })()`);
const setSettings = (fields) => applySettings(browser, worker, patience, { ...AWAKE, ...fields });

// Opens a player page, and returns once its tab finished loading and its page can answer.
const openPlayer = (name, origin) => patience.measure(async () => {
  const tabId = await browser.evaluate(worker, `chrome.tabs.create({ url: '${origin}/player?${name}', active: true }).then((t) => t.id)`);
  await patience.until(() => browser.evaluate(worker, `chrome.tabs.get(${tabId}).then((t) => t.status === 'complete')`), `the ${name} player's tab to finish loading`);
  players[name] = await browser.attach((t) => t.type === 'page' && t.url.endsWith(`/player?${name}`), { timeoutMs: patience.budgets().limit });
  await patience.until(() => browser.evaluate(players[name], "document.readyState === 'complete'"), `the ${name} player's page to be ready`);
  // Each player's events, with the time, so a failed assertion says what paused a player.
  await browser.evaluate(players[name], `(() => {
    globalThis.playerEvents = [];
    for (const type of ['playing', 'pause', 'waiting']) addEventListener(type, (e) => playerEvents.push(\`\${Date.now()} \${e.target.id} \${type}\`), true);
    return true;
  })()`);
});
const eventsOf = async () => JSON.stringify(Object.fromEntries(await Promise.all(Object.keys(players).map(async (n) => [n, await browser.evaluate(players[n], 'globalThis.playerEvents')]))));

const lastStart = () => browser.evaluate(worker, 'globalThis.trickleTabs.lastStart()');
// A play the person starts, as a click on the play button does; byUser false is a video that starts on its own.
// A start the extension records (reported) returns once the extension has, so the next start
// cannot reach it first; a muted player, a kept tab or the setting off records none.
const play = async (name, id = 'a', { muted = false, byUser = true, reported = byUser && !muted } = {}) => {
  // The page counts a click in the last 5 seconds as the person's, so a start on its own waits that out.
  if (!byUser) await patience.until(() => browser.evaluate(players[name], '!navigator.userActivation.isActive'), `the ${name} page's last click to expire`);
  const before = reported ? await lastStart() : null;
  await browser.evaluate(players[name], `(async () => { const m = document.getElementById('${id}'); m.muted = ${muted}; await m.play(); return true; })()`, { userGesture: byUser });
  if (!reported) return;
  const tabId = await tabIdOf(name);
  await patience.until(async () => {
    const now = await lastStart();
    return now?.tabId === tabId && now.at !== before?.at;
  }, `Trickle Tabs to record the start in the ${name} tab`);
};
const isPlaying = (name, id = 'a') => browser.evaluate(players[name], `!document.getElementById('${id}').paused`);
// Waits until a player is, or is not, playing. A change another tab causes takes a message round trip.
const expectPlaying = (name, id, playing, message) => patience.until(async () => (await isPlaying(name, id)) === playing, message);
const pause = (name) => browser.evaluate(players[name], "document.querySelectorAll('audio').forEach((m) => m.pause()); true");
const tabIdOf = (name) => browser.evaluate(worker, `chrome.tabs.query({}).then((ts) => ts.find((t) => t.url.endsWith('/player?${name}')).id)`);

before(async () => {
  if (skip) return;
  site = await startServer({ pages: 1 });
  other = site.origin.replace('127.0.0.1', 'localhost');
  browser = await launch({
    extensionDir, startUrl: `${site.origin}/`, port: 9374, extraArgs: ['--autoplay-policy=no-user-gesture-required'],
  });
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: 60000 });
  // The worker's target is listed before its script has run and its extension API exists.
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.storage && globalThis.trickleTabs)"), 'the extension worker to start');
  await setSettings({});
  await openPlayer('first', site.origin);
  await openPlayer('second', site.origin);
  await openPlayer('elsewhere', other);
});

after(async () => {
  await browser?.close();
  await site?.close();
});

test('a player that starts pauses the player of the same site in another tab, and back again', { skip }, async () => {
  await play('first');
  await play('second');
  assert.equal(await isPlaying('second'), true);
  await expectPlaying('first', 'a', false, 'the earlier player pauses');
  await play('first');
  assert.equal(await isPlaying('first'), true, `the first plays again; events: ${await eventsOf()}, last start: ${JSON.stringify(await lastStart())}`);
  await expectPlaying('second', 'a', false, 'starting the first again pauses the second');
});

test('a player that moves to the next video, as YouTube does, still pauses the other tab', { skip }, async () => {
  // YouTube keeps one player element and changes its source for the next video or after an ad.
  // Changing the source stops the player without a "pause" event.
  await browser.evaluate(players.first, "(async () => { const m = document.getElementById('a'); m.src = '/tone.wav?next'; return true; })()");
  await patience.until(() => browser.evaluate(players.first, "document.getElementById('a').readyState >= 2"), 'the next video to load');
  await play('second');
  assert.equal(await isPlaying('second'), true);
  await expectPlaying('first', 'a', false, 'the first tab to be paused when the second starts');
  await play('first');
  assert.equal(await isPlaying('first'), true);
  await expectPlaying('second', 'a', false, 'the next video pauses the other tab');
});

test('a tab loading in the background for its title and icon pauses nothing', { skip }, async () => {
  // A link opened in the background loads only until its title and icon arrive; a player that
  // starts there on its own, as YouTube's does, must not pause the video the person is watching.
  assert.equal(await isPlaying('first'), true);
  await run(`await chrome.tabs.create({ url: '${site.origin}/player?autoplay', active: false })`);
  // The preview is over when Trickle Tabs has put the tab back to sleep with the page's own title,
  // which it marks with ⏾. The tab is found by its address: a discarded tab gets a new ID.
  await patience.until(() => browser.evaluate(worker, `chrome.tabs.query({}).then((ts) => ts.some((t) => t.url.endsWith('/player?autoplay') && t.discarded && t.title.endsWith('Autoplay')))`), 'the background tab to load, set its title and sleep again');
  await patience.settle();
  assert.equal(await isPlaying('first'), true, 'the video being watched keeps playing');
});

test('a video that starts on its own while another plays pauses itself, not the other', { skip }, async () => {
  assert.equal(await isPlaying('first'), true);
  await play('second', 'a', { byUser: false });
  await expectPlaying('second', 'a', false, 'the video that started on its own pauses');
  assert.equal(await isPlaying('first'), true, 'the video being watched keeps playing');
});

test('a video that starts on its own while nothing plays keeps playing', { skip }, async () => {
  await pause('first');
  await patience.until(async () => (await browser.evaluate(worker, "chrome.tabs.query({ audible: true }).then((ts) => ts.length === 0)")), 'the sound icon to go off');
  // The extension counts a player the person started in the last 3 seconds as playing, and a longer
  // wait never hurts, so this is the extension's own window, not a guess about this machine.
  await sleep(3100);  // timing-independent: the extension's own 3 s sound-icon window
  await play('second', 'a', { byUser: false });
  assert.equal(await isPlaying('second'), true);
  await patience.settle();
  assert.equal(await isPlaying('second'), true, 'the video that started on its own keeps playing');
  await pause('second');
  await play('first');
});

test('a player of another site does not pause, and does not pause others', { skip }, async () => {
  await play('elsewhere');
  assert.equal(await isPlaying('elsewhere'), true);
  await patience.settle();
  assert.equal(await isPlaying('first'), true);
  assert.equal(await isPlaying('elsewhere'), true);
});

test('a second player in the same page pauses the first one', { skip }, async () => {
  await play('first', 'b');
  assert.equal(await isPlaying('first', 'b'), true);
  await expectPlaying('first', 'a', false, 'the second player in the page pauses the first');
});

test('a muted player, such as a preview, pauses nothing', { skip }, async () => {
  await play('second', 'a', { muted: true });
  assert.equal(await isPlaying('second', 'a'), true);
  await patience.settle();
  assert.equal(await isPlaying('first', 'b'), true);
  assert.equal(await isPlaying('second', 'a'), true);
});

test('a tab kept playing is not paused, and does not pause others', { skip }, async () => {
  const first = await tabIdOf('first');
  await run(`await globalThis.trickleTabs.keepPlaying(${first}, true)`);
  await play('second', 'b');
  assert.equal(await isPlaying('second', 'b'), true);
  await patience.settle();
  assert.equal(await isPlaying('first', 'b'), true, 'the kept tab keeps playing');
  assert.equal(await isPlaying('second', 'b'), true);
  await play('first', 'a', { reported: false });
  await patience.settle();
  assert.equal(await isPlaying('second', 'b'), true, 'the kept tab pauses nothing');
  await run(`await globalThis.trickleTabs.keepPlaying(${first}, false)`);
});

test('with the setting off, players of the same site play together', { skip }, async () => {
  await setSettings({ onePlayerPerSite: false });
  await pause('first');
  await play('first', 'a', { reported: false });
  assert.equal(await isPlaying('first'), true);
  await patience.settle();
  assert.equal(await isPlaying('second', 'b'), true);
  assert.equal(await isPlaying('first'), true);
});
