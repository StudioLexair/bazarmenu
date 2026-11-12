// Filtros de productos de una página; catálogo simulado, sin datos de clientes.
import {chromium} from 'playwright';import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:4173';const b=await chromium.launch();const errors=[];
try{
 const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(`${base}/editor`);await p.getByRole('button',{name:'Eliminar todo'}).click();await p.getByRole('button',{name:'Sí, empezar en blanco'}).click();
 for(const [name,cat,hide] of [['Camiseta básica','Ropa',false],['Zapato azul','Calzado',false],['Sombrero secreto','Exclusivo',true]]){
  await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Producto',exact:true}).click();
  await p.getByLabel('Nombre del producto').fill(name);await p.getByLabel('Nombre del producto').blur();await p.getByLabel('Categoría del producto').fill(cat);await p.getByLabel('Categoría del producto').blur();if(hide)await p.getByLabel('Ocultar en móvil').check();
 }
 await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Carrito',exact:true}).click();
 await p.locator('.cx-page').click({position:{x:10,y:10}});await p.getByRole('tab',{name:'Página',exact:true}).click();
 await p.getByText('Activar buscador y categorías en esta página').click();
 await p.waitForFunction(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')||'{}').doc?.pages?.[0]?.productFilters===true);
 const draft=await p.evaluate(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')).doc);assert.deepEqual(draft.pages[0].objects.filter(o=>o.type==='producto').map(o=>o.category),['Ropa','Calzado','Exclusivo']);
 await p.getByRole('button',{name:'Probar',exact:true}).click();const devices=p.getByRole('group',{name:'Dispositivo de vista previa'});await devices.getByRole('button',{name:'Móvil',exact:true}).click();
 const bar=p.getByRole('region',{name:'Buscar y filtrar productos'});assert.equal(await bar.getByRole('status').innerText(),'2 productos encontrados');assert.equal(await p.locator('.cx-o--producto').count(),2);
 assert.equal(await bar.getByRole('option',{name:'Exclusivo'}).count(),0,'categoría oculta no se ofrece en móvil');
 await bar.getByLabel('Buscar productos').fill('CAMISETA BASICA');assert.equal(await p.locator('.cx-o--producto').count(),1);assert.match(await p.locator('.cx-o--producto').innerText(),/Camiseta básica/);
 await bar.getByLabel('Categoría').selectOption({label:'Calzado'});assert.equal(await p.locator('.cx-o--producto').count(),0);assert.equal(await bar.getByRole('status').innerText(),'0 productos encontrados');
 await bar.getByLabel('Buscar productos').fill('');assert.equal(await p.locator('.cx-o--producto').count(),1);assert.match(await p.locator('.cx-o--producto').innerText(),/Zapato azul/);await p.screenshot({path:'/home/user/studiolexair-evidencias/buscador-categorias.png',animations:'disabled'});
 assert.equal(await p.getByRole('button',{name:/Carrito, 0 artículos/}).count(),1);await p.locator('.cx-o--producto').getByRole('button',{name:'Añadir',exact:true}).click();await p.getByRole('button',{name:/Carrito, 1 artículos/}).click();assert.match(await p.getByRole('dialog',{name:'Tu carrito'}).innerText(),/Zapato azul/);await p.getByRole('button',{name:'Cerrar',exact:true}).click();
 await devices.getByRole('button',{name:'Escritorio',exact:true}).click();assert.equal(await bar.getByRole('option',{name:'Exclusivo'}).count(),1);
 await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(draft)}));
 const pub=await ctx.newPage();pub.on('pageerror',e=>errors.push(e.message));
 for(const width of [320,390,768,1024]){
  await pub.setViewportSize({width,height:844});await pub.goto(`${base}/catalogo/prueba`);await pub.locator('.cx-o--producto').first().waitFor();let f=pub.getByRole('region',{name:'Buscar y filtrar productos'});
  assert.equal(await pub.locator('.cx-o--producto').count(),width<600?2:3);await f.getByLabel('Buscar productos').fill('camiseta BASICA');assert.equal(await pub.locator('.cx-o--producto').count(),1);await f.getByLabel('Buscar productos').fill('nada existe');assert.equal(await f.getByRole('status').innerText(),'0 productos encontrados');assert.equal(await pub.locator('.cx-o--producto').count(),0);assert.ok(await pub.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 // Un documento anterior sin la opción no muestra los controles.
 const old=structuredClone(draft);delete old.pages[0].productFilters;await ctx.unroute('**/functions/v1/catalog-links**');await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(old)}));await pub.goto(`${base}/catalogo/antiguo`);await pub.locator('.cx-o--producto').first().waitFor();assert.equal(await pub.getByRole('region',{name:'Buscar y filtrar productos'}).count(),0);
 assert.deepEqual(errors,[]);console.log('OK búsqueda y categorías: editor, acentos, visibilidad por dispositivo, carrito y catálogo público simulado');
}finally{await b.close();}
