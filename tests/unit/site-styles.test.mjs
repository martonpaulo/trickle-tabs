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
