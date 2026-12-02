// Compare the actual deployed bytes with the audited artifact, not just HTTP 200.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const inventory = JSON.parse(readFileSync('ci-results/bazar-build-inventory.json', 'utf8'));
const origins = (process.env.BAZAR_VERIFY_URLS || 'https://bazarmenu.pages.dev,https://bazarmenu.ddns.net,https://bazar-menu-oficial.pages.dev').split(',');
const retired = ['/brand/logo-wolf-studio-lexair.png', '/brand/portal-colab.webp', '/brand/logo-square-1024.png', '/plantillas/ropa.jpg', '/portfolio/lexairdownload-desktop.webp', '/downloads/AVS-1.1.0-release-signed.apk', '/lexairdownload/', '/avs/', '/stockdesk', '/editor'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = [];
for (const origin of origins) {
  const index = inventory.files.find(f => f.path === 'index.html');
  let ready = false;
  for (let attempt = 0; attempt < 12; attempt++) {
    const response = await fetch(origin + '/', { headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(30000) });
    if (response.ok && sha(Buffer.from(await response.arrayBuffer())) === index.sha256) { ready = true; break; }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  assert.ok(ready, 'Deployment did not converge to audited index at ' + origin);
  for (const file of inventory.files.filter(f => f.served)) {
    const response = await fetch(origin + '/' + file.path, { signal: AbortSignal.timeout(30000) });
    assert.equal(response.status, 200, origin + '/' + file.path);
    assert.equal(sha(Buffer.from(await response.arrayBuffer())), file.sha256, 'Deployed content differs: ' + origin + '/' + file.path);
  }
  for (const path of retired) {
    const response = await fetch(origin + path, { signal: AbortSignal.timeout(30000) });
    assert.equal(response.status, 404, 'Retired frontend path is still served: ' + origin + path);
  }
  const health = await fetch(origin + '/api/health', { signal: AbortSignal.timeout(30000) });
  assert.equal(health.status, 200); assert.equal((await health.json()).infrastructure, 'owned');
  report.push({ origin, asset_hashes_match: true, served_file_count: inventory.files.filter(f => f.served).length, retired_paths_404: retired.length, health: 'ok' });
  console.log('PASS:', origin, 'matches the clean artifact; old paths return 404.');
}
writeFileSync('ci-results/bazar-deployed-inventory.json', JSON.stringify(report, null, 2) + '\n');
