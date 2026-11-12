// Prueba v5: 20 bloques en el editor y en la vista pública, contraste de textos y campos, cuenta atrás.
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:4173';
const results = [];
const ok = (name, cond, extra = '') => { results.push([!!cond, name]); console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const dark = (rgb) => { const n = rgb.match(/\d+/g).slice(0, 3).map(Number); return n.reduce((a, b) => a + b, 0) / 3 < 120; };
const browser = await chromium.launch();
const errors = [];
const KINDS = ['Título','Cita','Lista de beneficios','Pasos','Pregunta frecuente','Testimonio','Estadística','Cuenta atrás','Cupón','Insignia','Separador','Banner','Tarjeta','Redes sociales','Ubicación','Vídeo','Tabla de precios','Llamar','Franja de texto','Característica'];

// ---------- 1. Editor ----------
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(e.message));
await p.goto(`${BASE}/editor`, { waitUntil: 'load' });
await p.waitForTimeout(300);
await p.click('button:has-text("Eliminar todo")');
await p.click('button:has-text("Sí, empezar en blanco")');
await p.waitForTimeout(150);
await p.locator('[role="tab"]:has-text("Añadir")').first().click();
for (const k of KINDS) {
  await p.locator('[role="tab"]:has-text("Añadir")').first().click();
  await p.click(`button[aria-label="Añadir bloque: ${k}"]`);
  await p.waitForTimeout(40);
}
ok('se añaden los 20 bloques', (await p.locator('.cx-o--bloque').count()) === 20, `(${await p.locator('.cx-o--bloque').count()})`);
await p.locator('[role="tab"]:has-text("Añadir")').first().click();
ok('la pestaña Añadir muestra 20 tarjetas de bloque', (await p.locator('button[aria-label^="Añadir bloque:"]').count()) === 20);

// Contraste de campos del panel (antes eran casi invisibles)
await p.locator('[role="tab"]:has-text("Página")').first().click().catch(() => {});
const sel = p.locator('.cx-o--bloque').first();
await sel.click({ force: true }).catch(() => {});
await p.waitForTimeout(150);
const fieldColor = await p.locator('.cxe-panel input, .cxe-panel select').first().evaluate((el) => getComputedStyle(el).color).catch(() => 'none');
ok('texto de campos del panel oscuro', dark(fieldColor), fieldColor);
const h3Color = await p.locator('.cx-o--bloque h2, .cx-o--bloque h3').first().evaluate((el) => getComputedStyle(el).color).catch(() => 'none');
ok('títulos del lienzo no heredan el tema oscuro', h3Color === 'none' || dark(h3Color) || h3Color.includes('255, 255, 255') === false, h3Color);

// Producto: título oscuro en la tarjeta
await p.locator('[role="tab"]:has-text("Añadir")').first().click();
await p.click('button[aria-label="Añadir Producto"]');
await p.waitForTimeout(120);
const prodTitle = await p.locator('.cx-o--producto h3').first().evaluate((el) => getComputedStyle(el).color);
ok('título del producto legible', dark(prodTitle), prodTitle);

// Estructura: guardar pantalla completa del lienzo
await p.locator('button:has-text("Probar")').first().click();
await p.waitForTimeout(250);
await p.screenshot({ path: '/home/user/e2e-tools/shots-v3/20-editor-bloques.png', fullPage: false });
await p.locator('button:has-text("Editar")').first().click().catch(() => {});

// ---------- 2. Pública simulada ----------
const doc = {
  v: 2, name: 'Tienda prueba', whatsapp: '5355555555', homeId: 'h1', estilos: [],
  pages: [{
    id: 'h1', name: 'Inicio', slug: 'inicio', bg: '#ffffff', height: 900, transition: 'fundido',
    objects: [
      { id: 'pr1', type: 'producto', x: 100, y: 100, w: 320, h: 440, name: 'Gorra', price: 600, currency: 'CUP', note: 'Ajustable', image: '', bg: '#ffffff', color: '#ffffff', accent: '#2563eb' },
      { id: 'c1', type: 'bloque', kind: 'contador', x: 500, y: 100, w: 760, h: 200, titulo: 'Termina en', texto: '2030-12-31', bg: '#111827', color: '#ffffff', accent: '#f59e0b', link: { type: 'none' } },
      { id: 'b1', type: 'bloque', kind: 'banner', x: 100, y: 600, w: 1000, h: 130, titulo: 'Oferta', texto: 'Hasta 30%', bg: '#2563eb', color: '#ffffff', accent: '#facc15', link: { type: 'url', url: 'https://example.com/' } },
      { id: 'v1', type: 'bloque', kind: 'llamada', x: 100, y: 760, w: 700, h: 170, titulo: 'Llámanos', texto: '+53 5555 5555', bg: '#ecfdf5', color: '#064e3b', accent: '#059669', link: { type: 'none' } },
    ],
  }],
};
const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
const mock = (route) => route.request().method() === 'OPTIONS'
  ? route.fulfill({ status: 204, headers })
  : route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(doc) });
const pub = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await pub.route('**/functions/v1/catalog-links**', mock);
const q = await pub.newPage();
q.on('pageerror', (e) => errors.push(e.message));
await q.goto(`${BASE}/catalogo/tienda-prueba`, { waitUntil: 'load' });
await q.waitForSelector('.cx-o--bloque', { timeout: 15000 });
ok('pública: el contador muestra cifras', (await q.locator('.cx-o--bloque strong').filter({ hasText: /^[0-9]+$/ }).count()) >= 4);
const seconds = q.locator('.cx-o--bloque strong').filter({ hasText: /^[0-9]+$/ }).nth(3);
const cd = await seconds.textContent();
await q.waitForTimeout(1200);
const cd2 = await seconds.textContent();
ok('pública: el contador avanza', cd !== cd2 && cd !== null && cd2 !== null, `(seg ${cd} → ${cd2})`);
ok('pública: la llamada tiene enlace tel:', (await q.locator('a[href^="tel:"]').count()) === 1);
const popupPromise = pub.waitForEvent('page', { timeout: 3000 }).catch(() => null);
await q.locator('.cx-o--bloque [role="link"]').first().click();
const popup = await popupPromise;
ok('pública: el banner abre su enlace', popup !== null && (popup.url().startsWith('https://example.com')), popup ? popup.url() : 'sin ventana');
await popup?.close().catch(() => {});
const keyboardPopup = pub.waitForEvent('page', { timeout: 3000 }).catch(() => null);
await q.locator('.cx-o--bloque [role="link"]').first().focus();
await q.keyboard.press('Enter');
const keyboardPage = await keyboardPopup;
ok('pública: el banner abre su enlace con Enter', keyboardPage !== null && keyboardPage.url().startsWith('https://example.com'), keyboardPage ? keyboardPage.url() : 'sin ventana');
await keyboardPage?.close().catch(() => {});
await q.screenshot({ path: '/home/user/e2e-tools/shots-v3/21-publica-bloques.png' });

await browser.close();
const failed = results.filter((r) => !r[0]).length;
console.log(`\nResultado: ${results.length - failed}/${results.length}`);
console.log(`errores de página: ${JSON.stringify(errors.slice(0, 5))}`);
process.exit(failed || errors.length ? 1 : 0);
