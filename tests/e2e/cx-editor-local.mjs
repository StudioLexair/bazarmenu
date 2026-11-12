// Prueba local del editor de catálogo (vite preview en 4173). Capturas en shots-cx/.
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:4173';
const out = (n) => `/home/user/e2e-tools/shots-cx/${n}.png`;
const res = []; const ok = (n, c, extra = '') => { res.push(c); console.log(`${c ? 'OK  ' : 'FAIL'} ${n} ${extra}`); };
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errs = [];
try {
  // ---- Escritorio ----
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|supabase|CORS|net::ERR/i.test(m.text())) errs.push(m.text()); });
  await p.goto(`${BASE}/editor`, { waitUntil: 'load' });
  await p.waitForSelector('.cxe-canvas', { timeout: 15000 });
  await p.screenshot({ path: out('01-editor-inicio') });
  const objs0 = await p.locator('.cx-o').count();
  ok('carga la demostración con objetos', objs0 >= 8, `(${objs0})`);

  // Panel plegable con la hamburguesa
  await p.click('.cxe-burger');
  ok('hamburguesa oculta el panel', !(await p.locator('.cxe-panel').isVisible()));
  await p.screenshot({ path: out('02-panel-cerrado') });
  await p.click('.cxe-burger');
  ok('hamburguesa vuelve a mostrar el panel', await p.locator('.cxe-panel').isVisible());

  // Eliminar todo → lienzo en blanco → Fondo
  await p.click('button:has-text("Eliminar todo")');
  await p.click('button:has-text("Sí, empezar en blanco")');
  await p.waitForTimeout(200);
  ok('lienzo en blanco sin objetos', (await p.locator('.cx-o').count()) === 0);
  await p.screenshot({ path: out('03-lienzo-blanco') });

  // Añadir Fondo arrastrando la ficha al lienzo (HTML5 DnD)
  const tile = p.locator('.cxe-tile[aria-label="Añadir Fondo"]');
  const box = await p.locator('.cx-page').boundingBox();
  await tile.dragTo(p.locator('.cx-page'), { targetPosition: { x: box.width / 2, y: 80 } });
  await p.waitForTimeout(250);
  ok('arrastrar Fondo al lienzo lo añade', (await p.locator('.cx-o--fondo').count()) === 1);

  // Fondo: color y selección
  await p.click('.cxe-tabs button:has-text("Añadir")');
  await p.click('.cxe-tile[aria-label="Añadir Texto"]');
  await p.waitForTimeout(150);
  ok('tocar Texto lo añade y abre Objeto', (await p.locator('.cx-o--texto').count()) === 1 && (await p.locator('.cxe-tab, .cxe-tabs button.is-on').first().textContent()).includes('Objeto'));
  await p.locator('textarea').first().fill('Hola, mi tienda');
  await p.waitForTimeout(150);
  ok('el texto cambia en el lienzo', (await p.locator('.cx-o--texto').first().textContent()).includes('Hola, mi tienda'));
  await p.locator('.cxe-field:has(span:text-is("Tamaño")) input').fill('90');
  await p.locator('.cxe-field:has(span:text-is("Tamaño")) input').blur();
  await p.screenshot({ path: out('04-texto-editado') });

  // Mover el texto arrastrando (en la pantalla)
  const t = await p.locator('.cx-o--texto').first().boundingBox();
  await p.mouse.move(t.x + 40, t.y + 30);
  await p.mouse.down();
  await p.mouse.move(t.x + 140, t.y + 110, { steps: 8 });
  await p.mouse.up();
  const t2 = await p.locator('.cx-o--texto').first().boundingBox();
  ok('arrastrar mueve el objeto (con imán de cuadrícula)', t2.x - t.x > 60 && t2.y - t.y > 60, `(dx ${Math.round(t2.x - t.x)}, dy ${Math.round(t2.y - t.y)})`);

  // Redimensionar con la esquina
  const h = await p.locator('.cx-handle--se').boundingBox();
  await p.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await p.mouse.down();
  await p.mouse.move(h.x + h.width / 2 + 120, h.y + h.height / 2 + 40, { steps: 6 });
  await p.mouse.up();
  const t3 = await p.locator('.cx-o--texto').first().boundingBox();
  ok('esquina redimensiona el objeto', t3.width > t2.width + 60, `(${Math.round(t2.width)} → ${Math.round(t3.width)})`);

  // Deshacer
  await p.keyboard.press('Control+z');
  await p.waitForTimeout(100);
  const t4 = await p.locator('.cx-o--texto').first().boundingBox();
  ok('Ctrl+Z deshace el redimensionado', Math.abs(t4.width - t2.width) < 3);

  // Botón enlazado a una página nueva
  await p.click('.cxe-tabs button:has-text("Añadir")');
  await p.click('.cxe-tile[aria-label="Añadir Botón"]');
  await p.locator('.cxe-field:has(span:text-is("Texto del botón")) input').fill('Ver tienda');
  await p.locator('.cxe-field:has(span:text-is("Texto del botón")) input').blur();
  // Páginas: crear una nueva
  await p.click('.cxe-tabs button:has-text("Páginas")');
  await p.click('button:has-text("+ Nueva página")');
  await p.waitForTimeout(150);
  const pageName = await p.locator('.cxe-pages li.is-on input[aria-label="Nombre de la página"]').inputValue();
  ok('nueva página creada y abierta', pageName.startsWith('Página'), `(${pageName})`);
  await p.locator('.cxe-pages li.is-on input[aria-label="Nombre de la página"]').fill('Tienda');
  await p.locator('.cxe-pages li.is-on input[aria-label="Nombre de la página"]').blur();
  // Volver a la página inicial y enlazar el botón a «Tienda»
  await p.selectOption('.cxe-pagesel select', { label: 'Inicio (inicio)' }).catch(async () => {
    const v = await p.locator('.cxe-pagesel select option').first().getAttribute('value');
    await p.selectOption('.cxe-pagesel select', v);
  });
  await p.waitForTimeout(150);
  await p.locator('.cx-o--boton').first().click();
  const tiendaVal = await p.locator('select[aria-label="Destino del enlace"] option', { hasText: 'Ir a escena: Tienda' }).first().getAttribute('value');
  await p.locator('.cxe-field:has(span:text-is("Ir a")) select').selectOption(tiendaVal);
  await p.waitForTimeout(150);
  ok('botón enlazado a la página Tienda', (await p.locator('.cxe-field:has(span:text-is("Ir a")) select').inputValue()).startsWith('page:'));
  await p.screenshot({ path: out('05-boton-enlazado') });

  // Modo prueba: el botón lleva a Tienda y el carrito funciona
  await p.click('button:has-text("Probar")');
  await p.waitForTimeout(150);
  await p.screenshot({ path: out('06-probar-inicio') });

  // Carrito: añadir producto desde el catálogo del demo (ya no está en blanco) → en la página Tienda
  await p.click('button:has-text("Editar")');
  await p.click('.cxe-burger').catch(() => {});
  await p.click('button:has-text("Eliminar todo")');
  await p.click('button:has-text("Cargar demostración")');
  await p.waitForTimeout(150);
  await p.click('button:has-text("Probar")');
  await p.waitForTimeout(150);
  await p.locator('.cx-o--producto button:has-text("Añadir")').first().click();
  await p.locator('.cx-o--producto button:has-text("Añadir")').nth(1).click();
  await p.waitForTimeout(150);
  ok('carrito suma productos', (await p.locator('button[aria-label^="Carrito,"] span').first().textContent()) === '2');
  await p.locator('button[aria-label^="Carrito,"]').first().click();
  await p.waitForTimeout(150);
  ok('carrito abre el resumen', await p.locator('.cx-drawer').isVisible());
  await p.screenshot({ path: out('07-carrito') });
  await p.locator('.cx-drawer button:has-text("Vaciar")').click().catch(() => {});

  // Navegación del menú en modo prueba
  await p.locator('.cx-drawer-bg').first().click({ force: true }).catch(() => {});
  await p.locator('.cx-nav button:has-text("Catálogo")').first().click();
  await p.waitForTimeout(150);
  ok('el menú cambia de página', (await p.locator('.cx-o--producto').count()) >= 3 && (await p.locator('.cx-o--texto').first().textContent()).includes('Catálogo'));
  await p.screenshot({ path: out('08-probar-catalogo') });

  // ---- Móvil ----
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const mp = await m.newPage();
  mp.on('pageerror', (e) => errs.push('m:' + e.message));
  await mp.goto(`${BASE}/editor`, { waitUntil: 'load' });
  await mp.waitForSelector('.cxe-canvas', { timeout: 15000 });
  ok('móvil: panel cerrado al cargar', !(await mp.locator('.cxe-panel').isVisible()));
  await mp.screenshot({ path: out('09-movil-editor') });
  await mp.click('.cxe-burger');
  await mp.waitForTimeout(150);
  await mp.screenshot({ path: out('10-movil-panel') });
  ok('móvil: el panel se abre con la hamburguesa', await mp.locator('.cxe-panel').isVisible());
  await mp.click('.cxe-burger');
  await mp.click('button:has-text("Probar")');
  await mp.waitForTimeout(200);
  await mp.screenshot({ path: out('11-movil-probar') });
} catch (e) {
  console.log('ERROR', e.message.slice(0, 400));
  process.exitCode = 1;
} finally {
  await browser.close();
  console.log(`Resultado: ${res.filter(Boolean).length}/${res.length}`);
  console.log('errores de página:', errs.slice(0, 8));
  if (res.some(r => !r) || errs.length) process.exitCode = 1;
}
