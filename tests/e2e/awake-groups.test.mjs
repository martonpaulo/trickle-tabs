// The tabs of a tab group the person chose load at once and never sleep (#42), also when the group
// is renamed, as the Claude extension does, and after Brave restarts.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserPath, launch } from '../support/browser.mjs';
import { startServer } from '../support/server.mjs';
import { applySettings, popupReady } from '../support/actions.mjs';
import { createPatience } from '../support/patience.mjs';

const source = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../../src/', import.meta.url));
const skip = browserPath ? false : 'no Chromium browser found; set BROWSER_PATH';
const QUICK = { idleMinutes: 0.01, pressureIdleMinutes: 0.01, keepAwake: [], keepAwakeGroups: [] };
const RESTORE_LAST_SESSION = 1; // Chromium's "session.restore_on_startup" value for "Continue where you left off"
const PORT = 9394;
const GROUPS = "{ permissions: ['tabGroups'] }";

let site;
let folder;
let extensionDir;
let profile;
let browser;
let worker;
const patience = createPatience();
const run = (code) => browser.evaluate(worker, `(async () => { ${code} })()`);
const tab = (path) => run(`return (await chrome.tabs.query({})).filter((t) => (t.url || t.pendingUrl || '').endsWith('${path}'))
  .map((t) => ({ id: t.id, title: t.title, status: t.status, discarded: t.discarded, groupId: t.groupId, autoDiscardable: t.autoDiscardable }))[0]`);
const chosen = () => run("return (await chrome.storage.local.get('trickle-tabs.settings'))['trickle-tabs.settings'].keepAwakeGroups");
const loaded = async (path) => { const t = await tab(path); return t?.status === 'complete' && !t.discarded; };
// Two sweeps after the idle time: a tab that may sleep sleeps in the first one.
const sweepWhenIdle = async (path) => {
  await patience.until(() => run(`return (await chrome.tabs.query({})).some((t) => t.url.endsWith('${path}') && Date.now() - t.lastAccessed > 800)`), `${path} to be idle for 800 ms`);
  await run('await globalThis.trickleTabs.sweep(); await globalThis.trickleTabs.sweep();');
};

async function start() {
  browser = await patience.measure(() => launch({ extensionDir, startUrl: `${site.origin}/`, port: PORT, profile }));
  worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.storage && globalThis.trickleTabs)"), 'the extension worker to start');
}

async function openPage(path) {
  const id = await run('return chrome.runtime.id');
  const { result } = await browser.send('Target.createTarget', { url: `chrome-extension://${id}/${path}` });
  const session = (await browser.send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  await patience.until(() => browser.evaluate(session, path === 'popup.html' ? popupReady : "location.protocol === 'chrome-extension:' && document.readyState === 'complete'"), `${path} to be ready`);
  return session;
}

before(async () => {
  if (skip) return;
  site = await startServer({ pages: 5 });
  folder = mkdtempSync(join(tmpdir(), 'trickle-tabs-groups-'));
  extensionDir = join(folder, 'extension');
  profile = join(folder, 'profile');
  cpSync(source, extensionDir, { recursive: true });
  mkdirSync(join(profile, 'Default'), { recursive: true });
  writeFileSync(join(profile, 'Default', 'Preferences'), JSON.stringify({ session: { restore_on_startup: RESTORE_LAST_SESSION } }));
  await start();
  await applySettings(browser, worker, patience, QUICK);
});

// A test cannot press the button of Brave's own permission question. Brave keeps a permission that a
// profile once gave, so a run with the permission required stands for the person's yes.
async function allowGroups() {
  const manifestPath = join(extensionDir, 'manifest.json');
  const manifest = readFileSync(manifestPath, 'utf8');
  const { optional_permissions: optional, ...required } = JSON.parse(manifest);
  await browser.close({ keepProfile: true });
  writeFileSync(manifestPath, JSON.stringify({ ...required, permissions: [...required.permissions, ...optional] }));
  await start();
  await browser.close({ keepProfile: true });
  writeFileSync(manifestPath, manifest);
  await start();
}

after(async () => {
  await browser?.close();
  await site?.close();
  if (folder) rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

const addGroup = (options, name) => browser.evaluate(options, `(() => {
  document.getElementById('open-add-group').click();
  document.getElementById('add-group-input').value = '${name}';
  document.getElementById('add-group-form').requestSubmit();
  return true;
})()`, { userGesture: true });
const groupError = (options) => browser.evaluate(options, "document.getElementById('group-error').textContent");

test('without the permission nothing is saved, the dialog says why, and the popup names no group', { skip }, async () => {
  assert.equal(await run(`return chrome.permissions.contains(${GROUPS})`), false, 'a new profile was asked nothing');
  const options = await openPage('options.html#always-awake');
  await browser.evaluate(options, 'chrome.permissions.request = async () => false; true'); // the person selects Deny
  await addGroup(options, 'Claude');
  await patience.until(async () => /permission/.test(await groupError(options)), 'the dialog to say why the group was not added');
  assert.deepEqual(await chosen(), []);
  const popup = await openPage('popup.html');
  assert.equal(await browser.evaluate(popup, "document.getElementById('group-row').hidden"), true);
});

test('a group is added on the settings page under its plain name, once', { skip }, async () => {
  await allowGroups();
  assert.equal(await run(`return chrome.permissions.contains(${GROUPS})`), true);
  const options = await openPage('options.html#always-awake');
  await addGroup(options, '⌛Claude');
  await patience.until(async () => (await chosen()).length === 1, 'the settings page to save the group');
  assert.deepEqual(await chosen(), ['Claude']);
  await patience.until(() => browser.evaluate(options, "!document.getElementById('add-group-dialog').open"), 'the dialog to close');
  await addGroup(options, 'Claude (MCP)');
  await patience.until(async () => (await groupError(options)) !== '', 'the dialog to say the group is covered already');
  assert.deepEqual(await chosen(), ['Claude']);
});

test('a group made as "Claude" and renamed after its session stays awake; other tabs sleep', { skip }, async () => {
  // The calls of the Claude extension 1.0.125: an empty tab, its group, the title, then the session's name.
  await run(`const made = await chrome.tabs.create({ url: 'chrome://newtab', active: false });
    const group = await chrome.tabs.group({ tabIds: made.id });
    await chrome.tabGroups.update(group, { title: 'Claude', color: 'orange' });
    await chrome.tabGroups.update(group, { title: '⌛Plan a trip', color: 'cyan' });
    await chrome.tabs.update(made.id, { url: '${site.origin}/page/1' });
    await chrome.tabs.create({ url: '${site.origin}/page/2', active: false });`);
  await patience.until(() => loaded('/page/1'), 'the tab in the group to load');
  await patience.until(async () => (await tab('/page/1')).autoDiscardable === false, 'the browser to be told to keep the tab');
  await patience.until(async () => (await tab('/page/2'))?.discarded && (await tab('/page/2')).title.endsWith('Page 2'), 'the tab outside the group to wait');
  await sweepWhenIdle('/page/1');
  assert.equal((await tab('/page/1')).discarded, false);
});

test('a waiting tab that enters the group loads, and one that leaves it sleeps again', { skip }, async () => {
  await run(`await chrome.tabs.group({ tabIds: ${(await tab('/page/2')).id}, groupId: ${(await tab('/page/1')).groupId} });`);
  await patience.until(() => loaded('/page/2'), 'the tab that entered the group to load');
  await sweepWhenIdle('/page/2');
  assert.equal((await tab('/page/2')).discarded, false);
  await run(`await chrome.tabs.ungroup(${(await tab('/page/2')).id});`);
  await patience.until(async () => (await tab('/page/2')).autoDiscardable, 'the tab that left to lose its mark');
  await sweepWhenIdle('/page/2');
  await patience.until(async () => (await tab('/page/2')).discarded, 'the tab that left the group to sleep');
});

test('a tab opened in the background and grouped at once loads in full', { skip }, async () => {
  const group = (await tab('/page/1')).groupId;
  await run(`const made = await chrome.tabs.create({ url: '${site.origin}/page/3', active: false }); await chrome.tabs.group({ tabIds: made.id, groupId: ${group} }).catch(() => {});`);
  // Holding the new tab can give it another ID before it is grouped, so group it again by its address.
  await patience.until(async () => {
    const t = await tab('/page/3');
    if (t && t.groupId !== group) await run(`await chrome.tabs.group({ tabIds: ${t.id}, groupId: ${group} }).catch(() => {});`);
    return t?.groupId === group && loaded('/page/3');
  }, 'the new tab of the group to load');
  await patience.settle();
  assert.equal(await loaded('/page/3'), true, 'no unfinished preview discards it afterwards');
});

test('the popup of a tab outside every group shows no group', { skip }, async () => {
  const popup = await openPage('popup.html');
  assert.equal(await browser.evaluate(popup, "document.getElementById('group-row').hidden"), true);
});

test('the popup keeps the group of the current tab awake, and stops', { skip }, async () => {
  const popup = await openPage('popup.html');
  await run("const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); const group = await chrome.tabs.group({ tabIds: t.id }); await chrome.tabGroups.update(group, { title: 'Recipes' });");
  await browser.send('Page.reload', {}, popup);
  const label = () => browser.evaluate(popup, "document.getElementById('group')?.textContent ?? ''");
  await patience.until(async () => (await browser.evaluate(popup, popupReady)) && /Recipes/.test(await label()), 'the popup to name the group');
  await browser.evaluate(popup, "document.getElementById('keep-group').click(); true");
  await patience.until(async () => (await chosen()).includes('Recipes'), 'the popup to save the group');
  assert.deepEqual(await chosen(), ['Claude', 'Recipes']);
  await patience.until(() => browser.evaluate(popup, "document.getElementById('keep-group').checked"), 'the switch to stay on');
  await browser.evaluate(popup, "document.getElementById('keep-group').click(); true");
  await patience.until(async () => !(await chosen()).includes('Recipes'), 'the popup to remove the group');
  assert.deepEqual(await chosen(), ['Claude']);
});

test('after a restart, the choice still holds and the restored tabs of the group load', { skip }, async () => {
  await run(`await chrome.tabGroups.update(${(await tab('/page/1')).groupId}, { title: '✅Claude' });`);
  await patience.settle();
  await browser.close({ keepProfile: true });
  await start();
  await patience.until(() => tab('/page/1'), 'Brave to restore the tab');
  assert.deepEqual(await chosen(), ['Claude']);
  await patience.until(() => loaded('/page/1'), 'the restored tab of the group to load');
  await sweepWhenIdle('/page/1');
  assert.equal((await tab('/page/1')).discarded, false);
});

test('a group taken off the list follows the normal rule', { skip }, async () => {
  await applySettings(browser, worker, patience, QUICK);
  await patience.until(async () => (await tab('/page/1')).autoDiscardable, 'the tab to lose its mark');
  await sweepWhenIdle('/page/1');
  await patience.until(async () => (await tab('/page/1')).discarded, 'the tab to sleep');
});
