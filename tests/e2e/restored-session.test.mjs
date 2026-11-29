// Brave restores the previous session at startup without loading background tabs. Those tabs use
// no memory, so the popup counts them as sleeping, not as open.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { createPatience } from '../support/patience.mjs';

const PAGES = 6;
const RESTORE_LAST_SESSION = 1; // Chromium's "session.restore_on_startup" value for "Continue where you left off"
const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let worker;
let profile;
const patience = createPatience();

// The browser writes the session it restores from a few seconds after its tabs change.
const sessionSaved = () => {
  const dir = join(profile, 'Default', 'Sessions');
  return existsSync(dir) && readdirSync(dir).some((name) => statSync(join(dir, name)).size > 0);
};

before(async () => {
  if (skip) return;
  site = await startServer({ pages: PAGES });
  profile = mkdtempSync(join(tmpdir(), 'trickle-tabs-restore-'));
  mkdirSync(join(profile, 'Default'), { recursive: true });
  writeFileSync(join(profile, 'Default', 'Preferences'), JSON.stringify({ session: { restore_on_startup: RESTORE_LAST_SESSION } }));
  // First run, without the extension: a person opens tabs, reads them, and quits Brave.
  const first = await patience.measure(() => launch({ extensionDir: null, startUrl: `${site.origin}/`, port: 9370, profile }));
  const pageTargets = async () => (await first.send('Target.getTargets')).result.targetInfos.filter((t) => t.type === 'page');
  await patience.until(async () => (await pageTargets()).some((t) => t.url.startsWith(site.origin)), 'the first run to open its start page');
  for (let n = 1; n <= PAGES; n++) await first.send('Target.createTarget', { url: `${site.origin}/page/${n}`, background: true });
  await patience.until(async () => (await pageTargets()).filter((t) => /\/page\/\d+$/.test(t.url)).length === PAGES, 'the first run to hold every page');
  await patience.until(sessionSaved, 'the first run to save its session');
  await patience.settle();
  await first.close({ keepProfile: true });
  // Second run: Brave restores the session.
  browser = await patience.measure(() => launch({ extensionDir, startUrl: null, port: 9371, profile }));
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  // The worker's target is listed before its script has run and its extension API exists.
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.tabs)"), 'the extension worker to start');
  await patience.until(() => browser.evaluate(worker, `chrome.tabs.query({}).then((ts) => ts.filter((t) => /\\/page\\/\\d+$/.test(t.url || t.pendingUrl)).length >= ${PAGES})`), 'the restored session to list every page');
});

after(async () => {
  await browser?.close();
  await site?.close();
  if (profile) rmSync(profile, { recursive: true, force: true });
});

test('restored tabs that Brave did not load count as sleeping in the popup', { skip }, async () => {
  const unloaded = await browser.evaluate(worker, "chrome.tabs.query({ status: 'unloaded' }).then((ts) => ts.length)");
  assert.ok(unloaded > 0, 'Brave restored some tabs without loading them');
  const id = await browser.evaluate(worker, 'chrome.runtime.id');
  const { result } = await browser.send('Target.createTarget', { url: `chrome-extension://${id}/popup.html` });
  const popup = (await browser.send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  const count = () => browser.evaluate(popup, "Number(document.getElementById('sleeping-count')?.textContent)");
  await patience.until(async () => (await count()) >= unloaded, 'the popup to count the restored tabs as sleeping');
  const sleeping = await count();
  assert.ok(sleeping >= unloaded, `${sleeping} sleeping, ${unloaded} restored without loading`);
});
