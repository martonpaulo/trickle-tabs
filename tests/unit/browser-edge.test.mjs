import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../../src/', import.meta.url));
// The browser edge, and the vendored design tokens, which hold no script.
const EDGE = 'browser';
const SKIPPED = new Set([EDGE, 'vendor']);
// A use of the global `chrome`: `chrome.tabs`, `chrome?.runtime` or `chrome['tabs']`. A string
// such as 'chrome://newtab' is not one.
const BROWSER_CALL = /\bchrome\s*(\?\.|\.|\[)/;

// Returns "file:line: text" for each browser call in a source text.
function browserCalls(file, text) {
  return text.split('\n').flatMap((line, index) => (BROWSER_CALL.test(line) ? [`${file}:${index + 1}: ${line.trim()}`] : []));
}

function sourceFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return folder === src && SKIPPED.has(entry.name) ? [] : sourceFiles(path);
    return /\.(js|mjs|html)$/.test(entry.name) ? [path] : [];
  });
}

// Only src/browser/ calls the browser, so the rules and pages can run with another edge (#41).
test('only src/browser/ calls the browser', () => {
  const calls = sourceFiles(src).flatMap((path) => browserCalls(relative(src, path), readFileSync(path, 'utf8')));
  assert.deepEqual(calls, [], `call the browser through src/${EDGE}/ instead:\n${calls.join('\n')}`);
});

test('the check finds a browser call in code and comments, and not in a URL', () => {
  const text = [
    "const tab = await chrome.tabs.get(1);",
    "if (!chrome?.runtime) return;",
    "chrome['storage'].local.get();",
    "// kept in chrome.storage.session",
    "const internal = url.startsWith('chrome://');",
    "const name = 'chromeless';",
  ].join('\n');
  assert.deepEqual(browserCalls('a.js', text).map((call) => call.split(':')[1]), ['1', '2', '3', '4']);
});

test('the manifest loads the page edge before each content script', () => {
  const manifest = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8'));
  for (const entry of manifest.content_scripts) {
    const edge = entry.js.indexOf(`${EDGE}/page.js`);
    const content = entry.js.findIndex((file) => file.startsWith('content/'));
    assert.ok(edge !== -1 && edge < content, `${entry.js.join(', ')} loads ${EDGE}/page.js first`);
  }
});
