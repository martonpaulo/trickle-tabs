// Tools for the tabs of one window: copy them as Markdown, find duplicates, save them as
// bookmarks. Pure functions; the popup reads the tabs and applies the result.
import { copy } from './copy.js';
import { isWebUrl } from './rules.js';

// The title a person gave the page, without the mark Trickle Tabs adds to a sleeping tab.
export const cleanTitle = (tab) => {
  const title = tab.title || tab.url;
  return title.startsWith(copy.sleepMark) ? title.slice(copy.sleepMark.length) : title;
};

// A tab waiting in the queue was discarded before it loaded, so its tab object has no address yet:
// the queue keeps it, and Chrome also keeps it as the pending address. Every tool reads the address
// from there, so waiting tabs are never left out and never shown without it (#36).
export function withQueuedUrls(tabs, state) {
  const queued = new Map([
    ...(state?.queue ?? []).map((entry) => [entry.tabId, entry.url]),
    ...Object.entries(state?.previewing ?? {}).map(([tabId, entry]) => [Number(tabId), entry.url]),
  ]);
  return tabs.map((tab) => ({ ...tab, url: tab.url || tab.pendingUrl || queued.get(tab.id) || '' }));
}

// Web tabs only: Brave and extension pages are never copied, closed or bookmarked.
export const webTabs = (tabs) => tabs.filter((tab) => isWebUrl(tab.url || tab.pendingUrl));
const urlOf = (tab) => tab.url || tab.pendingUrl;

// Square brackets in a title would end the link text early.
const linkText = (text) => text.replace(/([[\]\\])/g, '\\$1');
// A space or a parenthesis in a URL would end the link early.
const URL_ESCAPES = { ' ': '%20', '(': '%28', ')': '%29' };
const linkUrl = (url) => url.replace(/[ ()]/g, (c) => URL_ESCAPES[c]);

export const toMarkdown = (tabs) => webTabs(tabs).map((tab) => `- [${linkText(cleanTitle(tab))}](${linkUrl(urlOf(tab))})`).join('\n');

// Query parameters that only say where a link came from; the page is the same without them.
const TRACKING = new Set(['ref', 'ref_src', 'fbclid', 'gclid', 'mc_cid', 'mc_eid']);
const isTracking = (name) => name.startsWith('utm_') || TRACKING.has(name);

// The address that names the page: no tracking parameter, no fragment, no trailing slash.
export function canonicalUrl(url) {
  const parsed = new URL(url);
  for (const name of [...parsed.searchParams.keys()]) if (isTracking(name)) parsed.searchParams.delete(name);
  parsed.hash = '';
  parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
  return parsed.href;
}

// A tab with sound or typed text not sent yet is never closed unless the person checks it.
export const isProtected = (tab) => Boolean(tab.audible || tab.unsavedText);

// Groups of tabs that show the same page. In each group one tab is kept: the active tab, else the
// first in the tab strip. The others are candidates to close; protected ones start unchecked.
export function findDuplicates(tabs) {
  const groups = new Map();
  for (const tab of webTabs(tabs).sort((a, b) => a.index - b.index)) {
    const key = canonicalUrl(urlOf(tab));
    groups.set(key, [...(groups.get(key) ?? []), tab]);
  }
  return [...groups.values()].filter((group) => group.length > 1).map((group) => {
    const keep = group.find((tab) => tab.active) ?? group[0];
    return { keep, close: group.filter((tab) => tab !== keep).map((tab) => ({ tab, checked: !isProtected(tab) })) };
  });
}

// Every bookmark folder, depth first, with the names of its parents: "Bookmarks bar / Research".
export function bookmarkFolders(tree) {
  const folders = [];
  const visit = (node, path) => {
    if (node.url !== undefined) return;
    const name = node.title ? [...path, node.title] : path;
    if (node.title) folders.push({ id: node.id, name: name.join(' / ') });
    for (const child of node.children ?? []) visit(child, name);
  };
  for (const root of tree) visit(root, []);
  return folders;
}

export const bookmarkFor = (tab, parentId) => ({ parentId, title: cleanTitle(tab), url: urlOf(tab) });
