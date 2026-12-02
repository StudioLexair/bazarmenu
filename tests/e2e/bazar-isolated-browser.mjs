// Browser leg of the isolated E2E: the real built app (pointed at the throwaway local Supabase) renders the store
// created by bazar-isolated.mjs, shows the thumbnail, and places a real order confirmed by the server.
// BAZAR_E2E_URL=http://localhost:4173 BAZAR_E2E_SLUG=<slug> [BAZAR_E2E_BROWSER=chromium|firefox|webkit] node tests/e2e/bazar-isolated-browser.mjs
import assert from 'node:assert/strict';
// Real decodable 1x1 PNG: the app correctly replaces undecodable images with its placeholder.
const VALID_THUMB = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
import { chromium, firefox, webkit } from 'playwright';

const base = process.env.BAZAR_E2E_URL ?? '';
const slug = process.env.BAZAR_E2E_SLUG ?? '';
assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/, 'local preview URL required (never production)');
assert.match(slug, /^[a-z0-9-]+$/);
// L-04: the same critical flow runs in more than one engine.
const engines = { chromium, firefox, webkit };
const engineName = process.env.BAZAR_E2E_BROWSER ?? 'chromium';
assert.ok(Object.hasOwn(engines, engineName), `unknown browser ${engineName}`);

const browser = await engines[engineName].launch({ headless: true, ...(engineName === 'chromium' ? { args: ['--no-sandbox'] } : {}) });
const context = await browser.newContext({ viewport: { width: 1280, height: 960 } });
await context.addInitScript(() => {
  window.__opened = [];
  window.open = (url) => { window.__opened.push(String(url)); return null; };
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const imageRequests = [];
page.on('request', (r) => { if (/bazar_products/.test(r.url())) imageRequests.push(r.url()); });
try {
  await page.goto(`${base}/${slug}`);
  await page.getByRole('heading', { level: 1 }).first().waitFor({ timeout: 30000 });
  const card = page.locator('article.bazar-product-card', { hasText: 'Gorra E2E' });
  await card.waitFor({ timeout: 20000 });
  const img = card.locator('img').first();
  await img.evaluate((el) => (el.complete ? undefined : new Promise((r) => { el.onload = r; el.onerror = r; })));
  assert.equal(await img.getAttribute('src'), VALID_THUMB);
  assert.ok(await img.evaluate((el) => el.naturalWidth > 0), 'thumbnail did not decode');
  assert.ok(imageRequests.length > 0 && imageRequests.every((u) => !/select=[^&]*image_url/.test(u)), 'public list requested image_url');
  console.log(`[${engineName}] PASS E2E-B1 built app renders the store from the local stack with the thumbnail; list query excludes image_url`);

  // Provisioned stores use the 'clasico' style, whose call to action is '+ Añadir al pedido'.
  await card.getByRole('button', { name: '+ Añadir al pedido' }).click();
  await page.getByRole('button', { name: /Pedido \(1\)/ }).click();
  const modal = page.locator('.bazar-modal-card');
  await modal.getByRole('button', { name: /Recoger en tienda/ }).click();
  await modal.getByPlaceholder('Nombre y apellido').fill('Cliente Navegador');
  await modal.getByPlaceholder('+53 5...').fill('+53 5555 2222');
  await modal.getByRole('button', { name: 'Enviar pedido por WhatsApp' }).click();
  await modal.getByText('Pedido registrado').waitFor({ timeout: 20000 });
  const opened = await page.evaluate(() => window.__opened);
  assert.equal(opened.length, 1);
  const message = decodeURIComponent(opened[0]);
  assert.match(message, /^https:\/\/wa\.me\/5355551234/);
  assert.match(message, /\*Total:\* 250 CUP/);
  assert.deepEqual(errors, []);
  console.log(`[${engineName}] PASS E2E-B2 real order through the UI: server-confirmed "Pedido registrado", WhatsApp message with the server total (250 CUP)`);
} catch (error) {
  console.error(`[${engineName}] FAIL`, error instanceof Error ? error.stack : error);
  await page.screenshot({ path: `ci-results/e2e-browser-failure-${engineName}.png`, fullPage: true }).catch(() => undefined);
  process.exitCode = 1;
} finally {
  await browser.close();
}
