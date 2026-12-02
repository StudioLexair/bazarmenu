// Strict allowlist for the immutable frontend artifact. No credentials required.
import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const root = resolve('dist-bazar');
const fixed = new Set(['index.html', '_headers', '_redirects', 'bazar.webmanifest', 'release-notes.json', 'brand/logo-bazar-192.png', 'brand/logo-bazar-512.png', 'brand/logo-bazar-square-256.webp']);
const files = [];
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    assert.ok(!entry.isSymbolicLink(), 'No symlinks in frontend artifact');
    const absolute = resolve(dir, entry.name);
    if (entry.isDirectory()) { walk(absolute); continue; }
    const path = relative(root, absolute).replaceAll('\\', '/');
    assert.ok(fixed.has(path) || /^assets\/[A-Za-z0-9_.-]+\.(?:js|css|png|webp|svg|woff2?)$/.test(path), 'Unexpected frontend file: ' + path);
    assert.doesNotMatch(path, /stockdesk|lexairdownload|portfolio|colab|embajador|\.map$|\.apk$/i);
    const data = readFileSync(absolute);
    if (path.endsWith('.js')) assert.doesNotMatch(data.toString(), /ywrspyrplgwxkwdboaiz\.supabase\.co|bfuywgwaabzigghhonyq\.supabase\.co/);
    files.push({ path, bytes: statSync(absolute).size, sha256: createHash('sha256').update(data).digest('hex'), served: !['_headers', '_redirects'].includes(path) });
  }
}
walk(root);
for (const required of fixed) assert.ok(files.some(file => file.path === required), 'Missing required frontend file: ' + required);
assert.ok(files.some(file => /^assets\/.+\.js$/.test(file.path)));
const report = { application: 'bazarmenu', file_count: files.length, total_bytes: files.reduce((sum, file) => sum + file.bytes, 0), files: files.sort((a, b) => a.path.localeCompare(b.path)) };
mkdirSync('ci-results', { recursive: true });
writeFileSync('ci-results/bazar-build-inventory.json', JSON.stringify(report, null, 2) + '\n');
console.log('PASS: Bazar-only frontend inventory:', report.file_count, 'files,', report.total_bytes, 'bytes.');
