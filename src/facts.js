// Facts about tabs that the tab object does not carry: whether the page holds typed text not sent
// yet (reported by the content script), whether the site may send notifications (a site the
// person allowed to notify is a chat or a mail client), and whether the person keeps the tab's group
// awake. Used by the service worker and the popup.
import * as browser from './browser/api.js';
import { STATE_KEY, isWebUrl, keepsGroupAwake } from './rules.js';

const originOf = (url) => (isWebUrl(url) ? new URL(url).origin : null);

// Origins seen allowed to notify. A new background tab must be held at once, before its first
// request, so it is checked against this memory instead of waiting for the browser's answer.
const knownNotifying = new Set();

async function notifyingOrigins(origins) {
  const allowed = new Set();
  await Promise.all(origins.map(async (origin) => {
    const { setting } = await browser.contentSettings.notifications.get({ primaryUrl: `${origin}/` }).catch(() => ({}));
    if (setting === 'allow') allowed.add(origin);
    else knownNotifying.delete(origin);
  }));
  for (const origin of allowed) knownNotifying.add(origin);
  return allowed;
}

// Answers at once, from the origins checked so far.
export const knownToNotify = (url) => knownNotifying.has(originOf(url));

// The titles a group is known by: its title now, and its first one when the worker saw it (#42).
export const groupTitles = (group, state) => [group.title, state?.firstTitles?.[group.id]].filter(Boolean);

// The IDs of the open groups the person keeps awake. With no group chosen, no group is read.
export async function keptGroups(settings) {
  const groups = browser.tabGroups();
  if (!groups || settings.keepAwakeGroups.length === 0) return new Set();
  const { [STATE_KEY]: state } = await browser.storage.session.get(STATE_KEY);
  const open = await groups.query({});
  return new Set(open.filter((group) => keepsGroupAwake(groupTitles(group, state), settings)).map((group) => group.id));
}

// Returns a function that adds the facts to a tab: tab => ({ ...tab, unsavedText, notifies, groupKept }).
export async function loadFacts(tabs, settings) {
  const { [STATE_KEY]: state } = await browser.storage.session.get(STATE_KEY);
  const unsaved = new Set(Object.keys(state?.unsaved ?? {}).map(Number));
  const origins = [...new Set(tabs.map((tab) => originOf(tab.url)).filter(Boolean))];
  const notifying = await notifyingOrigins(origins);
  const kept = await keptGroups(settings);
  return (tab) => ({ ...tab, unsavedText: unsaved.has(tab.id), notifies: notifying.has(originOf(tab.url)), groupKept: kept.has(tab.groupId) });
}

export async function notifies(url) {
  const origin = originOf(url);
  return origin !== null && (await notifyingOrigins([origin])).has(origin);
}
