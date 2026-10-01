// Background tabs do not load all at the same time.
// A new background tab is discarded before it loads and waits in a queue. In its turn, it loads
// only until its title and icon arrive, at most MAX_PARALLEL tabs at a time, and is discarded again.
// The page loads for real when the user opens the tab.
// Discarding is native to the browser: if the extension is removed, the tabs keep working.
//
// The browser stops this service worker when it is idle, so the queue is kept in
// chrome.storage.session, and an alarm repairs any work a stopped worker left unfinished.

const ENABLED_KEY = 'trickle-tabs.enabled';
const STATE_KEY = 'trickle-tabs.state';
const SWEEP_ALARM = 'trickle-tabs.sweep';
const MAX_PARALLEL = 2;
const PREVIEW_TIMEOUT_MS = 6000;
const ICON_GRACE_MS = 2000; // the browser fetches the favicon only after the page finishes loading

// queue: [{ tabId, url }], discarded tabs waiting for their preview, oldest first.
// previewing: { [tabId]: { url, startedAt, title, icon } }, tabs loading until title and icon arrive.
// fresh: [tabId], background tabs whose URL was not known yet when they were created.
let state = { queue: [], previewing: {}, fresh: [] };
let enabled = true;
const timers = new Map();

const ready = (async () => {
  const stored = await chrome.storage.session.get(STATE_KEY);
  if (stored[STATE_KEY]) state = stored[STATE_KEY];
  const local = await chrome.storage.local.get(ENABLED_KEY);
  enabled = local[ENABLED_KEY] ?? true;
  await showEnabled();
  await chrome.alarms.create(SWEEP_ALARM, { periodInMinutes: 1 });
  await sweep();
})();

const save = () => chrome.storage.session.set({ [STATE_KEY]: state });
const isWebUrl = (url) => /^https?:/.test(url ?? '');

async function showEnabled() {
  await chrome.action.setBadgeText({ text: enabled ? '' : 'off' });
  await chrome.action.setTitle({ title: `Trickle Tabs: ${enabled ? 'on' : 'off'}` });
}

// Returns the tab's new ID, or null: the browser gives a tab a new ID when it discards it.
async function discard(tabId) {
  try {
    const tab = await chrome.tabs.discard(tabId);
    return tab?.id ?? null;
  } catch (error) {
    console.warn(`Trickle Tabs: could not discard tab ${tabId}: ${error.message}`);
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
async function hold(tabId, url) {
  const newId = await discard(tabId);
  if (newId === null) return;
  state.queue.push({ tabId: newId, url });
  await save();
  await pump();
}

async function startPreview(tabId, url, { navigate }) {
  state.previewing[tabId] = { url, startedAt: Date.now(), title: false, icon: false };
  await save();
  setTimer(tabId, PREVIEW_TIMEOUT_MS);
  if (!navigate) return;
  // Navigating to its URL loads a discarded background tab.
  try {
    await chrome.tabs.update(tabId, { url });
  } catch {
    await finishPreview(tabId);
  }
}

async function finishPreview(tabId) {
  if (!state.previewing[tabId]) return;
  forget(tabId);
  await save();
  await discard(tabId);
  await pump();
}

async function pump() {
  while (Object.keys(state.previewing).length < MAX_PARALLEL && state.queue.length) {
    const { tabId, url } = state.queue.shift();
    await startPreview(tabId, url, { navigate: true });
  }
}

// Repairs the work a stopped service worker left: previews whose timer was lost, tabs that no
// longer exist, and a queue that stopped moving.
async function sweep() {
  const open = new Set((await chrome.tabs.query({})).map((t) => t.id));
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
}

chrome.tabs.onCreated.addListener(async (tab) => {
  await ready;
  if (!enabled || tab.active || tab.pinned) return;
  const url = tab.pendingUrl || tab.url;
  if (isWebUrl(url)) return hold(tab.id, url);
  if (!url) {
    state.fresh.push(tab.id);
    await save();
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  await ready;
  if (state.fresh.includes(tabId)) {
    const url = tab.pendingUrl || tab.url;
    if (!url) return;
    forget(tabId);
    await save();
    if (!isWebUrl(url) || tab.active) return;
    // The tab already started loading, so preview it now when there is room.
    if (Object.keys(state.previewing).length < MAX_PARALLEL) return startPreview(tabId, url, { navigate: false });
    return hold(tabId, url);
  }

  const preview = state.previewing[tabId];
  if (!preview) return;
  // Before the real title arrives, the browser uses the URL as the title.
  if (changeInfo.title && !(tab.url ?? '').includes(changeInfo.title)) preview.title = true;
  if (changeInfo.favIconUrl) preview.icon = true;
  if (preview.title && preview.icon) return finishPreview(tabId);
  if (changeInfo.status === 'complete') setTimer(tabId, preview.icon ? 0 : ICON_GRACE_MS);
  await save();
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  await ready;
  const waiting = state.queue.find((q) => q.tabId === tabId);
  forget(tabId);
  await save();
  // A tab discarded before it loaded has no page to reload, so load its URL now.
  if (waiting) await chrome.tabs.update(tabId, { url: waiting.url }).catch(() => {});
  await pump();
});

// The browser gives a tab a new ID when it discards or prerenders it; keep tracking the same tab.
chrome.tabs.onReplaced.addListener(async (addedId, removedId) => {
  await ready;
  state.fresh = state.fresh.map((id) => (id === removedId ? addedId : id));
  for (const q of state.queue) if (q.tabId === removedId) q.tabId = addedId;
  if (state.previewing[removedId]) {
    state.previewing[addedId] = state.previewing[removedId];
    delete state.previewing[removedId];
    clearTimeout(timers.get(removedId));
    timers.delete(removedId);
    setTimer(addedId, PREVIEW_TIMEOUT_MS);
  }
  await save();
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  await ready;
  forget(tabId);
  await save();
  await pump();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  await ready;
  if (alarm.name === SWEEP_ALARM) await sweep();
});

chrome.action.onClicked.addListener(async () => {
  await ready;
  enabled = !enabled;
  await chrome.storage.local.set({ [ENABLED_KEY]: enabled });
  await showEnabled();
});
