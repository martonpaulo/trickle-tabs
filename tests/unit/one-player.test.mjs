import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const source = readFileSync(new URL('../../src/content/one-player.js', import.meta.url), 'utf8');
// The manifest loads the browser edge before the content script, so the fake page does too.
const edge = readFileSync(new URL('../../src/browser/page.js', import.meta.url), 'utf8');

// Runs the content script against a fake page: one player, a person's click that can expire, and
// the messages the script sends to Trickle Tabs.
function page() {
  const listeners = {};
  const sent = [];
  const activation = { isActive: true };
  class HTMLMediaElement {}
  const media = Object.assign(new HTMLMediaElement(), { paused: false, muted: false, volume: 1 });
  const context = createContext({
    HTMLMediaElement,
    crypto: { randomUUID: () => 'frame' },
    navigator: { userActivation: activation },
    document: { querySelectorAll: () => [media] },
    addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
    chrome: { runtime: { id: 'x', sendMessage: async (message) => { sent.push(message); return {}; }, onMessage: { addListener() {} } } },
    MESSAGES: { playerStarted: 'playerStarted' },
  });
  runInContext(edge, context);
  runInContext(source, context);
  const fire = (type) => { for (const listener of listeners[type] ?? []) listener({ type, target: media }); };
  return { media, activation, fire, starts: () => sent.map((m) => m.byUser) };
}

// A stall that resumes after the click expired paused the person's own player under load (#23).
test('a player the person started stays theirs when it resumes after a stall', () => {
  const { activation, fire, starts } = page();
  fire('playing');
  activation.isActive = false;
  fire('waiting');
  fire('playing');
  assert.deepEqual(starts(), [true, true]);
});

test('after a pause or a new source, a start with no click is the page’s own', () => {
  for (const end of ['pause', 'emptied']) {
    const { media, activation, fire, starts } = page();
    fire('playing');
    activation.isActive = false;
    media.paused = end === 'pause';
    fire(end);
    media.paused = false;
    fire('playing');
    assert.deepEqual(starts(), [true, false], `after ${end}`);
  }
});
