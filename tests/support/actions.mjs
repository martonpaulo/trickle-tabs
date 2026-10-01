// Actions a person performs in the test browser.

// Cmd+clicks the links with these element IDs, the way a person opens background tabs.
export async function cmdClick(browser, page, ids) {
  for (const id of ids) {
    const box = JSON.parse(await browser.evaluate(page, `JSON.stringify(document.getElementById('${id}').getBoundingClientRect())`));
    for (const type of ['mousePressed', 'mouseReleased']) {
      await browser.send('Input.dispatchMouseEvent', {
        type, x: box.x + box.width / 2, y: box.y + box.height / 2, button: 'left', clickCount: 1, modifiers: 4,
      }, page);
    }
  }
}

// Every tab, in tab strip order.
export const tabQuery = 'chrome.tabs.query({}).then((ts) => ts.sort((a, b) => a.index - b.index).map((t) => ({ id: t.id, index: t.index, active: t.active, discarded: t.discarded, status: t.status, title: t.title, url: t.url, icon: t.favIconUrl ?? "" })))';
