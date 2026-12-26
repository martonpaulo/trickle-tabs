import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const deploy = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');

// upload-pages-artifact drops dot folders unless told not to, and the live file then answers 404 (#32).
test('the upload keeps the dot folders, so /.well-known/security.txt is served', () => {
  assert.ok(existsSync(new URL('../../site/.well-known/security.txt', import.meta.url)));
  const upload = deploy.match(/uses: actions\/upload-pages-artifact@[^\n]*\n([\s\S]*?)(?=\n {6}- |\n\n)/);
  assert.ok(upload, 'the deploy workflow uploads the site');
  assert.match(upload[1], /^ +include-hidden-files: true$/m);
});
