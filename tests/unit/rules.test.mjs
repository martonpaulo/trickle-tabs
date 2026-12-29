import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_SETTINGS, groupMatches, groupName, hostMatches, isCallSite, keepsAwake, keepsGroupAwake, memoryIsLow, normalizeSite, previewStep, reasonToStayAwake, sameSite, tabsToSleep, withDefaults,
} from '../../src/rules.js';

const settings = { ...DEFAULT_SETTINGS, idleMinutes: 30, pressureIdleMinutes: 5, maxAwakeTabs: null };
const MIN = 60_000;
const now = 100 * MIN;
const tab = (fields) => ({
  id: 1, active: false, discarded: false, audible: false, pinned: false, status: 'complete',
  url: 'https://example.com/', autoDiscardable: true, lastAccessed: now - 60 * MIN, ...fields,
});

test('a site matches itself and its subdomains, never a look-alike', () => {
  assert.equal(hostMatches('app.slack.com', 'slack.com'), true);
  assert.equal(hostMatches('slack.com', 'slack.com'), true);
  assert.equal(hostMatches('www.slack.com', 'slack.com'), true);
  assert.equal(hostMatches('notslack.com', 'slack.com'), false);
  assert.equal(hostMatches('slack.com.evil.io', 'slack.com'), false);
  assert.equal(hostMatches('slack.com', ''), false);
});

test('two pages are of the same site when one host is the other or a subdomain of it', () => {
  assert.equal(sameSite('https://www.youtube.com/watch?v=a', 'https://youtube.com/watch?v=b'), true);
  assert.equal(sameSite('https://m.youtube.com/', 'https://www.youtube.com/'), true);
  assert.equal(sameSite('https://youtube.com/', 'https://notyoutube.com/'), false);
  assert.equal(sameSite('https://youtube.com/', 'https://vimeo.com/'), false);
  assert.equal(sameSite('http://127.0.0.1:8000/', 'http://localhost:8000/'), false);
  assert.equal(sameSite('brave://settings/', 'brave://settings/'), false);
});

test('chat sites stay awake by default', () => {
  assert.equal(keepsAwake('https://web.whatsapp.com/', settings), true);
  assert.equal(keepsAwake('https://app.slack.com/client/T1', settings), true);
  assert.equal(keepsAwake('https://www.youtube.com/watch?v=x', settings), false);
});

test('a group name fits its status marks and longer names, never another word (#42)', () => {
  for (const title of ['Claude', '⌛Claude', '🔔 Claude', '✅Claude', 'claude', 'Claude (MCP)', 'Claude 2']) {
    assert.equal(groupMatches(title, 'Claude'), true, title);
  }
  for (const title of ['Claudette', 'Claude2', 'My Claude', '', undefined]) assert.equal(groupMatches(title, 'Claude'), false, String(title));
  assert.equal(groupMatches('Work', ''), false);
  assert.equal(groupMatches('🔥', '🔥'), true, 'a name made only of marks still has a name');
  assert.equal(groupName(' ⌛Claude '), 'Claude');
});

test('a group stays awake by its title now or by its first title (#42)', () => {
  const chosen = { ...settings, keepAwakeGroups: ['Claude'] };
  assert.equal(keepsGroupAwake(['⌛Plan a trip', 'Claude'], chosen), true);
  assert.equal(keepsGroupAwake(['⌛Plan a trip'], chosen), false);
  assert.equal(keepsGroupAwake(['Claude'], settings), false, 'no group is chosen by default');
  assert.deepEqual(withDefaults({ idleMinutes: 5 }).keepAwakeGroups, [], 'settings saved before the choice existed name no group');
});

test('what a person types becomes a plain site name', () => {
  assert.equal(normalizeSite('  https://www.Example.com/path?q=1 '), 'example.com');
  assert.equal(normalizeSite('chat.example.org/support'), 'chat.example.org');
  assert.equal(normalizeSite('localhost:8080'), 'localhost');
  assert.equal(normalizeSite(''), '');
});

test('memory is low below the configured share of the total', () => {
  assert.equal(memoryIsLow({ capacity: 8e9, availableCapacity: 0.5e9 }, settings), true);
  assert.equal(memoryIsLow({ capacity: 8e9, availableCapacity: 3e9 }, settings), false);
  assert.equal(memoryIsLow(undefined, settings), false);
});

test('a Mac in normal use, with its file cache intact, is not low on memory', () => {
  // 19% is what Brave reported on an 8 GB Mac while macOS showed no memory pressure.
  assert.equal(memoryIsLow({ capacity: 8e9, availableCapacity: 0.19 * 8e9 }, settings), false);
});

test('a low-memory line saved by an older version is replaced by the current one', () => {
  assert.equal(withDefaults({ pressureRatio: 0.2, idleMinutes: 5 }).pressureRatio, DEFAULT_SETTINGS.pressureRatio);
  assert.equal(withDefaults({ pressureRatio: 0.2, idleMinutes: 5 }).idleMinutes, 5);
});

test('tabs that must stay awake give their reason', () => {
  assert.equal(reasonToStayAwake(tab({ active: true }), settings), 'active');
  assert.equal(reasonToStayAwake(tab({ audible: true }), settings), 'playing sound');
  assert.equal(reasonToStayAwake(tab({ pinned: true }), settings), 'pinned');
  assert.equal(reasonToStayAwake(tab({ unsavedText: true }), settings), 'unsaved text');
  assert.equal(reasonToStayAwake(tab({ notifies: true }), settings), 'sends notifications');
  assert.equal(reasonToStayAwake(tab({ status: 'loading' }), settings), 'loading');
  assert.equal(reasonToStayAwake(tab({ url: 'brave://settings' }), settings), 'not a web page');
  assert.equal(reasonToStayAwake(tab({ url: 'https://discord.com/app' }), settings), 'site kept awake');
  assert.equal(reasonToStayAwake(tab({ groupKept: true }), settings), 'group kept awake');
  // A call site stays awake even off the keep-awake list (#18).
  assert.equal(reasonToStayAwake(tab({ url: 'https://meet.google.com/abc-defg-hij' }), { ...settings, keepAwake: [] }), 'call');
  assert.equal(reasonToStayAwake(tab({ url: 'https://us02web.zoom.us/j/1' }), { ...settings, keepAwake: [] }), 'call');
  assert.equal(reasonToStayAwake(tab({ autoDiscardable: false }), settings), 'marked to stay awake');
  assert.equal(reasonToStayAwake(tab({ splitViewId: 4 }), settings), 'in split view');
  assert.equal(reasonToStayAwake(tab({ discarded: true }), settings), 'already asleep');
  assert.equal(reasonToStayAwake(tab({ status: 'unloaded' }), settings), 'already asleep');
  assert.equal(reasonToStayAwake(tab({}), settings), null);
});

test('idle tabs sleep, least recently used first; recent tabs stay awake', () => {
  const tabs = [
    tab({ id: 1, lastAccessed: now - 40 * MIN }),
    tab({ id: 2, lastAccessed: now - 90 * MIN }),
    tab({ id: 3, lastAccessed: now - 10 * MIN }),
  ];
  assert.deepEqual(tabsToSleep(tabs, { now, settings, memoryLow: false }).map((t) => t.id), [2, 1]);
});

test('with low memory, tabs sleep sooner', () => {
  const tabs = [tab({ id: 3, lastAccessed: now - 10 * MIN }), tab({ id: 4, lastAccessed: now - 2 * MIN })];
  assert.deepEqual(tabsToSleep(tabs, { now, settings, memoryLow: true }).map((t) => t.id), [3]);
});

test('tabs the queue is handling are left to it', () => {
  const tabs = [tab({ id: 5 })];
  assert.deepEqual(tabsToSleep(tabs, { now, settings, memoryLow: false, busy: new Set([5]) }), []);
});

test('stored settings keep defaults for missing fields', () => {
  assert.equal(withDefaults({ idleMinutes: 20 }).pressureIdleMinutes, 3);
  assert.equal(withDefaults(undefined).idleMinutes, 10);
});

test('an idle time of "never" puts no tab to sleep', () => {
  const never = { ...settings, idleMinutes: null };
  assert.deepEqual(tabsToSleep([tab({ id: 6, lastAccessed: 0 })], { now, settings: never, memoryLow: false }), []);
});

test('beyond the limit of awake tabs, the least recently used tabs sleep at once', () => {
  const limited = { ...settings, maxAwakeTabs: 2 };
  const tabs = [1, 2, 3, 4].map((id) => tab({ id, lastAccessed: now - id * 1000 }));
  assert.deepEqual(tabsToSleep(tabs, { now, settings: limited, memoryLow: false }).map((t) => t.id), [4, 3]);
});

test('tabs that must stay awake do not count toward the limit', () => {
  const limited = { ...settings, maxAwakeTabs: 1 };
  const tabs = [tab({ id: 1, pinned: true }), tab({ id: 2, lastAccessed: now - 1000 }), tab({ id: 3, lastAccessed: now - 2000 })];
  assert.deepEqual(tabsToSleep(tabs, { now, settings: limited, memoryLow: false }).map((t) => t.id), [3]);
});

test('a call site is exempt from one-player pausing, whatever the stay-awake list holds', () => {
  assert.equal(isCallSite('https://meet.google.com/abc-defg-hij'), true);
  assert.equal(isCallSite('https://zoom.us/j/1'), true);
  assert.equal(isCallSite('https://www.youtube.com/watch?v=x'), false);
  assert.equal(isCallSite('https://mail.google.com/'), false);
  assert.equal(isCallSite('https://notmeet.google.com.evil.io/'), false);
});

const previewing = { title: false, icon: false, scripts: false };
const loaded = { url: 'https://example.com/page', title: 'Page', favIconUrl: 'https://example.com/icon.svg' };

test('a preview whose title event was missed finishes when the page completes, not loads again (#29)', () => {
  assert.deepEqual(previewStep(previewing, { status: 'complete' }, loaded), { title: true, icon: true, next: 'finish' });
  assert.equal(previewStep(previewing, { status: 'complete' }, { ...loaded, favIconUrl: undefined }).next, 'wait');
});

test('a preview runs once more with scripts only when the complete page has no title of its own', () => {
  const untitled = { url: 'https://example.com/page', title: 'example.com/page' };
  assert.equal(previewStep(previewing, { status: 'complete' }, untitled).next, 'scripts');
  assert.equal(previewStep({ ...previewing, scripts: true }, { status: 'complete' }, untitled).next, 'wait');
});

test('while the page loads, a preview counts only title and icon events, not a stale title', () => {
  assert.deepEqual(previewStep(previewing, { status: 'loading' }, loaded), { title: false, icon: false, next: 'wait' });
  assert.deepEqual(previewStep(previewing, { title: 'Page' }, loaded), { title: true, icon: false, next: 'wait' });
  assert.equal(previewStep({ ...previewing, title: true }, { favIconUrl: loaded.favIconUrl }, loaded).next, 'finish');
});
