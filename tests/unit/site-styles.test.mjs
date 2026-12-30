import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(new URL('../../site/styles/main.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// The outward-link arrow is a currentColor background cut by a mask. Forced colours repaint that
// background as Canvas, and `none` paints it in the author's colour; only preserve-parent-color
// keeps the link's own forced colour, so the arrow stays visible (#24).
test('the outward-link arrow keeps its link colour in forced colours', () => {
  const rule = css.match(/a\[href\^="http"\](?::not\(\[data-site\]\))?::after\s*\{([^}]*)\}/);
  assert.ok(rule, 'the stylesheet has the a[href^="http"]::after rule');
  assert.match(rule[1], /forced-color-adjust\s*:\s*preserve-parent-color/);
});

// The popup's row that opens a new tab ends in the site's box with an arrow, never a typed arrow
// (martonpaulo/workbench#2939).
test('the popup draws the outward symbol of the site', () => {
  const popup = readFileSync(new URL('../../src/ui.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const box = "M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4M14 4h6v6M20 4l-9 9";
  const rule = popup.match(/^\.external::after\s*\{([^}]*)\}/m);
  assert.ok(rule, 'ui.css has the .external::after rule');
  assert.ok(rule[1].includes(box), 'the rule draws the box with an arrow');
  assert.match(rule[1], /forced-color-adjust\s*:\s*preserve-parent-color/);
  // Its own muted colour would stay in forced colours, apart from the chevrons beside it.
  assert.match(popup, /@media\s*\(forced-colors:\s*active\)\s*\{\s*\.external::after\s*\{\s*color:\s*inherit;?\s*\}/);
  assert.ok(css.includes(box), 'the site draws the same symbol');
  assert.ok(!popup.includes('↗'), 'no typed arrow is left');
});
