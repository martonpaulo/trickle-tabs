import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import '../../src/call-sites.js';

const manifest = JSON.parse(readFileSync(new URL('../../src/manifest.json', import.meta.url), 'utf8'));

// A call page runs none of Trickle Tabs' content scripts, as with the extension disabled (#18).
// "*.site" also matches the site itself.
test('no content script runs on a call site', () => {
  const expected = globalThis.CALL_SITES.map((site) => `*://*.${site}/*`);
  for (const entry of manifest.content_scripts) {
    assert.deepEqual(entry.exclude_matches, expected, `the content scripts ${entry.js.join(', ')} skip every call site`);
  }
});
