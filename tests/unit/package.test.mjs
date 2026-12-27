// The package holds only the files package-files.txt names, and the list names every file the
// extension refers to, so neither a stray file nor a missing one reaches the store (#41).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const src = join(root, 'src');
const listed = readFileSync(join(root, 'package-files.txt'), 'utf8').split('\n').filter(Boolean);
const read = (file) => readFileSync(join(src, file), 'utf8');
const hasZip = (() => {
  try {
    execFileSync('zip', ['-v'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

// The files a page, a style sheet or a script refers to, relative to src/.
const REFERENCES = {
  '.html': /\b(?:src|href)="([^"#:]+)"/g,
  '.css': /@import\s+url\("([^"]+)"\)/g,
  '.js': /^import\s+(?:[^'"]*\sfrom\s+)?'(\.[^']+)'/gm,
};

function referencedBy(file) {
  const pattern = REFERENCES[posix.extname(file)];
  if (!pattern) return [];
  return [...read(file).matchAll(pattern)].map((match) => posix.normalize(posix.join(posix.dirname(file), match[1])));
}

// Every file the extension needs, from the manifest down through its pages, styles and imports.
function neededFiles() {
  const manifest = JSON.parse(read('manifest.json'));
  const start = [
    'manifest.json',
    manifest.background.service_worker,
    manifest.action.default_popup,
    manifest.options_ui.page,
    ...Object.values(manifest.action.default_icon),
    ...Object.values(manifest.icons),
    ...manifest.content_scripts.flatMap((entry) => entry.js),
  ];
  const needed = new Set();
  const visit = (file) => {
    if (needed.has(file)) return;
    needed.add(file);
    referencedBy(file).forEach(visit);
  };
  start.forEach(visit);
  return [...needed].sort();
}

// The names in a ZIP archive, read from its central directory.
function zipEntries(path) {
  const zip = readFileSync(path);
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = zip.readUInt16LE(end + 10);
  let offset = zip.readUInt32LE(end + 16);
  const names = [];
  for (let i = 0; i < count; i += 1) {
    const nameLength = zip.readUInt16LE(offset + 28);
    const extraLength = zip.readUInt16LE(offset + 30);
    const commentLength = zip.readUInt16LE(offset + 32);
    names.push(zip.toString('utf8', offset + 46, offset + 46 + nameLength));
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return names;
}

test('the package list names existing files, each once, in order', () => {
  const missing = listed.filter((file) => !existsSync(join(src, file)));
  assert.deepEqual(missing, [], 'every listed file exists in src/');
  assert.deepEqual(listed, [...new Set(listed)].sort(), 'the list is sorted and has no repeated line');
});

test('the package list names exactly the files the extension refers to', () => {
  assert.deepEqual(listed, neededFiles());
});

test('the reference check follows pages, styles and imports', () => {
  assert.ok(referencedBy('popup.html').includes('popup.js'));
  assert.ok(referencedBy('ui.css').includes('vendor/leo/variables.css'));
  assert.ok(referencedBy('background.js').includes('browser/api.js'));
  assert.ok(referencedBy('rules.js').includes('call-sites.js'));
});

// A file of another form of the product, left in src/ but not listed, stays out of the package.
test('make package packs only the listed files', { skip: hasZip ? false : 'zip is not installed' }, () => {
  const dist = mkdtempSync(join(tmpdir(), 'trickle-tabs-package-'));
  const stray = join(src, 'not-in-the-package.txt');
  writeFileSync(stray, 'not listed\n');
  try {
    const archive = execFileSync('make', ['--no-print-directory', '-s', 'package', `DIST=${dist}`], { cwd: root, encoding: 'utf8' }).trim();
    assert.equal(dirname(archive), dist);
    assert.deepEqual(zipEntries(archive).sort(), [...listed].sort());
  } finally {
    rmSync(stray, { force: true });
    rmSync(dist, { recursive: true, force: true });
  }
});
