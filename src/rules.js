// Pure rules: which tabs may sleep, and when. No browser API here, so Node tests can import it.
import './call-sites.js';

export const SETTINGS_KEY = 'trickle-tabs.settings';
export const ENABLED_KEY = 'trickle-tabs.enabled';
export const STATE_KEY = 'trickle-tabs.state';
export const STATS_KEY = 'trickle-tabs.stats';

// Sites that must stay awake to receive messages or calls. The owner can add or remove sites.
export const DEFAULT_KEEP_AWAKE = [
  'web.whatsapp.com',
  'web.telegram.org',
  'messenger.com',
  'discord.com',
  'slack.com',
  'teams.microsoft.com',
  'teams.live.com',
  'meet.google.com',
  'mail.google.com',
  'calendar.google.com',
  'outlook.live.com',
  'outlook.office.com',
  'zoom.us',
];

export const DEFAULT_SETTINGS = {
  // A tab nobody looked at for this long sleeps, when the computer has memory to spare.
  idleMinutes: 10,
  // The same, when free memory is low.
  pressureIdleMinutes: 3,
  // Free memory below this share of the total counts as low. Brave reports free memory as truly free
  // pages plus the file cache, which macOS evicts first under pressure; on an 8 GB Mac in normal use
  // that alone keeps the figure near 15-25%, so 20% read as low all day while macOS reported no
  // pressure (2026-10-02). Below 10% the cache is being squeezed out.
  // https://source.chromium.org/chromium/chromium/src/+/main:base/process/process_metrics_apple.mm
  pressureRatio: 0.1,
  // At most this many tabs that may sleep stay awake; the least recently used ones sleep at once.
  // null means no limit.
  maxAwakeTabs: 8,
  keepAwake: DEFAULT_KEEP_AWAKE,
  // Names of the tab groups whose tabs always stay loaded (#42).
  keepAwakeGroups: [],
  // When the person starts a player with sound, the other players of the same site pause.
  onePlayerPerSite: true,
};

export const isWebUrl = (url) => /^https?:/.test(url ?? '');

// A tab uses no memory when the browser discarded it, and also when Brave restored it at startup
// without loading it: such a tab has the status "unloaded" but is not marked as discarded.
export const isAsleep = (tab) => tab.discarded || tab.status === 'unloaded';

// Free memory as a whole percentage, as people read it.
export const freePercent = (info) => Math.round((info.availableCapacity / info.capacity) * 100);
export const ratioToPercent = (ratio) => Math.round(ratio * 100);

// The low-memory line is not a setting: the settings page saves every field, so a stored copy of
// an older default would otherwise outlive a correction to it.
export function withDefaults(stored) {
  return { ...DEFAULT_SETTINGS, ...(stored ?? {}), pressureRatio: DEFAULT_SETTINGS.pressureRatio };
}

// "slack.com" matches "slack.com" and "app.slack.com", never "notslack.com".
export function hostMatches(host, site) {
  const h = (host ?? '').toLowerCase().replace(/^www\./, '');
  const s = site.toLowerCase().trim().replace(/^www\./, '');
  return s !== '' && (h === s || h.endsWith(`.${s}`));
}

export function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

// Two pages are of the same site when one host is the other or a subdomain of it, so
// "m.youtube.com" and "www.youtube.com" are the same site, and "youtube.com" and "notyoutube.com" are not.
export function sameSite(a, b) {
  const hostA = hostOf(a);
  const hostB = hostOf(b);
  return isWebUrl(a) && isWebUrl(b) && (hostMatches(hostA, hostB) || hostMatches(hostB, hostA));
}

// Whether a page is a call, whose sound Trickle Tabs never pauses.
export function isCallSite(url) {
  const host = hostOf(url);
  return globalThis.CALL_SITES.some((site) => hostMatches(host, site));
}

export function keepsAwake(url, settings) {
  const host = hostOf(url);
  return settings.keepAwake.some((site) => hostMatches(host, site));
}

// Normalizes what a person types in the site list: "https://www.Slack.com/x" becomes "slack.com".
export function normalizeSite(input) {
  const text = (input ?? '').trim().toLowerCase();
  if (!text) return '';
  const host = text.includes('://') ? hostOf(text) : text.split('/')[0];
  return host.replace(/^www\./, '').replace(/:\d+$/, '');
}

// A group's name without the marks before its first letter or digit: the Claude extension writes a
// status there, as in "⌛Claude" (#42). A name made only of marks stays as it is.
export function groupName(title) {
  const text = (title ?? '').trim();
  return text.replace(/^[^\p{L}\p{N}]+/u, '') || text;
}

// "Claude" fits "Claude", "⌛claude" and "Claude (MCP)", never "Claudette".
export function groupMatches(title, name) {
  const t = groupName(title).toLowerCase();
  const n = groupName(name).toLowerCase();
  return n !== '' && t.startsWith(n) && !/^[\p{L}\p{N}]/u.test(t.slice(n.length));
}

// Whether a group stays awake, by its title now or by the first title it got after it began with
// none: Claude makes each group as "Claude", then can give it the name of its session (#42).
export const keepsGroupAwake = (titles, settings) => settings.keepAwakeGroups
  .some((name) => titles.some((title) => groupMatches(title, name)));

export function memoryIsLow(info, settings) {
  if (!info?.capacity) return false;
  return info.availableCapacity / info.capacity < settings.pressureRatio;
}

// The reason a tab must stay awake, or null when it may sleep.
export function reasonToStayAwake(tab, settings) {
  if (tab.active) return 'active';
  if (isAsleep(tab)) return 'already asleep';
  if (tab.audible) return 'playing sound';
  if (tab.pinned) return 'pinned';
  // Facts the service worker adds to the tab: typed text not sent yet, notification
  // permission, and a tab group the person keeps awake.
  if (tab.unsavedText) return 'unsaved text';
  if (tab.notifies) return 'sends notifications';
  if (tab.status !== 'complete') return 'loading';
  if (!isWebUrl(tab.url)) return 'not a web page';
  if (keepsAwake(tab.url, settings)) return 'site kept awake';
  if (tab.groupKept) return 'group kept awake';
  // A call tab stays awake even when the owner took its site off the keep-awake list (#18).
  if (isCallSite(tab.url)) return 'call';
  // Another extension or the owner asked the browser never to discard this tab.
  if (tab.autoDiscardable === false) return 'marked to stay awake';
  // Brave split view shows two tabs at the same time; the second one is visible.
  if (tab.splitViewId !== undefined && tab.splitViewId !== -1) return 'in split view';
  return null;
}

// The idle time that applies now, in minutes; null means tabs never sleep.
export function idleMinutesNow(settings, memoryLow) {
  return memoryLow ? settings.pressureIdleMinutes : settings.idleMinutes;
}

const MS_PER_MINUTE = 60_000;
const leastRecentFirst = (a, b) => (a.lastAccessed ?? 0) - (b.lastAccessed ?? 0);

// Tabs to put to sleep now, least recently used first: tabs idle for too long, and the tabs
// beyond the limit of awake tabs.
export function tabsToSleep(tabs, { now, settings, memoryLow, busy = new Set() }) {
  const candidates = tabs
    .filter((tab) => !busy.has(tab.id) && reasonToStayAwake(tab, settings) === null)
    .sort(leastRecentFirst);
  const minutes = idleMinutesNow(settings, memoryLow);
  const idle = minutes === null
    ? []
    : candidates.filter((tab) => now - (tab.lastAccessed ?? now) >= minutes * MS_PER_MINUTE);
  const overLimit = settings.maxAwakeTabs === null
    ? []
    : candidates.slice(0, Math.max(0, candidates.length - settings.maxAwakeTabs));
  return [...new Set([...overLimit, ...idle])].sort(leastRecentFirst);
}

// The local calendar day, as the key of the daily count.
export const dayOf = (date) => date.toLocaleDateString('en-CA');

// What a tab update means for a tab loading only for its title and icon. A title or icon event can
// arrive while the worker is stopped, or before the preview starts, so once the page is complete
// the tab's own title and icon count too; otherwise a page with a title would load again (#29).
// Before the real title arrives, the browser uses the URL as the title.
// next: 'finish' (title and icon arrived), 'scripts' (the page is complete with no title: run once
// more with the site's own scripts), or 'wait'.
export function previewStep(preview, changeInfo, tab) {
  const complete = changeInfo.status === 'complete';
  const titled = Boolean(tab.title) && !(tab.url ?? '').includes(tab.title);
  const title = preview.title || ((Boolean(changeInfo.title) || complete) && titled);
  const icon = preview.icon || Boolean(changeInfo.favIconUrl) || (complete && Boolean(tab.favIconUrl));
  const next = title && icon ? 'finish' : complete && !title && !preview.scripts ? 'scripts' : 'wait';
  return { title, icon, next };
}
