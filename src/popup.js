import { copy } from './copy.js';
import {
  ENABLED_KEY, SETTINGS_KEY, hostOf, idleMinutesNow, keepsAwake, memoryIsLow, normalizeSite, reasonToStayAwake, withDefaults,
} from './rules.js';

const $ = (id) => document.getElementById(id);
const isWeb = (url) => /^https?:/.test(url ?? '');
let view;

async function render() {
  const local = await chrome.storage.local.get([ENABLED_KEY, SETTINGS_KEY]);
  const enabled = local[ENABLED_KEY] ?? true;
  const settings = withDefaults(local[SETTINGS_KEY]);
  const tabs = (await chrome.tabs.query({})).filter((t) => t.discarded || isWeb(t.url || t.pendingUrl));
  const memory = await chrome.system.memory.getInfo().catch(() => undefined);
  const low = memoryIsLow(memory, settings);
  const [current] = await chrome.tabs.query({ active: true, currentWindow: true });

  $('name').textContent = copy.name;
  $('enabled').checked = enabled;
  $('enabled').setAttribute('aria-label', copy.switchLabel);
  $('status').textContent = enabled ? copy.statusOn : copy.statusOff;

  $('sleeping-count').textContent = tabs.filter((t) => t.discarded).length;
  $('sleeping-label').textContent = copy.sleeping;
  $('open-count').textContent = tabs.filter((t) => !t.discarded).length;
  $('open-label').textContent = copy.open;
  $('memory-label').textContent = copy.memoryLabel;
  if (memory) {
    const percent = Math.round((memory.availableCapacity / memory.capacity) * 100);
    $('memory').value = percent;
    $('memory').setAttribute('aria-label', copy.memoryFree(percent));
    $('memory-value').textContent = low ? copy.memoryLow(percent) : copy.memoryFree(percent);
    $('memory-value').className = low ? 'warn' : 'muted';
  }
  $('rule').textContent = enabled ? copy.rule(idleMinutesNow(settings, low)) : copy.ruleOff;

  const web = current && isWeb(current.url);
  $('site').textContent = web ? hostOf(current.url).replace(/^www\./, '') : copy.notWebPage;
  $('site').className = web ? 'site' : 'muted';
  $('keep-row').hidden = !web;
  $('keep-text').textContent = copy.neverSleep;
  $('keep').checked = Boolean(web && keepsAwake(current.url, settings));
  const reason = web ? reasonToStayAwake({ ...current, active: false, status: 'complete' }, settings) : null;
  $('kept').textContent = copy.keptBecause[reason] ?? '';
  $('kept').hidden = !copy.keptBecause[reason];

  $('sleep-now').textContent = copy.sleepNow;
  $('sleep-now').disabled = false;
  $('settings').textContent = copy.settings;
  view = { settings, current };
}

await render();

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

$('sleep-now').addEventListener('click', async () => {
  $('sleep-now').disabled = true;
  const { count } = await chrome.runtime.sendMessage({ type: 'sleep-now' });
  await render();
  $('result').textContent = copy.sleptNow(count);
});

$('settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
