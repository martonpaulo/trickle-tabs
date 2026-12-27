// Facts about tabs that the tab object does not carry: whether the page holds typed text not sent
// yet (reported by the content script), and whether the site may send notifications (a site the
// person allowed to notify is a chat or a mail client). Used by the service worker and the popup.
import * as browser from './browser/api.js';
import { STATE_KEY, isWebUrl } from './rules.js';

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

// Returns a function that adds the facts to a tab: tab => ({ ...tab, unsavedText, notifies }).
export async function loadFacts(tabs) {
  const { [STATE_KEY]: state } = await browser.storage.session.get(STATE_KEY);
  const unsaved = new Set(Object.keys(state?.unsaved ?? {}).map(Number));
  const origins = [...new Set(tabs.map((tab) => originOf(tab.url)).filter(Boolean))];
  const notifying = await notifyingOrigins(origins);
  return (tab) => ({ ...tab, unsavedText: unsaved.has(tab.id), notifies: notifying.has(originOf(tab.url)) });
}

export async function notifies(url) {
  const origin = originOf(url);
  return origin !== null && (await notifyingOrigins([origin])).has(origin);
}
