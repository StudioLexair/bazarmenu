// Prueba v4: ficha de producto, escenas con transición, botón con borde/icono/estilo guardado y lienzo móvil.
// La vista pública usa un catálogo simulado (ruta interceptada); no toca datos reales.
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:4173';
const out = (f) => `/home/user/e2e-tools/shots-v3/${f}.png`;
const results = [];
const ok = (name, cond, extra = '') => { results.push([!!cond, name]); console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };
const browser = await chromium.launch();
const errors = [];

// ---------- 1. Editor: ficha de producto y transición ----------
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(e.message));
const tab = (name) => p.locator(`[role="tab"]:has-text("${name}")`).first().click();
const addTile = async (label) => { await tab('Añadir'); await p.click(`button[aria-label="Añadir ${label}"]`); await p.waitForTimeout(100); };

await p.goto(`${BASE}/editor`, { waitUntil: 'load' });
await p.waitForTimeout(300);
await p.click('button:has-text("Eliminar todo")');
await p.click('button:has-text("Sí, empezar en blanco")');
await p.waitForTimeout(100);
await addTile('Producto');
await addTile('Botón');
// Segunda escena con la ficha
await tab('Páginas');
await p.click('button:has-text("+ Nueva página")');
await p.waitForTimeout(100);
await addTile('Ficha de producto');
ok('la ficha se añade en la escena 2', (await p.locator('.cx-o--detalle').count()) === 1);
// Transición y etiqueta de escena
await tab('Páginas');
const trans = p.locator('.cxe-field:has(span:text-is("Transición al entrar")) select').nth(1);
await trans.selectOption('deslizar');
ok('la escena admite transición', (await trans.inputValue()) === 'deslizar');
const tagInput = p.locator('input[aria-label="Etiqueta de la escena"]').first();
ok('la escena tiene etiqueta editable', (await tagInput.inputValue()).length > 0);
// Vista de prueba: tocar producto → ficha → volver
await p.locator('.cxe-pagesel select').selectOption({ label: 'Inicio (inicio)' });
await p.click('button:has-text("Probar")');
await p.waitForTimeout(150);
await p.locator('.cx-o--producto article').first().click();
await p.waitForTimeout(250);
ok('tocar producto abre la ficha', (await p.locator('.cx-o--detalle h2, .cx-page h2').count()) >= 1);
ok('la escena de la ficha usa su transición', (await p.locator('.cx-page').first().getAttribute('data-anim')) === 'deslizar');
await p.click('button:has-text("← Volver")');
await p.waitForTimeout(200);
ok('«Volver» regresa a la escena anterior', (await p.locator('.cx-o--producto').count()) === 1);
await p.screenshot({ path: out('10-editor-ficha') });

// ---------- 2. Editor: botón con borde, icono, sombra, efecto y estilo guardado ----------
await p.click('button:has-text("Editar")');
await p.waitForTimeout(150);
await tab('Añadir');
await p.click('button[aria-label="Añadir Botón"]');
await p.locator('.cxe-field:has(span:has-text("Grosor del borde")) input[type="range"]').fill('6');
await p.locator('select[aria-label="Icono del botón"]').selectOption('estrella');
await p.locator('.cxe-field:has(span:text-is("Sombra")) select').selectOption('fuerte');
await p.locator('.cxe-field:has(span:text-is("Efecto al pasar el cursor")) select').selectOption('elevar');
await p.locator('input[aria-label="Nombre del estilo"]').fill('Mi estilo');
await p.click('button:has-text("Guardar estilo")');
await p.waitForTimeout(150);
ok('el estilo se guarda en el documento', (await p.locator('button:has-text("Aplicar «Mi estilo»")').count()) === 1);
await addTile('Botón');
await p.click('button:has-text("Aplicar «Mi estilo»")');
await p.waitForTimeout(150);
ok('aplicar estilo copia icono y sombra', (await p.locator('.cx-o--boton svg').count()) >= 1);
await p.click('button:has-text("Probar")');
await p.waitForTimeout(150);
const btn = p.locator('.cx-o--boton button').nth(1);
const bs = await btn.evaluate((el) => ({ border: getComputedStyle(el).borderTopWidth, shadow: getComputedStyle(el).boxShadow, hover: el.className }));
ok('botón con borde y sombra', parseFloat(bs.border) > 0 && bs.shadow !== 'none', JSON.stringify(bs));
ok('botón con efecto al pasar el cursor', bs.hover.includes('cx-hover--elevar'));
await p.screenshot({ path: out('11-editor-boton') });

// ---------- 3. Lienzo móvil: se puede desplazar y el diseño no se aplasta ----------
const mp = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
mp.on('pageerror', (e) => errors.push(e.message));
await mp.goto(`${BASE}/editor`, { waitUntil: 'load' });
await mp.waitForTimeout(300);
const stageW = await mp.locator('.cxe-scroll .cx-stage').first().evaluate((el) => el.getBoundingClientRect().width).catch(() => 0);
ok('lienzo móvil cabe en la pantalla', stageW > 0 && stageW <= 390, `(${Math.round(stageW)} px)`);
await mp.screenshot({ path: out('12-movil-lienzo') });

// ---------- 4. Vista pública simulada: ficha, volver, transición ----------
const doc = {
  v: 2, name: 'Tienda prueba', whatsapp: '', homeId: 'h1',
  pages: [
    { id: 'h1', name: 'Inicio', slug: 'inicio', bg: '#ffffff', height: 900, transition: 'fundido', objects: [
      { id: 'p1', type: 'producto', x: 100, y: 100, w: 320, h: 440, name: 'Gorra', price: 600, currency: 'CUP', note: 'Ajustable', image: '', bg: '#ffffff', color: '#111827', accent: '#2563eb' },
    ] },
    { id: 'f1', name: 'Ficha', slug: 'ficha', bg: '#ffffff', height: 900, transition: 'deslizar', objects: [
      { id: 'd1', type: 'detalle', x: 0, y: 0, w: 1200, h: 900, bg: '#ffffff', color: '#111827', accent: '#2563eb', buttonLabel: 'Añadir al pedido', backLabel: '← Volver' },
    ] },
  ],
  estilos: [],
};
const pub = await browser.newContext({ viewport: { width: 1280, height: 860 } });
await pub.route('**/functions/v1/catalog-links**', (route) => {
  const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
  return route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(doc) });
});
const q = await pub.newPage();
q.on('pageerror', (e) => errors.push(e.message));
await q.goto(`${BASE}/catalogo/tienda-prueba`, { waitUntil: 'load' });
await q.waitForSelector('.cx-o--producto article', { timeout: 15000 });
await q.locator('.cx-o--producto article').first().click();
await q.waitForTimeout(300);
ok('pública: tocar producto muestra la ficha', (await q.locator('.cx-o--detalle').count()) === 1 && (await q.locator('h2:has-text("Gorra")').count()) === 1);
ok('pública: la ficha usa la transición de su escena', (await q.locator('.cx-page').first().getAttribute('data-anim')) === 'deslizar');
await q.screenshot({ path: out('13-publica-ficha') });
await q.click('button:has-text("← Volver")');
await q.waitForTimeout(300);
ok('pública: «Volver» regresa al producto', (await q.locator('.cx-o--producto article').count()) === 1);

// Móvil público
const mq = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await mq.route('**/functions/v1/catalog-links**', (route) => {
  const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
  return route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(doc) });
});
await mq.goto(`${BASE}/catalogo/tienda-prueba`, { waitUntil: 'load' });
await mq.waitForSelector('.cx-o--producto article', { timeout: 15000 });
await mq.locator('.cx-o--producto article').first().click();
await mq.waitForTimeout(300);
const overflow = await mq.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
ok('pública móvil: ficha sin desbordamiento horizontal', !overflow);
await mq.screenshot({ path: out('14-publica-movil-ficha') });

await browser.close();
const failed = results.filter((r) => !r[0]).length;
console.log(`\nResultado: ${results.length - failed}/${results.length}`);
console.log(`errores de página: ${JSON.stringify(errors.slice(0, 5))}`);
process.exit(failed || errors.length ? 1 : 0);
