// Read-only production smoke test. Does not register users or modify balances.
// BAZAR_QA_URL=https://bazarmenu.ddns.net node tests/e2e/bazar-canonical.mjs
import assert from 'node:assert/strict';
import { chromium, firefox } from 'playwright';
const base = process.env.BAZAR_QA_URL || 'https://bazarmenu.pages.dev';
const local = process.env.BAZAR_QA_MODE === 'local';
const engine = process.env.BAZAR_BROWSER || 'chromium';
assert.ok(['chromium', 'firefox'].includes(engine), 'Unsupported browser');
const browser = await (engine === 'firefox' ? firefox : chromium).launch({ headless: true, ...(engine === 'chromium' ? { args: ['--no-sandbox'] } : {}) });
const context = await browser.newContext({ viewport: { width: 1280, height: 960 } });
const page = await context.newPage();
const errors = []; const requests = [];
page.on('pageerror', e => errors.push(e.message));
page.on('request', r => requests.push(r.url()));
try {
  const home = await page.goto(base + '/'); assert.equal(home.status(), 200);
  if (!local) {
    assert.match(home.headers()['content-security-policy'], /fqlmqdahkximswkknddd\.supabase\.co/);
    assert.doesNotMatch(home.headers()['content-security-policy'], /ywrspyrplgwxkwdboaiz|bfuywgwaabzigghhonyq/);
  }
  await page.locator('h1').first().waitFor();
  // Isolate the registration document from the homepage's asynchronous startup.
  // Firefox can abort an immediate second navigation on the same fresh page.
  const registration = await page.context().newPage();
  registration.on('pageerror', e => errors.push(e.message));
  registration.on('request', r => requests.push(r.url()));
  const registerResponse = await registration.goto(base + '/registro');
  assert.equal(registerResponse.status(), 200);
  await registration.locator('#bz-slug').waitFor();
  const slug = 'qa-readonly-' + Date.now().toString(36);
  await registration.locator('#bz-slug').fill(slug);
  await registration.getByText('Disponible · /' + slug, { exact: true }).waitFor({ timeout: 30000 });
  for (const width of [1280, 390]) {
    await registration.setViewportSize({ width, height: 960 });
    assert.ok(await registration.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Registration overflow at '+width);
  }
  const icon = await page.request.get(base + '/brand/logo-bazar-192.png');
  assert.equal(icon.status(), 200);
  if (!local) {
  const health = await page.request.get(base + '/api/health');
  assert.equal(health.status(), 200); assert.equal((await health.json()).infrastructure, 'owned');
  for (const path of ['/stockdesk', '/editor', '/bazar']) {
    const result = await page.request.get(base + path); assert.equal(result.status(), 404);
    assert.match(result.headers()['x-robots-tag'], /noindex/);
  }
  }
  assert.deepEqual(errors, []);
  assert.ok(requests.some(url => url.includes('fqlmqdahkximswkknddd.supabase.co')));
  assert.ok(!requests.some(url => /ywrspyrplgwxkwdboaiz\.supabase\.co|bfuywgwaabzigghhonyq\.supabase\.co/.test(url)));
  console.log(JSON.stringify({ base, engine, mode: local ? 'built-preview' : 'production', result: 'PASS', checks: ['canonical site', 'new core CSP', 'slug availability and CORS', 'API health', 'blocked legacy routes', 'no old backend requests', 'no browser errors'] }, null, 2));
} finally {
  await browser.close();
}
