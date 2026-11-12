// Compartir producto usando únicamente catálogos y enlaces simulados.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = process.env.BASE || 'http://localhost:4173';
const browser = await chromium.launch();
try {
 const ctx = await browser.newContext({viewport:{width:1440,height:900}});
 const errors=[]; const editor=await ctx.newPage(); editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto(`${base}/editor`); await editor.getByRole('button',{name:'Eliminar todo'}).click(); await editor.getByRole('button',{name:'Sí, empezar en blanco'}).click();
 await editor.getByRole('tab',{name:'Añadir'}).click(); await editor.getByRole('button',{name:'Añadir Producto',exact:true}).click();
 await editor.getByLabel('Nombre del producto').fill('Sombrero de prueba'); await editor.getByLabel('Nombre del producto').blur();
 await editor.getByRole('tab',{name:'Páginas'}).click(); await editor.getByRole('button',{name:'+ Nueva página'}).click(); await editor.getByRole('tab',{name:'Añadir'}).click(); await editor.getByRole('button',{name:'Añadir Ficha de producto',exact:true}).click();
 await editor.waitForFunction(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')||'{}').doc?.pages?.length===2 && JSON.parse(localStorage.getItem('lx_catalogo_v2')).doc.pages[1].objects.some(o=>o.type==='detalle'));
 const doc=await editor.evaluate(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')).doc); const id=doc.pages[0].objects.find(o=>o.type==='producto').id;
 await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(doc)}));
 const p=await ctx.newPage();await p.setViewportSize({width:390,height:844});p.on('pageerror',e=>errors.push(e.message));
 await p.goto(`${base}/catalogo/s01-ejemplo?origen=prueba`);await p.locator('.cx-o--producto article').click({position:{x:10,y:10}});
 const detail=p.locator('.cx-o--detalle');await detail.getByRole('heading',{name:'Sombrero de prueba'}).waitFor();
 const link=await detail.getByLabel('Enlace del producto').inputValue();assert.equal(link,`${base}/catalogo/s01-ejemplo#producto=${encodeURIComponent(id)}`);
 await detail.getByLabel('Enlace del producto').focus();assert.equal(await detail.getByLabel('Enlace del producto').evaluate(e=>e.selectionEnd-e.selectionStart),link.length);
 await p.evaluate(() => { Object.defineProperty(navigator,'share',{configurable:true,value:undefined});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async (text)=>{window.__copied=text;}}}); });
 await detail.getByRole('button',{name:'Compartir producto'}).click();await detail.getByRole('status').getByText('Enlace copiado.').waitFor();assert.equal(await p.evaluate(()=>window.__copied),link);
 await p.evaluate(() => { Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async ()=>{throw new Error('denied')}}}); });await detail.getByRole('button',{name:'Compartir producto'}).click();await detail.getByRole('status').getByText('Selecciona y copia el enlace.').waitFor();
 await p.evaluate(() => { Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.__shared=data.url;}}); });await detail.getByRole('button',{name:'Compartir producto'}).click();assert.equal(await p.evaluate(()=>window.__shared),link);
 await p.screenshot({path:'/home/user/studiolexair-evidencias/compartir-producto.png',animations:'disabled'});
 const visitor=await ctx.newPage();await visitor.setViewportSize({width:390,height:844});visitor.on('pageerror',e=>errors.push(e.message));await visitor.goto(link);await visitor.getByRole('heading',{name:'Sombrero de prueba'}).waitFor();await visitor.reload();await visitor.getByRole('heading',{name:'Sombrero de prueba'}).waitFor();
 await visitor.locator('.cx-o--detalle').getByRole('button',{name:/Volver/}).click();await visitor.locator('.cx-o--producto').waitFor();
 await visitor.goBack();await visitor.getByRole('heading',{name:'Sombrero de prueba'}).waitFor();await visitor.goForward();await visitor.locator('.cx-o--producto').waitFor();
 await visitor.goto(`${base}/catalogo/prueba#producto=no-existe`);await visitor.locator('.cx-o--producto').waitFor();
 await visitor.goto(`${base}/catalogo/prueba#producto=%E0%A4%A`);await visitor.locator('.cx-o--producto').waitFor();
 for(const width of [320,390,768,1024]){await visitor.setViewportSize({width,height:844});await visitor.goto(link);await visitor.getByRole('heading',{name:'Sombrero de prueba'}).waitFor();assert.ok(await visitor.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 await ctx.unroute('**/functions/v1/catalog-links**');doc.pages[0].objects.find(o=>o.id===id).hidden=true;
 await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(doc)}));await visitor.goto(link);await visitor.reload();await visitor.waitForTimeout(300);assert.equal(await visitor.getByRole('heading',{name:'Sombrero de prueba'}).count(),0);
 assert.deepEqual(errors,[]);console.log('OK compartir: enlace directo, token, sin parámetros, navegación, recarga, inválidos, ocultación y tamaños');
} finally {await browser.close();}
