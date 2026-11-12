// Vista previa por dispositivo y duplicación de páginas, sin datos reales.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
const errors=[];
try {
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(`${process.env.BASE||'http://localhost:4173'}/editor`);
  await p.getByRole('tab',{name:'Páginas'}).click();
  const pageSelector=p.getByLabel('Página que editas');
  const before=await pageSelector.locator('option').count();
  await p.getByRole('button',{name:'Duplicar página Inicio'}).click();
  assert.equal(await pageSelector.locator('option').count(),before+1);
  assert.match(await pageSelector.locator('option:checked').textContent(),/Inicio copia/);
  assert.equal(await p.locator('.cx-o--producto').count(),3,'copia incluye productos');
  await p.keyboard.press('Control+z');
  assert.equal(await pageSelector.locator('option').count(),before,'duplicar se puede deshacer');
  await p.keyboard.press('Control+Shift+z');
  assert.equal(await pageSelector.locator('option').count(),before+1,'duplicar se puede rehacer');
  await p.getByRole('button',{name:'Probar',exact:true}).click();
  const devices=p.getByRole('group',{name:'Dispositivo de vista previa'});
  await devices.getByRole('button',{name:'Móvil',exact:true}).click();
  assert.equal(await p.locator('.cx-flow').count(),1);
  assert.equal(Math.round((await p.locator('.cxe-preview-frame').boundingBox()).width),390);
  assert.equal(await p.locator('.cx-flow').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
  await p.screenshot({path:'/home/user/studiolexair-evidencias/vista-previa-movil.png',animations:'disabled'});
  await devices.getByRole('button',{name:'Tableta'}).click();
  assert.equal(Math.round((await p.locator('.cxe-preview-frame').boundingBox()).width),768);
  assert.equal(await p.locator('.cx-flow').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),3);
  await devices.getByRole('button',{name:'Escritorio'}).click();
  assert.equal(await p.locator('.cx-flow').count(),0);
  assert.deepEqual(errors,[]);
  console.log('OK duplicar página con deshacer/rehacer y vistas móvil, tableta y escritorio');
} finally {await browser.close();}
