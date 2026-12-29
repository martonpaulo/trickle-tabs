// Makes the Chrome Web Store images in design/chrome-web-store/: five screenshots of 1280x800 and two
// promotional tiles. The popup and the settings page are the real ones, in a headless Brave with a
// temporary profile and invented sites. The settings and popup use the system font, so make all the pictures on one computer: node scripts/store-images.mjs
import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from '../tests/support/browser.mjs';
import { createPatience } from '../tests/support/patience.mjs';

const root = new URL('../', import.meta.url);
const folder = new URL('design/chrome-web-store/', root);
const SCREENSHOT = { width: 1280, height: 800 };
const SMALL_TILE = { width: 440, height: 280 };
const SMALL_NAME = 48; // the size of the name, in pixels
const MARQUEE = { width: 1400, height: 560 };
const MARQUEE_NAME = 120;
const POPUP = { width: 360, height: 600 }; // the tallest popup a browser shows
const MOON = '#E8A23A'; // the color of design/icon.svg
const SLEEPING_MOON = '#FFD68C';
const START_URL = 'http://home.example/';
const HTTP_OK = 200;
const PORT = 9392;
const PREVIEWS_LIMIT_MS = 60000; // the tabs load two at a time, each waiting two seconds for its icon
const POPUP_SCALE = 1.12;
const SETTINGS_SCALE = 1.25;
const SLEPT_TODAY = 31;
const FREE_SHARE = 0.62;
const GROUPS = ['Claude', 'Travel'];

const PAGES = [
  ['kitchen.example', 'Lentil soup with lemon'], ['kitchen.example', 'Bread for beginners'], ['kitchen.example', 'Ten quick lunches'],
  ['travel.example', 'Three days in the mountains'], ['travel.example', 'Night trains, explained'], ['travel.example', 'What to pack for rain'],
  ['garden.example', 'Tomatoes on a balcony'], ['garden.example', 'When to prune roses'],
  ['library.example', 'New books this month'], ['library.example', 'Reading room hours'],
  ['news.example', 'The week in science'], ['news.example', 'City opens a new park'],
].map(([host, title], index) => ({ title, url: `http://${host}/${index}` }));
const DUPLICATES = ['?utm_source=mail', '?utm_source=chat'].map((query, index) => ({ ...PAGES[index], url: PAGES[index].url + query }));

const moon = (color) => `<svg viewBox="0 0 128 128"><mask id="m"><rect width="128" height="128" fill="#fff"/><circle cx="86" cy="42" r="42" fill="#000"/></mask><circle cx="60" cy="68" r="52" fill="${color}" mask="url(#m)"/></svg>`;

const site = createServer((request, response) => {
  const page = PAGES[Number(request.url.match(/^[/](\d+)/)?.[1])];
  response.writeHead(HTTP_OK, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(`<title>${page?.title ?? 'Morning reading'}</title><link rel="icon" href="data:,"><p>${page?.title ?? 'Morning reading'}</p>`);
});
await new Promise((resolve) => { site.listen(0, '127.0.0.1', resolve); });
const origin = `127.0.0.1:${site.address().port}`;

const patience = createPatience();
const browser = await patience.measure(() => launch({
  extensionDir: fileURLToPath(new URL('src/', root)), startUrl: START_URL, port: PORT, extraArgs: [`--host-resolver-rules=MAP *.example ${origin}`],
}));

async function openPage(url, { before, size, scale }) {
  const { result } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const page = (await browser.send('Target.attachToTarget', { targetId: result.targetId, flatten: true })).result.sessionId;
  await browser.send('Page.enable', {}, page);
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] }, page);
  await browser.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: scale, mobile: false }, page);
  if (before) await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: before }, page);
  await browser.send('Page.navigate', { url }, page);
  await patience.until(() => browser.evaluate(page, `location.href.startsWith(${JSON.stringify(url)}) && document.readyState === 'complete' && document.fonts.ready.then(() => true)`), `${url} to load`);
  return { page, close: () => browser.send('Target.closeTarget', { targetId: result.targetId }) };
}

async function picture(page, clip) {
  // A switch can still be moving, and the address of a settings section scrolls the page to it.
  await browser.evaluate(page, 'document.getAnimations().forEach((animation) => animation.finish()); scrollTo(0, 0); true');
  const { result } = await browser.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }, page);
  return result.data;
}

const save = (name, data) => {
  writeFileSync(new URL(name, folder), Buffer.from(data, 'base64'));
  console.log(`design/chrome-web-store/${name}`);
};

async function framed(name, size, html) {
  const { page, close } = await openPage(new URL('frame.html', folder).href, { size, scale: 1 });
  await browser.evaluate(page, `document.body.innerHTML = ${JSON.stringify(html)}; Promise.all([document.fonts.load('700 60px Gabarito'), document.fonts.load('500 26px Figtree'), ...[...document.images].map((image) => image.decode())]).then(() => true)`);
  save(name, await picture(page));
  await close();
}

try {
  const worker = await browser.attach((target) => target.type === 'service_worker' && target.url.startsWith('chrome-extension://'), { timeoutMs: patience.budgets().limit });
  await patience.until(() => browser.evaluate(worker, "typeof chrome === 'object' && Boolean(chrome.storage && globalThis.trickleTabs)"), 'the extension to start');
  const extension = await browser.evaluate(worker, 'chrome.runtime.id');
  await browser.evaluate(worker, `Promise.all(${JSON.stringify([...PAGES, ...DUPLICATES])}.map(({ url }) => chrome.tabs.create({ url, active: false }))).then(() => true)`);
  const count = PAGES.length + DUPLICATES.length;
  await patience.until(() => browser.evaluate(worker, `chrome.tabs.query({}).then((tabs) => tabs.filter((tab) => tab.discarded && tab.title && tab.url.includes('.example/')).length === ${count})`), 'every tab to sleep with its title', { minLimitMs: PREVIEWS_LIMIT_MS });

  // The popup opens over a page in Brave. Here it is a tab of its own, so it is told which tab it is
  // over, and how much memory is free, which would differ on each computer.
  const over = `
    const query = chrome.tabs.query.bind(chrome.tabs);
    chrome.tabs.query = async (filter) => (filter.active ? [{ id: 0, index: 0, active: true, status: 'complete', title: ${JSON.stringify(PAGES[0].title)}, url: ${JSON.stringify(PAGES[0].url)} }] : query(filter));
    chrome.system.memory.getInfo = async () => ({ capacity: 100, availableCapacity: ${FREE_SHARE * 100} });`;
  const popup = async (button) => {
    const { page, close } = await openPage(`chrome-extension://${extension}/popup.html`, { before: over, size: POPUP, scale: 2 });
    await patience.until(() => browser.evaluate(page, "Boolean(document.getElementById('settings')?.textContent)"), 'the popup to be ready');
    await browser.evaluate(page, `import('./rules.js').then(({ STATS_KEY, dayOf }) => chrome.storage.local.set({ [STATS_KEY]: { day: dayOf(new Date()), slept: ${SLEPT_TODAY} } })).then(() => import('./copy.js')).then(({ copy }) => { document.getElementById('today').textContent = copy.sleptToday(${SLEPT_TODAY}); return true; })`);
    if (button) {
      await browser.evaluate(page, `document.getElementById('${button}').click(); true`, { userGesture: true });
      await patience.until(() => browser.evaluate(page, "document.getElementById('main-view').hidden"), 'the view to open');
    }
    const box = await browser.evaluate(page, '(({ width, height }) => ({ x: 0, y: 0, width, height }))(document.body.getBoundingClientRect())');
    const shown = { ...box, height: Math.min(box.height, POPUP.height) };
    const data = await picture(page, shown);
    await close();
    return `<img alt="" width="${Math.round(shown.width * POPUP_SCALE)}" height="${Math.round(shown.height * POPUP_SCALE)}" src="data:image/png;base64,${data}">`;
  };
  const shot = (title, text, image) => `<div class="shot"><div><h1>${title}</h1><p>${text}</p></div>${image}</div>`;
  const settings = async (name, section) => {
    const size = { width: SCREENSHOT.width / SETTINGS_SCALE, height: SCREENSHOT.height / SETTINGS_SCALE };
    const { page, close } = await openPage(`chrome-extension://${extension}/options.html#${section}`, { size, scale: SETTINGS_SCALE });
    await patience.until(() => browser.evaluate(page, "Boolean(document.getElementById('about-name')?.textContent)"), 'the settings to be ready');
    save(name, await picture(page));
    await close();
  };

  await framed('screenshot-1-popup.png', SCREENSHOT, shot('Open many tabs. Brave stays fast.', 'New background tabs show their title and icon, and load when you open them.', await popup()));
  await settings('screenshot-2-sleep.png', 'sleep');
  await framed('screenshot-3-duplicates.png', SCREENSHOT, shot('Close the tabs you opened twice.', 'It finds pages that are already open. You choose which tabs close.', await popup('find-duplicates')));
  await framed('screenshot-4-bookmarks.png', SCREENSHOT, shot('Save the tabs you want to keep.', 'Choose the tabs and the folder. No sleeping tab wakes up.', await popup('bookmark-tabs')));
  await browser.evaluate(worker, `chrome.storage.local.set({ 'trickle-tabs.settings': { keepAwakeGroups: ${JSON.stringify(GROUPS)} } }).then(() => true)`);
  await settings('screenshot-5-always-awake.png', 'always-awake');

  const tile = (name) => `<div class="tile" style="--name:${name}px"><h1 class="name">${moon(MOON)}<span>Trickle Tabs</span></h1>
    <div class="tabs"><div class="tab open"><svg viewBox="0 0 128 128"><circle cx="64" cy="64" r="52" fill="${MOON}"/></svg></div>${`<div class="tab">${moon(SLEEPING_MOON)}</div>`.repeat(4)}</div></div>`;
  await framed('tile-440x280.png', SMALL_TILE, tile(SMALL_NAME));
  await framed('tile-1400x560.png', MARQUEE, tile(MARQUEE_NAME));
} finally {
  await browser.close();
  site.close();
}
