// Prueba del editor v3: panel a la izquierda, cuadrícula, iconos/emoji, menú hamburguesa,
// carrito fijo al hacer scroll y guías de alineación al arrastrar. Capturas en shots-v3/.
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:4173';
const out = (f) => `/home/user/e2e-tools/shots-v3/${f}.png`;
const results = [];
const ok = (name, cond, extra = '') => { results.push([cond, name, extra]); console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${extra}`); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });

const tab = (name) => p.locator(`[role="tab"]:has-text("${name}")`).first().click();
const addTile = async (label) => { await tab('Añadir'); await p.click(`button[aria-label="Añadir ${label}"]`); await p.waitForTimeout(120); };

await p.goto(`${BASE}/editor`, { waitUntil: 'load' });
await p.waitForTimeout(400);
// Empezar en blanco
await p.click('button:has-text("Eliminar todo")');
await p.click('button:has-text("Sí, empezar en blanco")');
await p.waitForTimeout(150);

// 1. Panel a la izquierda
const aside = await p.locator('#cxe-panel').boundingBox();
const canvas = await p.locator('.cxe-canvas').boundingBox();
ok('el panel está a la izquierda del lienzo', aside && canvas && aside.x < canvas.x, `(panel x ${Math.round(aside.x)}, lienzo x ${Math.round(canvas.x)})`);

// 2. Cuadrícula ver/ocultar y modo imán
ok('cuadrícula oculta por defecto', (await p.locator('.cx-grid').count()) === 0);
await p.click('button.cxe-toggle:has-text("Cuadrícula")');
ok('cuadrícula visible al activarla', (await p.locator('.cx-grid').count()) === 1);
await p.click('button.cxe-toggle:has-text("Cuadrícula")');
ok('cuadrícula oculta al desactivarla', (await p.locator('.cx-grid').count()) === 0);
ok('imán activo por defecto (cuadrícula)', await p.locator('button.cxe-toggle:has-text("Ajustar: cuadrícula")').count() === 1);

// 3. Iconos, emoji, formas
await addTile('Icono');
ok('icono añadido al lienzo', (await p.locator('.cx-o--icono svg path').count()) === 1);
await p.click('.cxe-iconpick button[aria-label="Icono carrito"]');
await p.waitForTimeout(100);
ok('cambiar icono a carrito', (await p.locator('.cx-o--icono svg path').getAttribute('d')).startsWith('M3 4h2'));
await addTile('Emoji');
await p.click('.cxe-emojis button[aria-label="Usar 🔥"]');
await p.waitForTimeout(100);
ok('emoji cambia a 🔥', (await p.locator('.cx-o--emoji').textContent()).includes('🔥'));
await addTile('Forma');
await p.locator('.cxe-field:has(span:text-is("Figura")) select').selectOption('estrella');
await p.waitForTimeout(100);
ok('forma estrella usa clip-path', ((await p.locator('.cx-o--forma > div').first().evaluate((el) => getComputedStyle(el).clipPath)) || '').includes('polygon'));

// 4. Menú hamburguesa configurable + vista previa en el lienzo
await addTile('Menú hamburguesa');
await p.locator('.cxe-field:has(span:text-is("Dónde sale el panel")) select').selectOption('derecha');
await p.locator('.cxe-field:has(span:text-is("Animación del panel")) select').selectOption('zoom');
await p.click('button:has-text("+ Añadir enlace")');
await p.locator('.cxe-linkrow input[aria-label="Texto del enlace 1"]').fill('Tienda');
await p.locator('.cxe-linkrow input[aria-label="Texto del enlace 1"]').blur();
await p.click('button:has-text("Ver panel en el lienzo")');
await p.waitForTimeout(500);
const previewOpen = await p.locator('.cx-menu-panel').first().evaluate((el) => getComputedStyle(el).visibility);
ok('vista previa del panel en el lienzo', previewOpen === 'visible', `(visibility ${previewOpen})`);
await p.screenshot({ path: out('01-editor-hamburguesa-preview') });
await p.click('button:has-text("Ocultar panel en el lienzo")');

// 5. Carrito fijo: se queda en pantalla al hacer scroll (vista Probar)
await addTile('Carrito');
await addTile('Producto');
await p.click('button:has-text("Probar")');
await p.waitForTimeout(200);
const cart = p.locator('button[aria-label^="Carrito,"]').first();
const pos = await cart.evaluate((el) => getComputedStyle(el).position);
ok('el carrito es position: fixed', pos === 'fixed', `(${pos})`);
const before = await cart.boundingBox();
await p.evaluate(() => {
  document.querySelectorAll('*').forEach((el) => { if (el.scrollHeight > el.clientHeight + 50 && getComputedStyle(el).overflowY !== 'visible') el.scrollTop = 400; });
  window.scrollTo(0, 400);
});
await p.waitForTimeout(200);
const after = await cart.boundingBox();
ok('el carrito no se mueve al hacer scroll', before && after && Math.abs(before.y - after.y) < 2 && Math.abs(before.x - after.x) < 2, `(y ${Math.round(before.y)} → ${Math.round(after.y)})`);
await p.screenshot({ path: out('02-probar-carrito-fijo') });

// 6. Menú hamburguesa en la vista de prueba: abre, cierra con un enlace
await p.locator('button.cx-burger').first().click().catch(() => {});
await p.waitForTimeout(500);
const menuVis = await p.locator('.cx-menu-panel').first().evaluate((el) => getComputedStyle(el).visibility);
ok('el menú hamburguesa abre el panel en la vista de prueba', menuVis === 'visible', `(visibility ${menuVis})`);
await p.screenshot({ path: out('03-probar-menu-abierto') });
await p.click('button[aria-label="Cerrar menú"]');
await p.waitForTimeout(500);
ok('la × cierra el panel del menú', (await p.locator('.cx-menu-panel').first().evaluate((el) => getComputedStyle(el).visibility)) === 'hidden');

// 7. Guías de alineación al arrastrar (vuelta a Editar)
await p.click('button:has-text("Editar")');
await p.waitForTimeout(150);
await p.click('button:has-text("Eliminar todo")');
await p.click('button:has-text("Sí, empezar en blanco")');
await p.waitForTimeout(120);
await addTile('Forma');
await addTile('Forma');
const shapes = p.locator('.cx-o--forma');
const a = await shapes.nth(0).boundingBox();
const b = await shapes.nth(1).boundingBox();
// Mover la segunda forma para que su borde izquierdo quede casi alineado con el de la primera.
const sx = b.x + b.width / 2;
const sy = b.y + b.height / 2;
const targetDx = a.x - b.x + 3;
await p.mouse.move(sx, sy);
await p.mouse.down();
await p.mouse.move(sx + targetDx / 2, sy + 120, { steps: 4 });
await p.mouse.move(sx + targetDx, sy + 120, { steps: 4 });
await p.waitForTimeout(80);
const guides = await p.locator('.cx-guide--v').count();
ok('aparece guía vertical al alinear bordes', guides > 0, `(guías ${guides})`);
await p.screenshot({ path: out('04-guias-arrastre') });
await p.mouse.up();
await p.waitForTimeout(80);
const a2 = await shapes.nth(0).boundingBox();
const b2 = await shapes.nth(1).boundingBox();
ok('la alineación se pega al borde (diferencia < 1 px)', Math.abs(a2.x - b2.x) < 1.5, `(dif ${(b2.x - a2.x).toFixed(2)})`);
ok('las guías desaparecen al soltar', (await p.locator('.cx-guide').count()) === 0);

// 8. Móvil: el panel sigue como hoja inferior y el lienzo se ve
const mp = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await mp.goto(`${BASE}/editor`, { waitUntil: 'load' });
await mp.waitForTimeout(400);
await mp.screenshot({ path: out('05-movil-editor') });

await browser.close();
const failed = results.filter((r) => !r[0]).length;
console.log(`\nResultado: ${results.length - failed}/${results.length}`);
console.log(`errores de página: ${JSON.stringify(errors.slice(0, 5))}`);
process.exit(failed || errors.length ? 1 : 0);
