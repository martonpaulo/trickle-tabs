import * as browser from './browser/api.js';
import { copy } from './copy.js';
import { $, notify } from './dom.js';
import { DEFAULT_KEEP_AWAKE, SETTINGS_KEY, normalizeSite, ratioToPercent, withDefaults } from './rules.js';
import { withReportFields } from './report-link.js';

const IDLE_CHOICES = [5, 10, 15, 30, 60, 120, null];
const LOW_CHOICES = [1, 2, 3, 5, 10, null];
const MAX_AWAKE_CHOICES = [4, 6, 8, 12, 16, 24, null];

let settings = withDefaults((await browser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY]);

async function save(next) {
  settings = next;
  await browser.storage.local.set({ [SETTINGS_KEY]: settings });
  notify($('saved'), copy.saved);
  render();
}

// "never" stands for null, the value that turns a limit off.
const NONE = 'never';
const valueOf = (option) => (option === NONE ? null : Number(option));

function fillSelect(select, choices, value, label, noneLabel) {
  select.replaceChildren(...choices.map((choice) => {
    const option = new Option(choice === null ? noneLabel : label(choice), choice === null ? NONE : String(choice));
    option.selected = choice === value;
    return option;
  }));
}

function render() {
  fillSelect($('idle'), IDLE_CHOICES, settings.idleMinutes, copy.minutes, copy.never);
  fillSelect($('idle-low'), LOW_CHOICES, settings.pressureIdleMinutes, copy.minutes, copy.never);
  fillSelect($('max-awake'), MAX_AWAKE_CHOICES, settings.maxAwakeTabs, copy.tabs, copy.noLimit);
  $('one-player').checked = settings.onePlayerPerSite;
  $('sites').replaceChildren(...settings.keepAwake.map((site) => {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = site;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'link remove';
    remove.textContent = copy.remove;
    remove.setAttribute('aria-label', copy.removeSite(site));
    remove.addEventListener('click', () => save({ ...settings, keepAwake: settings.keepAwake.filter((s) => s !== site) }));
    item.append(name, remove);
    return item;
  }));
  $('sites').hidden = settings.keepAwake.length === 0;
  $('empty').textContent = copy.emptyList;
  $('empty').hidden = settings.keepAwake.length > 0;
  // The default sites can be added back only when one of them is missing.
  $('restore').hidden = DEFAULT_KEEP_AWAKE.every((site) => settings.keepAwake.includes(site));
}

$('idle').addEventListener('change', (e) => save({ ...settings, idleMinutes: valueOf(e.target.value) }));
$('idle-low').addEventListener('change', (e) => save({ ...settings, pressureIdleMinutes: valueOf(e.target.value) }));
$('max-awake').addEventListener('change', (e) => save({ ...settings, maxAwakeTabs: valueOf(e.target.value) }));
$('one-player').addEventListener('change', (e) => save({ ...settings, onePlayerPerSite: e.target.checked }));
// An error shows beside the field, and the field is marked invalid until the text changes.
function showError(text) {
  $('error').textContent = text;
  $('add-input').setAttribute('aria-invalid', String(Boolean(text)));
}
$('add-input').addEventListener('input', () => showError(''));
$('add-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const site = normalizeSite($('add-input').value);
  if (!site || !site.includes('.') && site !== 'localhost') {
    showError(copy.invalidSite);
    return;
  }
  if (settings.keepAwake.includes(site)) {
    showError(copy.duplicateSite);
    return;
  }
  $('add-input').value = '';
  $('add-dialog').close();
  save({ ...settings, keepAwake: [...settings.keepAwake, site] });
});
$('open-add').addEventListener('click', () => {
  $('add-input').value = '';
  showError('');
  $('add-dialog').showModal();
});
$('add-cancel').addEventListener('click', () => $('add-dialog').close());
$('restore').addEventListener('click', () => save({ ...settings, keepAwake: [...new Set([...settings.keepAwake, ...DEFAULT_KEEP_AWAKE])] }));

// One section shows at a time; the URL hash names it, so a reload or a link opens the same one.
const SECTIONS = ['sleep', 'sound-and-video', 'always-awake', 'about'];
function showSection() {
  const current = SECTIONS.includes(location.hash.slice(1)) ? location.hash.slice(1) : SECTIONS[0];
  for (const id of SECTIONS) $(id).hidden = id !== current;
  for (const link of $('nav').querySelectorAll('a')) {
    if (link.hash === `#${current}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', showSection);

$('title').textContent = copy.settingsTitle;
$('nav').setAttribute('aria-label', copy.settingsNav);
$('nav-sleep').textContent = copy.sleepSection;
$('nav-player').textContent = copy.playerSection;
$('nav-awake').textContent = copy.awakeSection;
$('nav-about').textContent = copy.aboutSection;
$('about-section').textContent = copy.aboutSection;
$('about-name').textContent = copy.name;
const { version } = browser.runtime.getManifest();
$('about-version').textContent = copy.aboutVersion(version);
$('about-report').href = withReportFields($('about-report').href, { version, system: navigator.userAgent });
$('about-author-text').textContent = copy.aboutMadeBy;
$('about-author-link').textContent = copy.aboutAuthor;
$('about-author-link').setAttribute('aria-label', copy.aboutAuthorLabel);
$('about-license').textContent = copy.aboutLicense;
$('about-license').setAttribute('aria-label', copy.aboutLicenseLabel);
$('about-notice').textContent = copy.aboutNotice;
for (const id of ['site', 'source', 'report']) {
  $(`about-${id}`).textContent = copy[`about${id[0].toUpperCase()}${id.slice(1)}`];
  $(`about-${id}`).setAttribute('aria-label', copy[`about${id[0].toUpperCase()}${id.slice(1)}Label`]);
}
$('intro').textContent = copy.settingsIntro;
$('sleep-section').textContent = copy.sleepSection;
$('idle-label').textContent = copy.idleNormal;
$('idle-low-label').textContent = copy.idleLow(ratioToPercent(settings.pressureRatio));
$('max-awake-label').textContent = copy.maxAwake;
$('max-awake-help').textContent = copy.maxAwakeHelp;
$('player-section').textContent = copy.playerSection;
$('one-player-label').textContent = copy.onePlayer;
$('one-player-help').textContent = copy.onePlayerHelp;
$('awake-section').textContent = copy.awakeSection;
$('awake-help').textContent = copy.awakeHelp;
$('open-add').textContent = copy.openAddSite;
$('add-title').textContent = copy.addSiteTitle;
$('add-label').textContent = copy.addSiteLabel;
$('add-input').placeholder = copy.addSitePlaceholder;
$('add-hint').textContent = copy.addSiteHint;
$('add-cancel').textContent = copy.cancel;
$('add').textContent = copy.addSite;
$('restore').textContent = copy.restoreDefaults;
showSection();
render();
