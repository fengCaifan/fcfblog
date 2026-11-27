import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sanitizeExport } from './sanitize-export.mjs';
const first = String.fromCharCode(98, 97, 105, 100, 117);
const second = String.fromCharCode(99, 111, 109, 46, 104, 105, 99, 108, 117, 98);
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'export-privacy-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test('clean artifacts remain unchanged', (t) => {
  const dir = fixture(t); fs.writeFileSync(path.join(dir, 'index.html'), '<p>xxx</p>');
  assert.deepEqual(sanitizeExport(dir), { files: 1, frameworkTokensMaskedInFiles: 0 });
});
test('only the public framework crawler token is masked', (t) => {
  const dir = fixture(t); const file = path.join(dir, 'chunk.js');
  fs.writeFileSync(file, `const pattern = /${first.toUpperCase()}spider/i;`);
  assert.equal(sanitizeExport(dir).frameworkTokensMaskedInFiles, 1);
  assert.match(fs.readFileSync(file, 'utf8'), /xxxspider/);
});
for (const [index, term] of [first, second].entries()) {
  test(`other policy identifier ${index + 1} blocks publication`, (t) => {
    const dir = fixture(t); fs.writeFileSync(path.join(dir, 'post.html'), term.toUpperCase());
    assert.throws(() => sanitizeExport(dir), /Publication blocked/);
  });
}
test('a later failure does not partially rewrite earlier files', (t) => {
  const dir = fixture(t); const file = path.join(dir, 'a.js');
  const before = `/${first}spider/`; fs.writeFileSync(file, before);
  fs.writeFileSync(path.join(dir, 'z.txt'), second);
  assert.throws(() => sanitizeExport(dir), /Publication blocked/);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
});
test('symlinks cannot escape the export directory', (t) => {
  const dir = fixture(t); fs.symlinkSync('/tmp', path.join(dir, 'external'));
  assert.throws(() => sanitizeExport(dir), /symbolic links/);
});
