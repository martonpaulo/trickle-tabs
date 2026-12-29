// Background tabs do not load all at the same time.
// A new background tab is discarded before it loads and waits in a queue. In its turn, it loads
// only until its title and icon arrive, at most MAX_PARALLEL tabs at a time, and is discarded again.
// The page loads for real when the user opens the tab.
// Discarding is native to the browser: if the extension is removed, the tabs keep working.
//
// Tabs nobody looked at for a while also go to sleep (discarded); the time depends on how much
// memory is free. Some tabs never sleep: sites in the keep-awake list, sites allowed to send
// notifications, tab groups the person chose, and pages with typed text not sent yet. Brave's
// Memory Saver is told the same.
// The toolbar icon shows how many tabs sleep.
// When the person starts a player with sound, the other players of the same site pause, in every
// tab; a player that starts on its own while another one of the site plays pauses itself.
//
// The browser stops this service worker when it is idle, so the queue is kept in
// browser.storage.session, and an alarm repairs any work a stopped worker left unfinished.

import './messages.js';
import * as browser from './browser/api.js';
import { copy } from './copy.js';
import { keptGroups, knownToNotify, loadFacts, notifies } from './facts.js';
import {
  ENABLED_KEY, SETTINGS_KEY, STATE_KEY, STATS_KEY, dayOf, isAsleep, isWebUrl, isCallSite, keepsAwake, memoryIsLow, previewStep, sameSite,
  tabsToSleep, withDefaults,
} from './rules.js';
import { VERSION_KEY, upgradeStoredData } from './stored-data.js';

const { MESSAGES } = globalThis;
const BADGE_COLOR = '#5e5e62'; // Leo --leo-color-primitive-neutral-40: a quiet gray on light and dark toolbars
const SWEEP_ALARM = 'trickle-tabs.sweep';
const MAX_PARALLEL = 2;
const PREVIEW_TIMEOUT_MS = 6000;
const ICON_GRACE_MS = 2000; // the browser fetches the favicon only after the page finishes loading

// queue: [{ tabId, url }], discarded tabs waiting for their preview, oldest first.
// previewing: { [tabId]: { url, startedAt, title, icon } }, tabs loading until title and icon arrive.
// fresh: [tabId], background tabs whose URL was not known yet when they were created.
// marked: [tabId], tabs this extension marked as not discardable because their site stays awake.
// unsaved: { [tabId]: [frameId] }, frames that hold typed text not sent yet.
// keepPlaying: [tabId], tabs whose players other players of the same site never pause, until closed.
// firstTitles: { [groupId]: title }, the first title of each tab group seen to begin with none ('').
let state = { queue: [], previewing: {}, fresh: [], marked: [], unsaved: {}, keepPlaying: [], firstTitles: {} };
let enabled = true;
let settings = withDefaults();
let awakeGroups = new Set(); // IDs of the open tab groups the person keeps awake
const timers = new Map();

const ready = (async () => {
  const stored = await browser.storage.session.get(STATE_KEY);
  if (stored[STATE_KEY]) state = { ...state, ...stored[STATE_KEY] };
  ruleTabs = 'unknown'; // session rules outlive the worker; set them again from the saved state
  await syncPreviewRules();
  const upgrade = upgradeStoredData(await browser.storage.local.get(VERSION_KEY));
  if (Object.keys(upgrade).length) await browser.storage.local.set(upgrade);
  const local = await browser.storage.local.get([ENABLED_KEY, SETTINGS_KEY]);
  enabled = local[ENABLED_KEY] ?? true;
  settings = withDefaults(local[SETTINGS_KEY]);
  await browser.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
  await browser.alarms.create(SWEEP_ALARM, { periodInMinutes: 1 });
  await sweep();
})();

// Saves the state, and keeps the light-preview rules on exactly the tabs in preview.
async function save() {
  await browser.storage.session.set({ [STATE_KEY]: state });
  await syncPreviewRules();
}

// While a tab loads for its title and icon, it does not need sound, video, fonts, frames,
// plugins, live connections or scripts. Blocking them makes the preview cost a fraction of a full
// load. Images stay allowed: the favicon is an image request of the page.
// A preview first runs with no script at all. Only when the page then has no title, because the
// site sets its title with a script, it runs once more with the site's own scripts.
const PREVIEW_RULES = [
  { id: 1, appliesTo: 'every preview', condition: { resourceTypes: ['media', 'font', 'sub_frame', 'object', 'websocket', 'ping'] } },
  { id: 2, appliesTo: 'every preview', condition: { resourceTypes: ['script'], domainType: 'thirdParty' } },
  { id: 3, appliesTo: 'previews without scripts', condition: { resourceTypes: ['script'] } },
];
let ruleTabs = '';

async function syncPreviewRules() {
  const previews = Object.entries(state.previewing).map(([id, preview]) => ({ id: Number(id), scripts: preview.scripts }));
  const tabsFor = {
    'every preview': previews.map((p) => p.id).sort(),
    'previews without scripts': previews.filter((p) => !p.scripts).map((p) => p.id).sort(),
  };
  const key = JSON.stringify(tabsFor);
  if (key === ruleTabs) return;
  ruleTabs = key;
  await browser.declarativeNetRequest.updateSessionRules({
    removeRuleIds: PREVIEW_RULES.map((r) => r.id),
    addRules: PREVIEW_RULES
      .filter((r) => tabsFor[r.appliesTo].length)
      .map((r) => ({ id: r.id, priority: 1, action: { type: 'block' }, condition: { ...r.condition, tabIds: tabsFor[r.appliesTo] } })),
  }).catch((error) => console.warn(`Trickle Tabs: could not update the preview rules: ${error.message}`));
}

// Tab events come in bursts. A coalesced task runs one at a time; a request that arrives while it
// runs makes it run once more afterwards, so the result is never stale and never computed twice.
function coalesced(task) {
  let running = null;
  let again = false;
  const trigger = () => {
    if (running) {
      again = true;
      return;
    }
    running = task().catch((error) => console.warn(`Trickle Tabs: ${error.message}`)).finally(() => {
      running = null;
      if (again) {
        again = false;
        trigger();
      }
    });
  };
  return trigger;
}

// The toolbar icon shows how many tabs sleep, or "off".
const refreshBadge = coalesced(async () => {
  const sleeping = (await browser.tabs.query({})).filter(isAsleep).length;
  const text = !enabled ? 'off' : sleeping > 0 ? String(sleeping) : '';
  await browser.action.setBadgeText({ text });
  await browser.action.setTitle({ title: enabled ? `Trickle Tabs: ${sleeping} sleeping` : 'Trickle Tabs: off' });
});

// Checks the idle time and the limit of awake tabs when the person changes tabs or a page loads,
// so the tab beyond the limit sleeps at once instead of at the next minute check.
const checkSleep = coalesced(async () => {
  await sleepIdleTabs();
  refreshBadge();
});

// Counts the tabs put to sleep today, for the popup.
async function countSlept(count) {
  if (count === 0) return;
  const today = dayOf(new Date());
  const { [STATS_KEY]: stats } = await browser.storage.local.get(STATS_KEY);
  const sleptToday = stats?.day === today ? stats.slept : 0;
  await browser.storage.local.set({ [STATS_KEY]: { day: today, slept: sleptToday + count } });
}

// A site stays awake when it is in the keep-awake list or may send notifications.
const staysAwake = async (url) => keepsAwake(url, settings) || notifies(url);

// Brave marks only the tabs its Memory Saver discards, so the page marks its own title before it
// sleeps; a sleeping tab keeps its last title. null gives the page its own title back. A page with
// no content script, such as a tab that never loaded, gets no mark.
const MARK_TIMEOUT_MS = 500;
async function markTitle(tabId, mark) {
  const sent = browser.tabs.sendMessage(tabId, { type: MESSAGES.sleepMark, mark }, { frameId: 0 }).catch(() => {});
  await Promise.race([sent, new Promise((resolve) => { setTimeout(resolve, MARK_TIMEOUT_MS); })]);
}

// Whether a player in the tab, in the page or in a frame, plays with its sound on. The browser's
// "audible" flag turns false a moment after it hears nothing, as in a quiet passage or at a low
// volume, while the player still plays. A page that does not answer in time counts as silent.
async function playsSound(tabId) {
  const asked = browser.tabs.sendMessage(tabId, { type: MESSAGES.playsSound }).catch(() => undefined);
  const answer = await Promise.race([asked, new Promise((resolve) => { setTimeout(resolve, MARK_TIMEOUT_MS); })]);
  return answer?.playing === true;
}

// Returns the tab's new ID, or null: the browser gives a tab a new ID when it discards it.
// A new tab that has not loaded yet is held at once, unmarked: waiting would let its first request out.
async function discard(tabId, { mark = true } = {}) {
  if (mark) await markTitle(tabId, copy.sleepMark);
  try {
    const tab = await browser.tabs.discard(tabId);
    return tab?.id ?? null;
  } catch (error) {
    console.warn(`Trickle Tabs: could not discard tab ${tabId}: ${error.message}`);
    if (mark) await markTitle(tabId, null);
    return null;
  }
}

function forget(tabId) {
  state.fresh = state.fresh.filter((id) => id !== tabId);
  state.queue = state.queue.filter((q) => q.tabId !== tabId);
  delete state.previewing[tabId];
  clearTimeout(timers.get(tabId));
  timers.delete(tabId);
}

function setTimer(tabId, ms) {
  clearTimeout(timers.get(tabId));
  timers.set(tabId, setTimeout(() => finishPreview(tabId), ms));
}

// Puts a background tab in the queue: discarded, it makes no request until its turn.
// A site allowed to notify is a chat: once the browser confirms it, the tab loads in full at once.
async function hold(tabId, url) {
  const newId = await discard(tabId, { mark: false });
  if (newId === null) return;
  if (await notifies(url)) {
    await browser.tabs.update(newId, { url }).catch(() => {});
    return;
  }
  state.queue.push({ tabId: newId, url });
  await save();
  await pump();
  if (awakeGroups.size) checkGroups(); // The tab can enter a kept group while it is being held.
}

async function startPreview(tabId, url, { navigate }) {
  state.previewing[tabId] = { url, startedAt: Date.now(), title: false, icon: false, scripts: false };
  await save();
  setTimer(tabId, PREVIEW_TIMEOUT_MS);
  if (!navigate) return;
  // Navigating to its URL loads a discarded background tab.
  try {
    await browser.tabs.update(tabId, { url });
  } catch {
    await finishPreview(tabId);
  }
}

async function finishPreview(tabId) {
  if (!state.previewing[tabId]) return;
  // Discarding a tab before its first page commits leaves it blank, its address lost (#30): a slow
  // server or a busy machine keeps the preview until the page commits, checked again each period.
  const tab = await browser.tabs.get(tabId).catch(() => null);
  // Another event may have finished or moved this preview while the tab was read.
  if (!state.previewing[tabId]) return;
  if (tab && !tab.url && tab.pendingUrl) {
    setTimer(tabId, PREVIEW_TIMEOUT_MS);
    return;
  }
  forget(tabId);
  await save();
  await discard(tabId);
  await pump();
  if (awakeGroups.size) checkGroups(); // The tab can enter a kept group while it is discarded.
}

async function pump() {
  while (Object.keys(state.previewing).length < MAX_PARALLEL && state.queue.length) {
    const { tabId, url } = state.queue.shift();
    await startPreview(tabId, url, { navigate: true });
  }
}

// Loads a tab in full now, whether it waits in the queue, loads its preview or sleeps.
async function loadInFull(tabId, { asleep = false } = {}) {
  const waiting = state.queue.find((q) => q.tabId === tabId);
  const previewing = Boolean(state.previewing[tabId]);
  forget(tabId);
  await save();
  // A tab discarded before it loaded has no page to reload, so load its URL now.
  if (waiting) await browser.tabs.update(tabId, { url: waiting.url }).catch(() => {});
  // A tab opened during its preview misses what the preview blocked, so load it again in full.
  else if (previewing || asleep) await browser.tabs.reload(tabId).catch(() => {});
}

// Applies the person's choice of tab groups: every tab of a kept group loads and is marked for the
// browser, and a tab that left one loses its mark (#42).
const checkGroups = coalesced(async () => {
  awakeGroups = await keptGroups(settings);
  await markAwakeSites();
  if (!enabled || awakeGroups.size === 0) return;
  const tabs = (await browser.tabs.query({})).filter((tab) => awakeGroups.has(tab.groupId));
  for (const tab of tabs) {
    const asleep = isAsleep(tab);
    if (asleep || state.previewing[tab.id] || state.queue.some((q) => q.tabId === tab.id)) await loadInFull(tab.id, { asleep });
  }
  await pump();
});

// Repairs the work a stopped service worker left: previews whose timer was lost, tabs that no
// longer exist, and a queue that stopped moving.
async function sweep() {
  const open = new Set((await browser.tabs.query({})).map((t) => t.id));
  const before = JSON.stringify(state);
  state.queue = state.queue.filter((q) => open.has(q.tabId));
  state.fresh = state.fresh.filter((id) => open.has(id));
  for (const id of Object.keys(state.previewing).map(Number)) {
    if (!open.has(id)) delete state.previewing[id];
  }
  if (JSON.stringify(state) !== before) await save();
  const deadline = PREVIEW_TIMEOUT_MS + ICON_GRACE_MS;
  for (const [id, preview] of Object.entries(state.previewing)) {
    const tabId = Number(id);
    if (timers.has(tabId)) continue;
    const left = preview.startedAt + deadline - Date.now();
    if (left <= 0) await finishPreview(tabId);
    else setTimer(tabId, left);
  }
  await pump();
  await markAwakeSites();
  if (settings.keepAwakeGroups.length) checkGroups();
  await sleepIdleTabs();
  refreshBadge();
}

// Tells the browser, and so Brave's Memory Saver, never to discard tabs of keep-awake sites and
// groups, and removes that mark from tabs this extension marked when they no longer stay awake.
async function markAwakeSites() {
  const marked = new Set(state.marked);
  const tabs = await browser.tabs.query({});
  const withFacts = await loadFacts(tabs, settings);
  for (const tab of tabs.map(withFacts)) {
    const awake = tab.groupKept || (isWebUrl(tab.url) && (keepsAwake(tab.url, settings) || isCallSite(tab.url) || tab.notifies));
    try {
      if (awake && tab.autoDiscardable !== false) {
        await browser.tabs.update(tab.id, { autoDiscardable: false });
        marked.add(tab.id);
      } else if (!awake && marked.has(tab.id)) {
        await browser.tabs.update(tab.id, { autoDiscardable: true });
        marked.delete(tab.id);
      }
    } catch {
      marked.delete(tab.id); // The tab was closed.
    }
  }
  const open = new Set((await browser.tabs.query({})).map((t) => t.id));
  const next = [...marked].filter((id) => open.has(id));
  if (JSON.stringify(next) !== JSON.stringify(state.marked)) {
    state.marked = next;
    await save();
  }
}

// Puts tabs to sleep that nobody looked at for a while: 10 minutes by default, 3 when memory is low.
// "now" puts every tab that may sleep to sleep at once, whatever its idle time.
async function sleepIdleTabs({ now = false } = {}) {
  if (!enabled && !now) return 0;
  const memory = await browser.system.memory.getInfo().catch(() => undefined);
  const busy = new Set([...state.queue.map((q) => q.tabId), ...Object.keys(state.previewing).map(Number)]);
  const all = await browser.tabs.query({});
  const withFacts = await loadFacts(all, settings);
  // Tabs this extension marked stay awake because of their site or group, so the mark is not a separate reason.
  const tabs = all.map(withFacts).map((t) => (state.marked.includes(t.id) ? { ...t, autoDiscardable: true } : t));
  const rules = now ? { ...settings, idleMinutes: 0, pressureIdleMinutes: 0 } : settings;
  const sleepers = tabsToSleep(tabs, { now: Date.now(), settings: rules, memoryLow: memoryIsLow(memory, settings), busy });
  let count = 0;
  for (const tab of sleepers) {
    if (await playsSound(tab.id)) continue;
    if ((await discard(tab.id)) !== null) count += 1;
  }
  await countSlept(count);
  return count;
}

// Puts the tab the person is looking at to sleep and goes back to the tab used before it.
// A tab the person is looking at cannot be discarded, so another tab becomes active first.
async function sleepThisTab() {
  const [current] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  if (!current || !isWebUrl(current.url) || awakeGroups.has(current.groupId)) return false;
  const others = (await browser.tabs.query({ windowId: current.windowId })).filter((t) => t.id !== current.id);
  const previous = others.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0];
  if (!previous) return false;
  await browser.tabs.update(previous.id, { active: true });
  const slept = (await discard(current.id)) !== null;
  if (slept) await countSlept(1);
  refreshBadge();
  return slept;
}

browser.tabs.onCreated.addListener(async (tab) => {
  await ready;
  if (!enabled || tab.active || tab.pinned || awakeGroups.has(tab.groupId)) return;
  const url = tab.pendingUrl || tab.url;
  // A site that stays awake, such as a chat, loads at once even in the background. The check
  // must not wait: the tab makes its first request as soon as it is created.
  // A call never loads as a preview: its own scripts could open the camera (#18).
  if (isWebUrl(url)) return keepsAwake(url, settings) || isCallSite(url) || knownToNotify(url) ? undefined : hold(tab.id, url);
  if (!url) {
    state.fresh.push(tab.id);
    await save();
  }
});

browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  await ready;
  if (changeInfo.groupId !== undefined && settings.keepAwakeGroups.length) checkGroups();
  if (state.fresh.includes(tabId)) {
    const url = tab.pendingUrl || tab.url;
    if (!url) return;
    forget(tabId);
    await save();
    if (!enabled || !isWebUrl(url) || tab.active || awakeGroups.has(tab.groupId) || isCallSite(url) || (await staysAwake(url))) return;
    // The tab already started loading, so preview it now when there is room.
    if (Object.keys(state.previewing).length < MAX_PARALLEL) return startPreview(tabId, url, { navigate: false });
    return hold(tabId, url);
  }

  if (changeInfo.url) {
    // A new page has no typed text yet.
    if (state.unsaved[tabId]) {
      delete state.unsaved[tabId];
      await save();
    }
    if (await staysAwake(changeInfo.url)) await markAwakeSites();
  }
  if (changeInfo.discarded !== undefined || changeInfo.status) refreshBadge();
  if (changeInfo.status === 'complete' && !state.previewing[tabId]) checkSleep();

  const preview = state.previewing[tabId];
  if (!preview) return;
  const step = previewStep(preview, changeInfo, tab);
  preview.title = step.title;
  preview.icon = step.icon;
  if (step.next === 'finish') return finishPreview(tabId);
  if (step.next === 'scripts') {
    // The site sets its title with a script: run the preview once more with the site's own scripts.
    preview.scripts = true;
    preview.startedAt = Date.now();
    await save();
    setTimer(tabId, PREVIEW_TIMEOUT_MS);
    await browser.tabs.reload(tabId).catch(() => finishPreview(tabId));
    return;
  }
  if (changeInfo.status === 'complete') setTimer(tabId, preview.icon ? 0 : ICON_GRACE_MS);
  await save();
});

browser.tabs.onActivated.addListener(async ({ tabId }) => {
  await ready;
  await loadInFull(tabId);
  await pump();
  checkSleep();
});

// The browser gives a tab a new ID when it discards or prerenders it; keep tracking the same tab.
browser.tabs.onReplaced.addListener(async (addedId, removedId) => {
  await ready;
  state.fresh = state.fresh.map((id) => (id === removedId ? addedId : id));
  state.keepPlaying = state.keepPlaying.map((id) => (id === removedId ? addedId : id));
  for (const q of state.queue) if (q.tabId === removedId) q.tabId = addedId;
  if (state.unsaved[removedId]) {
    state.unsaved[addedId] = state.unsaved[removedId];
    delete state.unsaved[removedId];
  }
  if (state.previewing[removedId]) {
    state.previewing[addedId] = state.previewing[removedId];
    delete state.previewing[removedId];
    clearTimeout(timers.get(removedId));
    timers.delete(removedId);
    setTimer(addedId, PREVIEW_TIMEOUT_MS);
  }
  await save();
});

browser.tabs.onRemoved.addListener(async (tabId) => {
  await ready;
  forget(tabId);
  delete state.unsaved[tabId];
  state.keepPlaying = state.keepPlaying.filter((id) => id !== tabId);
  await save();
  await pump();
  refreshBadge();
});

// A group can change its title after it is made, so its first title is kept until Brave closes. A
// group that already had a title when it was first seen has no entry: only its title now counts.
async function groupChanged(group) {
  await ready;
  if (state.firstTitles[group.id] === '' && group.title) {
    state.firstTitles[group.id] = group.title;
    await save();
  }
  if (settings.keepAwakeGroups.length) checkGroups();
}

// The browser offers tab groups only once the person allows it, which can be while this worker runs.
let hearsGroups = false;
function hearGroups() {
  const groups = browser.tabGroups();
  if (!groups || hearsGroups) return;
  hearsGroups = true;
  groups.onCreated.addListener(async (group) => {
    await ready;
    if (!group.title) state.firstTitles[group.id] ??= '';
    await save();
    await groupChanged(group);
  });
  groups.onUpdated.addListener(groupChanged);
  groups.onRemoved.addListener(async (group) => {
    await ready;
    delete state.firstTitles[group.id];
    await save();
  });
}
hearGroups();
browser.permissions.onAdded.addListener(async () => {
  hearGroups();
  await ready;
  checkGroups();
});

browser.alarms.onAlarm.addListener(async (alarm) => {
  await ready;
  if (alarm.name === SWEEP_ALARM) await sweep();
});

// The popup and the settings page change these values; this worker reacts to them.
browser.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local') return;
  await ready;
  if (changes[ENABLED_KEY]) {
    enabled = changes[ENABLED_KEY].newValue ?? true;
    refreshBadge();
  }
  if (changes[SETTINGS_KEY]) {
    settings = withDefaults(changes[SETTINGS_KEY].newValue);
    checkGroups(); // also marks the sites
  }
});

// A frame reports whether it holds typed text not sent yet; a tab is unsaved while any frame is.
async function recordUnsavedText(tabId, frameId, unsaved) {
  const frames = new Set(state.unsaved[tabId] ?? []);
  if (unsaved) frames.add(frameId);
  else frames.delete(frameId);
  if (frames.size) state.unsaved[tabId] = [...frames];
  else delete state.unsaved[tabId];
  await save();
}

// The last player the person started: { tabId, url, at }. The browser shows a tab's sound icon a
// moment after the sound starts, so a player started just now counts as playing too.
const SOUND_ICON_DELAY_MS = 3000;
let lastStart = null;

// Whether a player of the same site in another tab plays now. A kept tab does not count.
async function anotherPlays(source) {
  const other = (tab) => tab.id !== source.id && !isCallSite(tab.url) && sameSite(tab.url, source.url) && !state.keepPlaying.includes(tab.id);
  if (lastStart && other({ id: lastStart.tabId, url: lastStart.url }) && Date.now() - lastStart.at < SOUND_ICON_DELAY_MS) return true;
  return (await browser.tabs.query({ audible: true })).some(other);
}

// A player started with sound. When the person started it, every page of the same site pauses its
// other players; the frame where it started keeps it. When it started on its own and another player
// of the site plays, it pauses itself instead. A sleeping tab plays nothing, so it gets no message.
// A tab the person chose to keep playing neither pauses nor is paused. A tab loading only for its
// title and icon pauses nothing: nobody is watching it, and YouTube starts its player there.
// Answers { pauseSelf } to the page.
async function playerStarted(source, frame, byUser) {
  if (!enabled || !settings.onePlayerPerSite || !source || isCallSite(source.url)) return {};
  if (state.keepPlaying.includes(source.id) || state.previewing[source.id]) return {};
  if (!byUser) return { pauseSelf: await anotherPlays(source) };
  lastStart = { tabId: source.id, url: source.url, at: Date.now() };
  const tabs = await browser.tabs.query({ discarded: false });
  await Promise.all(tabs
    .filter((tab) => sameSite(tab.url, source.url) && !isCallSite(tab.url) && !state.keepPlaying.includes(tab.id))
    .map((tab) => browser.tabs.sendMessage(tab.id, { type: MESSAGES.pauseMedia, frame }).catch(() => {})));
  return {};
}

const handlers = {
  [MESSAGES.sleepNow]: async () => {
    const count = await sleepIdleTabs({ now: true });
    refreshBadge();
    return { count };
  },
  [MESSAGES.sleepThisTab]: async () => ({ slept: await sleepThisTab() }),
  [MESSAGES.keepPlaying]: async (message) => {
    state.keepPlaying = state.keepPlaying.filter((id) => id !== message.tabId);
    if (message.keep) state.keepPlaying.push(message.tabId);
    await save();
    return {};
  },
  [MESSAGES.playerStarted]: async (message, sender) => {
    return playerStarted(sender.tab, message.frame, message.byUser !== false);
  },
  [MESSAGES.unsavedText]: async (message, sender) => {
    if (sender.tab) await recordUnsavedText(sender.tab.id, sender.frameId, message.unsaved);
    return {};
  },
};

browser.runtime.onMessage.addListener((message, sender, reply) => {
  const handle = handlers[message?.type];
  if (!handle) return false;
  ready.then(() => handle(message, sender)).then(reply);
  return true; // The reply is asynchronous.
});

// Lets the browser tests run the minute check at once, put the current tab to sleep, keep a tab
// playing as the popup does, and read the last player start and the settings this worker applies.
globalThis.trickleTabs = {
  sweep: async () => { await ready; await sweep(); },
  sleepThisTab: async () => { await ready; return sleepThisTab(); },
  keepPlaying: async (tabId, keep) => { await ready; return handlers[MESSAGES.keepPlaying]({ tabId, keep }); },
  lastStart: () => (lastStart ? { ...lastStart } : null),
  settings: () => structuredClone(settings),
};

