import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.LEXAIR_TEST_BASE || 'http://localhost:4173';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    await page.goto(`${base}/lexairdownload/`, { waitUntil: 'domcontentloaded' });
    assert.match(await page.title(), /Lexair Download/);
    assert.equal(await page.getByRole('heading', { name: /Todo empieza/ }).count(), 1);
    await page.locator('.hero .download').click();
    await page.locator('.hero .download-status').getByText('La descarga está temporalmente desactivada', { exact: false }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.close();
  }
  console.log('OK: ruta Lexair en escritorio y móvil; aviso de descarga ausente.');
} finally { await browser.close(); }
