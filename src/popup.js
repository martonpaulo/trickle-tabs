import './messages.js';
import { copy } from './copy.js';
import { $ } from './dom.js';
import { loadFacts } from './facts.js';
import {
  ENABLED_KEY, SETTINGS_KEY, STATE_KEY, STATS_KEY, dayOf, freePercent, idleMinutesNow, isAsleep, isWebUrl, keepsAwake, memoryIsLow, normalizeSite,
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
  const memory = await chrome.system.memory.getInfo().catch(() => undefined);
  const low = memoryIsLow(memory, settings);
  $('memory-label').textContent = copy.memoryLabel;
  if (memory) {
    const percent = freePercent(memory);
    $('memory').value = percent;
    $('memory').setAttribute('aria-label', copy.memoryFree(percent));
    $('memory-value').textContent = low ? copy.memoryLow(percent) : copy.memoryFree(percent);
    $('memory-value').className = low ? 'warn' : 'muted';
    $('memory').low = ratioToPercent(settings.pressureRatio);
  }
  $('rule').textContent = enabled ? copy.rule(idleMinutesNow(settings, low)) : copy.ruleOff;
}

async function render() {
  const local = await chrome.storage.local.get([ENABLED_KEY, SETTINGS_KEY, STATS_KEY]);
  const enabled = local[ENABLED_KEY] ?? true;
  const settings = withDefaults(local[SETTINGS_KEY]);
  const tabs = (await chrome.tabs.query({})).filter((t) => isAsleep(t) || isWebUrl(t.url || t.pendingUrl));
  const [current] = await chrome.tabs.query({ active: true, currentWindow: true });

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
  $('site').textContent = web ? normalizeSite(current.url) : copy.notWebPage;
  $('site').className = web ? 'site' : 'muted';
  $('keep').hidden = !web;
  $('keep').setAttribute('aria-label', copy.neverSleep);
  $('keep-text').textContent = web ? copy.neverSleep : '';
  $('keep').checked = Boolean(web && keepsAwake(current.url, settings));
  const withFacts = await loadFacts([current]);
  const reason = web ? reasonToStayAwake({ ...withFacts(current), active: false, status: 'complete' }, settings) : null;
  $('kept').textContent = copy.keptBecause[reason] ?? '';
  $('kept').hidden = !copy.keptBecause[reason];

  const { [STATE_KEY]: state } = await chrome.storage.session.get(STATE_KEY);
  $('playing-row').hidden = !(web && enabled && settings.onePlayerPerSite);
  $('playing-label').textContent = copy.keepPlaying;
  $('playing-help').textContent = copy.keepPlayingHelp;
  $('playing').checked = Boolean(current && state?.keepPlaying?.includes(current.id));

  $('sleep-this').textContent = confirmTimer ? copy.sleepThisTabConfirm : copy.sleepThisTab;
  $('sleep-this').hidden = !web;
  $('sleep-now').textContent = copy.sleepNow;
  $('sleep-now').disabled = false;
  $('settings').textContent = copy.settings;
  view = { settings, current, enabled };
}

await render();
setInterval(() => renderMemory(view.settings, view.enabled), MEMORY_REFRESH_MS);

$('enabled').addEventListener('change', async (event) => {
  await chrome.storage.local.set({ [ENABLED_KEY]: event.target.checked });
  await render();
});

$('keep').addEventListener('change', async (event) => {
  const { settings, current } = view;
  // Unchecking removes every list entry that covers this site, such as "slack.com" for "app.slack.com".
  const list = settings.keepAwake.filter((site) => !keepsAwake(current.url, { keepAwake: [site] }));
  if (event.target.checked) list.push(normalizeSite(current.url));
  await chrome.storage.local.set({ [SETTINGS_KEY]: { ...settings, keepAwake: list } });
  await render();
});

$('playing').addEventListener('change', async (event) => {
  await chrome.runtime.sendMessage({ type: globalThis.MESSAGES.keepPlaying, tabId: view.current.id, keep: event.target.checked });
  await render();
});

$('sleep-now').addEventListener('click', async () => {
  $('sleep-now').disabled = true;
  const { count } = await chrome.runtime.sendMessage({ type: globalThis.MESSAGES.sleepNow });
  await render();
  $('result').textContent = copy.sleptNow(count);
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
  await chrome.runtime.sendMessage({ type: globalThis.MESSAGES.sleepThisTab });
  window.close();
});

$('settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
