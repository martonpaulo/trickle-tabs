import './messages.js';
import * as browser from './browser/api.js';
import { copy } from './copy.js';
import { $, notify } from './dom.js';
import { groupTitles, loadFacts } from './facts.js';
import { bookmarkFolders, bookmarkFor, cleanTitle, findDuplicates, toMarkdown, webTabs, withQueuedUrls } from './tab-tools.js';
import {
  ENABLED_KEY, SETTINGS_KEY, STATE_KEY, STATS_KEY, dayOf, freePercent, groupMatches, groupName, idleMinutesNow, isAsleep, isWebUrl, keepsAwake, memoryIsLow, normalizeSite,
  ratioToPercent, reasonToStayAwake, withDefaults,
} from './rules.js';

// Free memory changes while the popup stays open, so its row refreshes on its own.
const MEMORY_REFRESH_MS = 2000;

// Putting the tab you are reading to sleep is easy to click by mistake, so the first click only
// asks; a second click within this time confirms.
const CONFIRM_WINDOW_MS = 4000;

let view;
let confirmTimer;

async function renderMemory(settings, enabled) {
  const memory = await browser.system.memory.getInfo().catch(() => undefined);
  const low = memoryIsLow(memory, settings);
  // Low memory is said in words as well as in color.
  $('memory-label').textContent = low ? copy.memoryLow : copy.memoryLabel;
  $('memory-label').className = low ? 'warn small' : 'muted small';
  if (memory) {
    const percent = freePercent(memory);
    $('memory').value = percent;
    $('memory').setAttribute('aria-label', copy.memoryFree(percent));
    $('memory-value').textContent = `${percent}%`;
    $('memory').low = ratioToPercent(settings.pressureRatio);
  }
  $('rule').textContent = enabled ? copy.rule(idleMinutesNow(settings, low)) : copy.ruleOff;
}

async function render() {
  const local = await browser.storage.local.get([ENABLED_KEY, SETTINGS_KEY, STATS_KEY]);
  const enabled = local[ENABLED_KEY] ?? true;
  const settings = withDefaults(local[SETTINGS_KEY]);
  const tabs = (await browser.tabs.query({})).filter((t) => isAsleep(t) || isWebUrl(t.url || t.pendingUrl));
  const [current] = await browser.tabs.query({ active: true, currentWindow: true });

  $('name').textContent = copy.name;
  $('enabled').checked = enabled;
  $('enabled').setAttribute('aria-label', copy.switchLabel);
  $('status').textContent = enabled ? copy.statusOn : copy.statusOff;

  $('sleeping-count').textContent = tabs.filter(isAsleep).length;
  $('sleeping-label').textContent = copy.sleeping;
  $('open-count').textContent = tabs.filter((t) => !isAsleep(t)).length;
  $('open-label').textContent = copy.open;
  const stats = local[STATS_KEY];
  $('today').textContent = copy.sleptToday(stats?.day === dayOf(new Date()) ? stats.slept : 0);
  await renderMemory(settings, enabled);

  const web = current && isWebUrl(current.url);
  // The switch's visible label names the site, so it also names the switch for a screen reader.
  $('site').textContent = web ? copy.keepSiteAwake(normalizeSite(current.url)) : copy.notWebPage;
  $('site').className = web ? 'site' : 'muted';
  $('keep').hidden = !web;
  $('keep').checked = Boolean(web && keepsAwake(current.url, settings));
  const withFacts = await loadFacts([current], settings);
  const reason = web ? reasonToStayAwake({ ...withFacts(current), active: false, status: 'complete' }, settings) : null;
  $('kept').textContent = copy.keptBecause[reason] ?? '';
  $('kept').hidden = !copy.keptBecause[reason];

  const { [STATE_KEY]: state } = await browser.storage.session.get(STATE_KEY);
  // A group with no name cannot be chosen, and names are readable only once the person allowed it.
  // A tab outside every group has the ID -1, which the browser refuses to look up.
  const group = current?.groupId >= 0 ? await browser.tabGroups()?.get(current.groupId).catch(() => undefined) : undefined;
  const { groupKept } = withFacts(current);
  $('group-row').hidden = !group?.title;
  $('group').textContent = group?.title ? copy.keepGroupAwake(groupName(group.title)) : '';
  $('keep-group').checked = groupKept;

  $('playing-row').hidden = !(web && enabled && settings.onePlayerPerSite);
  $('playing-label').textContent = copy.keepPlaying;
  $('playing-help').textContent = copy.keepPlayingHelp;
  $('playing').checked = Boolean(current && state?.keepPlaying?.includes(current.id));

  $('sleep-this').textContent = confirmTimer ? copy.sleepThisTabConfirm : copy.sleepThisTab;
  $('sleep-this').hidden = !web || groupKept;
  $('sleep-now').disabled = false;
  $('settings').textContent = copy.settings;
  $('settings').title = copy.opensInNewTab;
  $('settings').setAttribute('aria-description', copy.opensInNewTab);
  view = { settings, current, enabled, group, state };
}

await render();
setInterval(() => renderMemory(view.settings, view.enabled), MEMORY_REFRESH_MS);

$('enabled').addEventListener('change', async (event) => {
  await browser.storage.local.set({ [ENABLED_KEY]: event.target.checked });
  await render();
});

$('keep').addEventListener('change', async (event) => {
  const { settings, current } = view;
  // Unchecking removes every list entry that covers this site, such as "slack.com" for "app.slack.com".
  const list = settings.keepAwake.filter((site) => !keepsAwake(current.url, { keepAwake: [site] }));
  if (event.target.checked) list.push(normalizeSite(current.url));
  await browser.storage.local.set({ [SETTINGS_KEY]: { ...settings, keepAwake: list } });
  await render();
});

$('keep-group').addEventListener('change', async (event) => {
  const { settings, group, state } = view;
  // Unchecking removes every name that covers this group, such as "Claude" for "Claude (MCP)".
  const titles = groupTitles(group, state);
  const names = settings.keepAwakeGroups.filter((name) => !titles.some((title) => groupMatches(title, name)));
  if (event.target.checked) names.push(groupName(group.title));
  await browser.storage.local.set({ [SETTINGS_KEY]: { ...settings, keepAwakeGroups: names } });
  await render();
});

$('playing').addEventListener('change', async (event) => {
  await browser.runtime.sendMessage({ type: globalThis.MESSAGES.keepPlaying, tabId: view.current.id, keep: event.target.checked });
  await render();
});

$('sleep-now').addEventListener('click', async () => {
  $('sleep-now').disabled = true;
  const { count } = await browser.runtime.sendMessage({ type: globalThis.MESSAGES.sleepNow });
  await render();
  notify($('result'), copy.sleptNow(count));
});

$('sleep-this').addEventListener('click', async () => {
  if (!confirmTimer) {
    $('sleep-this').textContent = copy.sleepThisTabConfirm;
    confirmTimer = setTimeout(() => {
      confirmTimer = undefined;
      $('sleep-this').textContent = copy.sleepThisTab;
    }, CONFIRM_WINDOW_MS);
    return;
  }
  clearTimeout(confirmTimer);
  await browser.runtime.sendMessage({ type: globalThis.MESSAGES.sleepThisTab });
  window.close();
});

$('settings').addEventListener('click', () => browser.runtime.openOptionsPage());

// Text that does not change while the popup is open.
for (const [id, text] of Object.entries({
  'sleep-now': copy.sleepNow,
  'copy-tabs': copy.copyTabs,
  'find-duplicates': copy.findDuplicates,
  'bookmark-tabs': copy.bookmarkTabs,
  'duplicates-title': copy.findDuplicates,
  'bookmarks-title': copy.bookmarkTabs,
  'folder-label': copy.folderLabel,
  'bookmarks-all-label': copy.selectAll,
  'duplicates-cancel': copy.cancel,
  'bookmarks-cancel': copy.cancel,
})) $(id).textContent = text;
for (const id of ['duplicates-back', 'bookmarks-back']) $(id).setAttribute('aria-label', copy.back);
$('actions').setAttribute('aria-label', copy.actions);

// The tools for the tabs of this window open a view of their own, as a submenu does, and come
// back to the main view with their result. Reading a tab's title and URL never wakes a sleeping tab.
const windowTabs = async () => {
  const { [STATE_KEY]: state } = await browser.storage.session.get(STATE_KEY);
  return withQueuedUrls(await browser.tabs.query({ currentWindow: true }), state);
};

// Focus moves to the back button of a tool view, and back to the row that opened it.
// The focus ring shows only when the person uses the keyboard, as everywhere else.
let opener;
let byKeyboard = false;
document.addEventListener('keydown', () => { byKeyboard = true; });
document.addEventListener('pointerdown', () => { byKeyboard = false; });
function showView(id, result = '') {
  if (id !== 'main-view') opener = document.activeElement;
  for (const view of document.querySelectorAll('.view')) view.hidden = view.id !== id;
  notify($('result'), result);
  (id === 'main-view' ? opener : $(id).querySelector('.back'))?.focus({ focusVisible: byKeyboard });
}

// One row with a checkbox for a tab: its clean title, and below it the address or why it is kept.
function tabChoice(tab, checked, note) {
  const item = document.createElement('li');
  item.className = 'choice';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = `tab-${tab.id}`;
  box.value = String(tab.id);
  box.checked = checked;
  const label = document.createElement('label');
  label.htmlFor = box.id;
  label.className = 'row-text';
  const title = document.createElement('span');
  title.textContent = cleanTitle(tab);
  const detail = document.createElement('span');
  detail.className = 'muted small address';
  detail.textContent = note;
  detail.title = note;
  label.append(title, detail);
  item.append(box, label);
  return item;
}

const checkedIds = (view) => [...$(view).querySelectorAll('.picker input:checked')].map((box) => Number(box.value));

// The confirming button names its result, with the number of checked tabs, and waits for one.
function countOnButton(view, button, label) {
  const update = () => {
    const n = checkedIds(view).length;
    $(button).textContent = label(n);
    $(button).disabled = n === 0;
  };
  $(view).onchange = update;
  update();
}

$('copy-tabs').addEventListener('click', async () => {
  const tabs = webTabs(await windowTabs());
  try {
    await navigator.clipboard.writeText(toMarkdown(tabs));
    notify($('result'), copy.copiedTabs(tabs.length));
  } catch {
    notify($('result'), copy.copyFailed);
  }
});

$('find-duplicates').addEventListener('click', async () => {
  const tabs = await windowTabs();
  const withFacts = await loadFacts(tabs, view.settings);
  const groups = findDuplicates(tabs.map(withFacts));
  if (groups.length === 0) {
    notify($('result'), copy.noDuplicates);
    return;
  }
  $('duplicates-intro').textContent = copy.duplicatesIntro(groups.reduce((n, group) => n + group.close.length, 0));
  $('duplicates-groups').replaceChildren(...groups.map(({ keep, close }) => {
    const card = document.createElement('ul');
    card.className = 'card rows picker';
    const kept = document.createElement('li');
    kept.className = 'choice kept';
    const text = document.createElement('span');
    text.className = 'row-text';
    const title = document.createElement('span');
    title.textContent = cleanTitle(keep);
    const address = document.createElement('span');
    address.className = 'muted small address';
    address.textContent = keep.url;
    address.title = keep.url;
    text.append(title, address);
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = copy.staysOpen;
    kept.append(text, badge);
    card.append(kept, ...close.map(({ tab, checked }) => tabChoice(tab, checked, checked ? tab.url : copy.protectedTab[tab.audible ? 'audible' : 'unsavedText'])));
    return card;
  }));
  countOnButton('duplicates-view', 'duplicates-close', copy.closeTabs);
  showView('duplicates-view');
});

$('duplicates-view').addEventListener('submit', async (event) => {
  event.preventDefault();
  const ids = checkedIds('duplicates-view');
  if (ids.length === 0) return;
  await browser.tabs.remove(ids);
  await render();
  showView('main-view', copy.closedTabs(ids.length));
});

$('bookmark-tabs').addEventListener('click', async () => {
  const tabs = webTabs(await windowTabs());
  if (tabs.length === 0) {
    notify($('result'), copy.noWebTabs);
    return;
  }
  const folders = bookmarkFolders(await browser.bookmarks.getTree());
  $('folder').replaceChildren(...folders.map((folder) => new Option(folder.name, folder.id)));
  $('bookmarks-list').replaceChildren(...tabs.map((tab) => tabChoice(tab, true, tab.url)));
  $('bookmarks-all').checked = true;
  countOnButton('bookmarks-view', 'bookmarks-save', copy.saveBookmarks);
  showView('bookmarks-view');
});

// "Select all" checks or unchecks every tab, and shows a mixed state when only some are checked.
$('bookmarks-all').addEventListener('change', (event) => {
  for (const box of $('bookmarks-list').querySelectorAll('input')) box.checked = event.target.checked;
});
$('bookmarks-list').addEventListener('change', () => {
  const boxes = [...$('bookmarks-list').querySelectorAll('input')];
  const checked = boxes.filter((box) => box.checked).length;
  $('bookmarks-all').checked = checked === boxes.length;
  $('bookmarks-all').indeterminate = checked > 0 && checked < boxes.length;
});

$('bookmarks-view').addEventListener('submit', async (event) => {
  event.preventDefault();
  const ids = new Set(checkedIds('bookmarks-view'));
  const chosen = webTabs(await windowTabs()).filter((tab) => ids.has(tab.id));
  if (chosen.length === 0) return;
  const folder = $('folder').selectedOptions[0];
  for (const tab of chosen) await browser.bookmarks.create(bookmarkFor(tab, folder.value));
  showView('main-view', copy.savedBookmarks(chosen.length, folder.textContent));
});

for (const id of ['duplicates-back', 'duplicates-cancel', 'bookmarks-back', 'bookmarks-cancel']) {
  $(id).addEventListener('click', () => showView('main-view'));
}
// Escape goes back from a tool view, as it closes a submenu.
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && $('main-view').hidden) {
    event.preventDefault();
    showView('main-view');
  }
});
