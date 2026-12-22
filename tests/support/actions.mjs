// Actions a person performs in the test browser.

// The key that opens a link in a background tab: Cmd on macOS, Ctrl elsewhere. On Linux a click with
// the other key opens the link in the same tab, so the next link is gone. Values of the DevTools Protocol.
const BACKGROUND_KEY = process.platform === 'darwin' ? 4 : 2;

// Opens the start page's first `count` links in background tabs, the way a person does, once it shows them.
export async function openInBackground(browser, page, patience, count) {
  await patience.until(() => browser.evaluate(page, `Boolean(document.getElementById('l${count}'))`), 'the start page to show its links');
  for (let i = 1; i <= count; i++) {
    const box = JSON.parse(await browser.evaluate(page, `JSON.stringify(document.getElementById('l${i}').getBoundingClientRect())`));
    for (const type of ['mousePressed', 'mouseReleased']) {
      await browser.send('Input.dispatchMouseEvent', {
        type, x: box.x + box.width / 2, y: box.y + box.height / 2, button: 'left', clickCount: 1, modifiers: BACKGROUND_KEY,
      }, page);
    }
  }
}

// Every tab, in tab strip order.
export const tabQuery = 'chrome.tabs.query({}).then((ts) => ts.sort((a, b) => a.index - b.index).map((t) => ({ id: t.id, index: t.index, active: t.active, discarded: t.discarded, status: t.status, title: t.title, url: t.url, icon: t.favIconUrl ?? "" })))';

// True once the popup can take a click. popup.js renders with a top-level await and only then adds
// its listeners, so a button in the HTML exists before it works; the settings button's label is the
// last thing the first render writes, and the listeners follow it in the same task. While the page
// is still parsing, the button does not exist yet: that counts as not ready, never as a label.
export const popupReady = "location.protocol === 'chrome-extension:' && (document.getElementById('settings')?.textContent ?? '') !== ''";

// Writes the settings as the settings page does, and returns once the worker applies them. The
// worker reads them in its storage listener, after its own start, so the write's reply can come
// first; a step that relies on the new settings waits for this.
export async function applySettings(browser, worker, patience, settings) {
  const json = JSON.stringify(settings);
  await browser.evaluate(worker, `chrome.storage.local.set({ 'trickle-tabs.settings': ${json} }).then(() => true)`);
  await patience.until(() => browser.evaluate(worker, `(() => {
    const want = ${json};
    const now = globalThis.trickleTabs.settings();
    return Object.keys(want).every((key) => JSON.stringify(now[key]) === JSON.stringify(want[key]));
  })()`), 'the extension worker to apply the new settings');
}
