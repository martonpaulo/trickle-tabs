// Brave restores the previous session at startup without loading background tabs. Those tabs use
// no memory, so the popup counts them as sleeping, not as open.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';

const PAGES = 6;
const RESTORE_LAST_SESSION = 1; // Chromium's "session.restore_on_startup" value for "Continue where you left off"
const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';

let site;
let browser;
let worker;
let profile;

before(async () => {
  if (skip) return;
  site = await startServer({ pages: PAGES });
  profile = mkdtempSync(join(tmpdir(), 'trickle-tabs-restore-'));
  mkdirSync(join(profile, 'Default'), { recursive: true });
  writeFileSync(join(profile, 'Default', 'Preferences'), JSON.stringify({ session: { restore_on_startup: RESTORE_LAST_SESSION } }));
  // First run, without the extension: a person opens tabs, reads them, and quits Brave.
  const first = await launch({ extensionDir: null, startUrl: `${site.origin}/`, port: 9370, profile });
  await sleep(2000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  for (let n = 1; n <= PAGES; n++) await first.send('Target.createTarget', { url: `${site.origin}/page/${n}`, background: true });
  await sleep(6000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  await first.close({ keepProfile: true });
  // Second run: Brave restores the session.
  browser = await launch({ extensionDir, startUrl: null, port: 9371, profile });
  await sleep(4000);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'));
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
  await sleep(1500);  // timing-dependent (#20): a fixed wait, to become a wait on the condition
  const popup = (await browser.send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  const sleeping = Number(await browser.evaluate(popup, "document.getElementById('sleeping-count').textContent"));
  assert.ok(sleeping >= unloaded, `${sleeping} sleeping, ${unloaded} restored without loading`);
});
