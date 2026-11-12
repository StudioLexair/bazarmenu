// Prueba de lectura de un catálogo real de prueba ya publicado. No crea ni modifica catálogos.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const url = process.env.CATALOG_TEST_URL;
if (!url || !/^https:\/\//.test(url)) throw new Error('Indica CATALOG_TEST_URL con el enlace HTTPS de una cuenta de prueba.');
const browser = await chromium.launch();
const errors = [];
try {
  for (const [device, options] of [
    ['escritorio', { viewport: { width: 1440, height: 900 } }],
    ['movil', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
  ]) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(`${device}: ${e.message}`));
    const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200);
    await page.locator('.cx-o--producto').first().waitFor({ timeout: 20000 });
    const cart = page.locator('button[aria-label^="Carrito,"]');
    assert.equal(await cart.count(), 1, 'El carrito debe estar presente');
    const before = await cart.getAttribute('aria-label');
    await page.locator('.cx-o--producto button').filter({ hasText: 'Añadir' }).first().click();
    const after = await cart.getAttribute('aria-label');
    assert.notEqual(after, before, 'Añadir debe actualizar el carrito');
    await cart.click();
    assert.equal(await page.getByRole('dialog').getByText('Tu carrito').count(), 1, 'El carrito debe abrirse');
    if (device === 'movil') assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'La página no debe desbordar');
    console.log(`OK ${device}: catálogo, añadir producto y carrito`);
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log('Sin errores de página');
} finally { await browser.close(); }
