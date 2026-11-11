// Contraste y funcionamiento de los controles señalados en image-24 e image-25.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${process.env.BASE || 'http://localhost:4173'}/editor`);
  await page.getByRole('button', { name: 'Eliminar todo' }).click();
  await page.getByRole('button', { name: 'Sí, empezar en blanco' }).click();
  await page.getByRole('tab', { name: 'Página', exact: true }).click();
  const height = page.getByLabel('Altura de la página (diseño)');
  const contrast = async locator => locator.evaluate(el => {
    const read = s => s.match(/[\d.]+/g).slice(0, 3).map(Number).map(c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    const lum = a => 0.2126*a[0] + 0.7152*a[1] + 0.0722*a[2];
    const s = getComputedStyle(el), a = lum(read(s.color)), b = lum(read(s.backgroundColor));
    return (Math.max(a,b) + 0.05) / (Math.min(a,b) + 0.05);
  });
  const hRatio = await contrast(height);
  assert.ok(hRatio >= 4.5, `Contraste de altura insuficiente: ${hRatio}`);
  await height.fill('1500');
  assert.equal(await height.inputValue(), '1500');
  await page.getByRole('tab', { name: 'Añadir' }).click();
  await page.getByRole('button', { name: 'Añadir Fondo' }).click();
  const fit = page.getByLabel('Ajuste de la imagen');
  const fRatio = await contrast(fit);
  assert.ok(fRatio >= 4.5, `Contraste de ajuste insuficiente: ${fRatio}`);
  const options = await fit.locator('option').evaluateAll(els => els.map(e => e.value));
  assert.ok(options.length >= 2);
  await fit.selectOption(options[1]);
  assert.equal(await fit.inputValue(), options[1]);
  assert.deepEqual(errors, []);
  console.log(`OK altura: contraste ${hRatio.toFixed(2)}:1 y valor editable`);
  console.log(`OK ajuste de imagen: contraste ${fRatio.toFixed(2)}:1 y opción seleccionable`);
  console.log('Sin errores de página');
} finally { await browser.close(); }
