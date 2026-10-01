import { copy } from './copy.js';
import {
  ENABLED_KEY, SETTINGS_KEY, hostOf, idleMinutesNow, keepsAwake, memoryIsLow, normalizeSite, reasonToStayAwake, withDefaults,
} from './rules.js';

const $ = (id) => document.getElementById(id);
const isWeb = (url) => /^https?:/.test(url ?? '');

async function render() {
  const local = await chrome.storage.local.get([ENABLED_KEY, SETTINGS_KEY]);
  const enabled = local[ENABLED_KEY] ?? true;
  const settings = withDefaults(local[SETTINGS_KEY]);
  const tabs = (await chrome.tabs.query({})).filter((t) => isWeb(t.url || t.pendingUrl) || t.discarded);
  const memory = await chrome.system.memory.getInfo().catch(() => undefined);
  const low = memoryIsLow(memory, settings);
  const [current] = await chrome.tabs.query({ active: true, currentWindow: true });

  $('enabled').checked = enabled;
  $('enabled-text').textContent = enabled ? copy.on : copy.off;
  $('enabled').setAttribute('aria-label', copy.toggleLabel);
  $('sleeping').textContent = copy.sleeping(tabs.filter((t) => t.discarded).length);
  $('awake').textContent = copy.awake(tabs.filter((t) => !t.discarded).length);
  if (memory) {
    const percent = Math.round((memory.availableCapacity / memory.capacity) * 100);
    $('memory').textContent = low ? copy.memoryLow(percent) : copy.memory(percent);
    $('memory').className = low ? 'warn' : 'muted';
  }
  $('rule').textContent = enabled ? copy.idleRule(idleMinutesNow(settings, low)) : copy.offRule;

  $('site-title').textContent = copy.thisSite;
  $('keep-text').textContent = copy.keepAwake;
  const web = current && isWeb(current.url);
  $('site').textContent = web ? hostOf(current.url).replace(/^www\./, '') : copy.notWebPage;
  $('keep-label').hidden = !web;
  $('keep').checked = Boolean(web && keepsAwake(current.url, settings));
  const reason = web ? reasonToStayAwake({ ...current, active: false, status: 'complete' }, settings) : null;
  $('kept').textContent = copy.keptBecause[reason] ?? '';

  $('sleep-now').textContent = copy.sleepNow;
  $('settings').textContent = copy.settings;
  return { settings, current };
}

let view = await render();

$('enabled').addEventListener('change', async (event) => {
  await chrome.storage.local.set({ [ENABLED_KEY]: event.target.checked });
  view = await render();
});

$('keep').addEventListener('change', async (event) => {
  const site = normalizeSite(hostOf(view.current.url));
  const list = view.settings.keepAwake.filter((s) => s !== site && !(event.target.checked === false && keepsAwake(view.current.url, { keepAwake: [s] })));
  if (event.target.checked) list.push(site);
  await chrome.storage.local.set({ [SETTINGS_KEY]: { ...view.settings, keepAwake: list } });
  view = await render();
});

$('sleep-now').addEventListener('click', async () => {
  const { count } = await chrome.runtime.sendMessage({ type: 'sleep-now' });
  $('status').textContent = copy.sleptNow(count);
  view = await render();
});

$('settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
