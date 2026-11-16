// Aviso PWA de nueva versión: prueba visual, accesible, responsive y del mensaje al service worker.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.BASE || 'http://localhost:4173';
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(() => {
    const controller = { postMessage: () => undefined };
    const waiting = {
      postMessage: (message) => { window.__updateMessage = message?.type || 'sent'; },
    };
    const registration = { waiting, addEventListener: () => undefined };
    const serviceWorker = {
      controller,
      register: async () => registration,
      addEventListener: () => undefined,
    };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker });
  });

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${base}/faq`);

  const dialog = page.getByRole('dialog', { name: 'Studio Lexair tiene novedades' });
  await dialog.waitFor();
  assert.equal(await dialog.getAttribute('aria-modal'), 'true');
  assert.equal(await dialog.locator('img').getAttribute('src'), '/brand/hero-editorial.webp');
  assert.equal(await page.getByText('Embajadores interactivos').count(), 1);
  assert.equal(await page.getByText('Proceso más claro').count(), 1);
  assert.equal(await page.locator('.pwa-update').evaluate((el) => getComputedStyle(el).position), 'fixed');

  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 780 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `sin desbordamiento horizontal a ${width}px`);
    assert.ok(await dialog.evaluate((el) => el.getBoundingClientRect().width <= innerWidth), `modal dentro de viewport a ${width}px`);
  }

  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await page.reload();
  await page.getByRole('dialog', { name: 'Studio Lexair tiene novedades' }).waitFor();
  await page.getByRole('button', { name: /Actualizar ahora/i }).click();
  assert.equal(await page.evaluate(() => window.__updateMessage), 'SKIP_WAITING');
  assert.deepEqual(errors, []);
  console.log('OK PWA update modal: centrado, accesible, responsive, posponer y aplicar actualización');
} finally {
  await browser.close();
}
