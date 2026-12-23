import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

// The home page's demonstration (#39) runs as a classic script; without a document it only defines
// its rules on globalThis, so the test reads them the way the page does.
function loadDemo() {
  const context = vm.createContext({});
  vm.runInContext(read('site/scripts/home.js'), context);
  return context.TrickleDemo;
}

test('opening tabs keeps at most the awake limit, and the least recently used tab sleeps', () => {
  const demo = loadDemo();
  let state = demo.start(10, 2);
  for (const index of [0, 1, 3, 4, 5, 6, 7]) state = demo.open(state, index);
  assert.equal(demo.summary(state), '8 pages loaded, 2 asleep');
  state = demo.open(state, 8);
  assert.equal(state.tabs[2], 'asleep', 'the first tab opened is the least recently used');
  assert.equal(demo.summary(state), '8 pages loaded, 2 asleep');
  state = demo.open(state, 0);
  state = demo.open(state, 9);
  assert.equal(state.tabs[0], 'awake', 'opening a tab again makes it recent');
  assert.equal(state.tabs[1], 'asleep');
});

test('opening the links again queues every other tab, and the queue loads two at a time', () => {
  const demo = loadDemo();
  let state = demo.reopen(demo.open(demo.start(10, 2), 5));
  assert.equal(demo.summary(state), '1 page loaded, 0 asleep');
  assert.deepEqual([...demo.nextInQueue(state)], [0, 1]);
  state = demo.open(state, 1);  // a waiting tab opened before its turn loads at once
  assert.deepEqual([...demo.nextInQueue(state)], [0, 2]);
  let steps = 0;
  for (let next = demo.nextInQueue(state); next.length; next = demo.nextInQueue(state)) {
    state = demo.settle(state, next);
    steps += 1;
  }
  assert.equal(steps, 4);
  assert.equal(demo.summary(state), '2 pages loaded, 8 asleep');
});

test('the page writes the first state the script starts from, so it reads with scripts off', () => {
  const demo = loadDemo();
  const html = read('site/index.html');
  const tabs = [...html.matchAll(/<button class="demo-tab([^"]*)"[^>]*aria-label="([^"]+)"/g)];
  assert.equal(tabs.length, 10);
  const current = tabs.findIndex(([, classes]) => classes.includes('is-current'));
  const state = demo.start(tabs.length, current);
  assert.match(html, new RegExp(`id="demo-count"[^>]*>${demo.summary(state)}<`));
  tabs.forEach(([, , label], i) => assert.ok(label.endsWith(`, ${state.tabs[i]}`), label));
});

test('the download on the site names the version of the extension', () => {
  const { version } = JSON.parse(read('src/manifest.json'));
  const { product } = JSON.parse(read('site-source/site.json'));
  assert.equal(product.version, version, 'raise site-source/site.json with the release and rebuild the site');
  assert.ok(product.downloadUrl.endsWith(`/v${version}/trickle-tabs-${version}.zip`), product.downloadUrl);
});
