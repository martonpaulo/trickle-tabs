import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { withReportFields } from '../../src/report-link.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const options = read('src/options.html');
const form = read('.github/ISSUE_TEMPLATE/bug_report.yml');

// The shared form's ids (bench-setup's report shortcut, workbench#2406), which the link fills.
const SHARED_FIELD_IDS = ['what-happened', 'expected', 'steps', 'version', 'system'];
const formIds = () => [...form.matchAll(/^\s*id:\s*([\w-]+)/gm)].map((match) => match[1]);

function reportHref() {
  const match = options.match(/<a id="about-report" href="([^"]+)"/);
  assert.ok(match, 'the About section has the Report a bug link');
  return match[1].replaceAll('&amp;', '&');
}

test('the Report a bug link opens this repository\'s bug form with the title prefix (#26)', () => {
  const url = new URL(reportHref());
  assert.equal(url.origin, 'https://github.com');
  assert.equal(url.pathname, '/martonpaulo/trickle-tabs/issues/new');
  assert.equal(url.searchParams.get('template'), 'bug_report.yml');
  assert.equal(url.searchParams.get('title'), 'Trickle Tabs: ');
});

test('the bug form declares every shared field id', () => {
  const ids = formIds();
  for (const id of SHARED_FIELD_IDS) assert.ok(ids.includes(id), `bug_report.yml declares ${id}`);
});

test('withReportFields fills the version and system fields and keeps the rest', () => {
  const system = 'Mozilla/5.0 (Macintosh) Chrome/142.0';
  const url = new URL(withReportFields(reportHref(), { version: '0.2.0', system }));
  assert.equal(url.searchParams.get('version'), '0.2.0');
  assert.equal(url.searchParams.get('system'), system);
  assert.equal(url.searchParams.get('template'), 'bug_report.yml');
  assert.equal(url.searchParams.get('title'), 'Trickle Tabs: ');
  for (const id of ['version', 'system']) assert.ok(formIds().includes(id), `the form has ${id}`);
});

test('withReportFields skips an empty value', () => {
  const href = reportHref();
  assert.equal(withReportFields(href, { version: '', system: undefined }), new URL(href).href);
});
