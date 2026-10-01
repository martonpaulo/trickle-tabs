import { copy } from './copy.js';
import { $ } from './dom.js';
import { DEFAULT_KEEP_AWAKE, SETTINGS_KEY, normalizeSite, ratioToPercent, withDefaults } from './rules.js';

const IDLE_CHOICES = [5, 10, 15, 30, 60, 120, null];
const LOW_CHOICES = [1, 2, 3, 5, 10, null];

let settings = withDefaults((await chrome.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY]);

async function save(next) {
  settings = next;
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
  $('saved').textContent = copy.saved;
  render();
}

function fillSelect(select, choices, value) {
  select.replaceChildren(...choices.map((minutes) => {
    const option = new Option(minutes === null ? copy.never : copy.minutes(minutes), minutes === null ? 'never' : String(minutes));
    option.selected = minutes === value;
    return option;
  }));
}

function render() {
  fillSelect($('idle'), IDLE_CHOICES, settings.idleMinutes);
  fillSelect($('idle-low'), LOW_CHOICES, settings.pressureIdleMinutes);
  $('sites').replaceChildren(...settings.keepAwake.map((site) => {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = site;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'link';
    remove.textContent = copy.remove;
    remove.setAttribute('aria-label', copy.removeSite(site));
    remove.addEventListener('click', () => save({ ...settings, keepAwake: settings.keepAwake.filter((s) => s !== site) }));
    item.append(name, remove);
    return item;
  }));
  $('sites').hidden = settings.keepAwake.length === 0;
  $('empty').textContent = copy.emptyList;
  $('empty').hidden = settings.keepAwake.length > 0;
}

const minutesOf = (value) => (value === 'never' ? null : Number(value));
$('idle').addEventListener('change', (e) => save({ ...settings, idleMinutes: minutesOf(e.target.value) }));
$('idle-low').addEventListener('change', (e) => save({ ...settings, pressureIdleMinutes: minutesOf(e.target.value) }));
$('add-input').addEventListener('input', () => { $('error').textContent = ''; });
$('add-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const site = normalizeSite($('add-input').value);
  if (!site || !site.includes('.') && site !== 'localhost') {
    $('error').textContent = copy.invalidSite;
    return;
  }
  if (settings.keepAwake.includes(site)) {
    $('error').textContent = copy.duplicateSite;
    return;
  }
  $('add-input').value = '';
  save({ ...settings, keepAwake: [...settings.keepAwake, site] });
});
$('restore').addEventListener('click', () => save({ ...settings, keepAwake: [...new Set([...settings.keepAwake, ...DEFAULT_KEEP_AWAKE])] }));

$('title').textContent = copy.settingsTitle;
$('intro').textContent = copy.settingsIntro;
$('sleep-section').textContent = copy.sleepSection;
$('idle-label').textContent = copy.idleNormal;
$('idle-low-label').textContent = copy.idleLow(ratioToPercent(settings.pressureRatio));
$('awake-section').textContent = copy.awakeSection;
$('awake-help').textContent = copy.awakeHelp;
$('add-input').placeholder = copy.addSitePlaceholder;
$('add-input').setAttribute('aria-label', copy.addSiteLabel);
$('add').textContent = copy.addSite;
$('restore').textContent = copy.restoreDefaults;
render();
