import assert from 'node:assert/strict';
import { test } from 'node:test';
import { popupReady } from '../support/actions.mjs';

// Evaluates the predicate the e2e tests send to the popup against a stand-in page.
const readyOn = (settingsButton) =>
  new Function('location', 'document', `return ${popupReady};`)(
    { protocol: 'chrome-extension:' },
    { getElementById: (id) => (id === 'settings' ? settingsButton : null) },
  );

test('the popup is not ready while its HTML is still parsing and the settings button is missing', () => {
  assert.equal(readyOn(null), false);
});

test('the popup is not ready before its first render labels the settings button', () => {
  assert.equal(readyOn({ textContent: '' }), false);
});

test('the popup is ready once the settings button has its label', () => {
  assert.equal(readyOn({ textContent: 'Settings' }), true);
});
