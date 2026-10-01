// Background tabs do not load all at the same time.
// Each one loads briefly, at most MAX_PARALLEL at a time, only until its title and icon arrive,
// and is then discarded. The content loads for real only when the user opens the tab.
// Discarding is native to the browser: if the extension is removed, the tabs keep working.

const ENABLED_KEY = 'trickle-tabs.enabled';
const MAX_PARALLEL = 2;
const PREVIEW_TIMEOUT_MS = 6000;
const ICON_GRACE_MS = 2000; // the browser fetches the favicon only after the page finishes loading

const fresh = new Set();      // created in the background, waiting for navigation to start
const queue = [];             // { tabId, url } discarded, waiting for their turn to fetch title and icon
const previewing = new Map(); // tabId -> { timer, title, icon }

async function isEnabled() {
  const { [ENABLED_KEY]: enabled = true } = await chrome.storage.session.get(ENABLED_KEY).catch(() => ({}));
  return enabled;
}

function forget(tabId) {
  fresh.delete(tabId);
  const i = queue.findIndex((q) => q.tabId === tabId);
  if (i !== -1) queue.splice(i, 1);
  const p = previewing.get(tabId);
  if (p) clearTimeout(p.timer);
  previewing.delete(tabId);
}

// Returns the tab's new ID: the browser assigns a new ID when it discards a tab.
async function discard(tabId) {
  try {
    const tab = await chrome.tabs.discard(tabId);
    return tab?.id ?? null;
  } catch {
    return null; // The tab became active or was closed.
  }
}

function startPreview(tabId, url) {
  const timer = setTimeout(() => finishPreview(tabId), PREVIEW_TIMEOUT_MS);
  previewing.set(tabId, { timer, title: false, icon: false });
  // Navigating to the same URL loads a discarded background tab.
  if (url) chrome.tabs.update(tabId, { url }).catch(() => finishPreview(tabId));
}

async function finishPreview(tabId) {
  if (!previewing.has(tabId)) return;
  forget(tabId);
  await discard(tabId);
  pump();
}

function pump() {
  while (previewing.size < MAX_PARALLEL && queue.length) {
    const { tabId, url } = queue.shift();
    startPreview(tabId, url);
  }
}

chrome.tabs.onCreated.addListener(async (tab) => {
  if (tab.active || tab.pinned || !(await isEnabled())) return;
  fresh.add(tab.id);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (fresh.has(tabId) && changeInfo.status === 'loading') {
    // Wait until the browser knows the tab's URL: the queue needs it to load the tab again,
    // and discarding earlier can leave the tab blank.
    const url = tab.url || tab.pendingUrl;
    if (!url) return;
    fresh.delete(tabId);
    // Leave browser pages, files and other schemes alone.
    if (!/^https?:/.test(url)) return;
    if (previewing.size < MAX_PARALLEL) return startPreview(tabId, null);
    const newId = await discard(tabId);
    if (newId !== null) queue.push({ tabId: newId, url });
    return;
  }

  const p = previewing.get(tabId);
  if (!p) return;
  // Before the real title arrives, the browser uses the URL as the title.
  if (changeInfo.title && !tab.url.includes(changeInfo.title)) p.title = true;
  if (changeInfo.favIconUrl) p.icon = true;
  if (p.title && p.icon) return finishPreview(tabId);
  if (changeInfo.status === 'complete') {
    clearTimeout(p.timer);
    p.timer = setTimeout(() => finishPreview(tabId), p.icon ? 0 : ICON_GRACE_MS);
  }
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  forget(tabId);
  pump();
});

// The browser gives a tab a new ID when it discards or prerenders it; keep tracking the same tab.
chrome.tabs.onReplaced.addListener((addedId, removedId) => {
  if (fresh.delete(removedId)) fresh.add(addedId);
  const waiting = queue.find((q) => q.tabId === removedId);
  if (waiting) waiting.tabId = addedId;
  const p = previewing.get(removedId);
  if (p) {
    previewing.delete(removedId);
    previewing.set(addedId, p);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  forget(tabId);
  pump();
});

chrome.action.onClicked.addListener(async () => {
  const enabled = !(await isEnabled());
  await chrome.storage.session.set({ [ENABLED_KEY]: enabled });
  await chrome.action.setBadgeText({ text: enabled ? '' : 'off' });
  await chrome.action.setTitle({ title: `Trickle Tabs: ${enabled ? 'on' : 'off'}` });
});
