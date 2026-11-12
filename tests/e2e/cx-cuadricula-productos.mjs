// Cuadrícula reutiliza datos de producto; sin tocar catálogos reales.
import {chromium} from 'playwright';import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:4173';const b=await chromium.launch();const errors=[];
try{
 const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(`${base}/editor`);await p.getByRole('button',{name:'Eliminar todo'}).click();await p.getByRole('button',{name:'Sí, empezar en blanco'}).click();
 for(const [name,cat,hide] of [['Camiseta','Ropa',false],['Pantalón','Ropa',false],['Zapato','Calzado',false],['Exclusivo','Oculto',true]]){
  await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Producto',exact:true}).click();
  await p.getByLabel('Nombre del producto').fill(name);await p.getByLabel('Nombre del producto').blur();await p.getByLabel('Categoría del producto').fill(cat);await p.getByLabel('Categoría del producto').blur();
  if(name==='Camiseta'){await p.getByLabel('Tallas disponibles').fill('S\nM');await p.getByLabel('Tallas disponibles').blur();}
  if(hide)await p.getByLabel('Ocultar en móvil').check();
 }
 await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Carrito',exact:true}).click();await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Cuadrícula de productos',exact:true}).click();
 await p.getByLabel('Columnas en escritorio').selectOption('4');
 await p.getByRole('button',{name:'Duplicar',exact:true}).click();assert.equal(await p.locator('.cx-o--cuadricula').count(),1);
 await p.locator('.cx-page').click({position:{x:10,y:10}});await p.getByRole('tab',{name:'Página',exact:true}).click();await p.getByText('Activar buscador y categorías en esta página').click();
 await p.getByRole('tab',{name:'Páginas'}).click();await p.getByRole('button',{name:'+ Nueva página'}).click();await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Ficha de producto',exact:true}).click();await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Carrito',exact:true}).click();
 await p.waitForFunction(()=>{const d=JSON.parse(localStorage.getItem('lx_catalogo_v2')||'{}').doc;return d?.pages?.length===2&&d.pages[1].objects.length===2});
 const draft=await p.evaluate(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')).doc);assert.equal(draft.pages[0].objects.filter(o=>o.type==='cuadricula').length,1);assert.equal(draft.pages[0].objects.filter(o=>o.type==='producto').length,4);
 await p.locator('.cxe-pagesel select').selectOption({label:'Inicio (inicio)'});await p.getByRole('button',{name:'Probar',exact:true}).click();const devices=p.getByRole('group',{name:'Dispositivo de vista previa'});await devices.getByRole('button',{name:'Móvil',exact:true}).click();
 let grid=p.getByRole('region',{name:'Cuadrícula de productos'});assert.equal(await grid.locator('article').count(),3);assert.equal(await p.locator('.cx-o--producto').count(),0);
 let items=grid.locator('.cx-grid-product');const a=await items.nth(0).boundingBox(),c=await items.nth(1).boundingBox();assert.ok(Math.abs(a.y-c.y)<2 && c.x>a.x,'móvil dos columnas');
 await p.screenshot({path:'/home/user/studiolexair-evidencias/cuadricula-productos.png',animations:'disabled'});
 const shirt=items.filter({has:p.getByRole('heading',{name:'Camiseta'})});assert.equal(await shirt.getByRole('button',{name:'Añadir'}).isDisabled(),true);await shirt.getByLabel('Talla de Camiseta').selectOption('M');await shirt.getByRole('button',{name:'Añadir'}).click();await p.getByRole('button',{name:/Carrito, 1 artículos/}).click();assert.match(await p.getByRole('dialog',{name:'Tu carrito'}).innerText(),/Talla: M/);await p.getByRole('button',{name:'Cerrar',exact:true}).click();
 const filters=p.getByRole('region',{name:'Buscar y filtrar productos'});await filters.getByLabel('Categoría').selectOption({label:'Calzado'});assert.equal(await grid.locator('article').count(),1);assert.equal(await grid.locator('h3').innerText(),'Zapato');await grid.locator('article').click({position:{x:10,y:10}});assert.equal(await p.locator('.cx-o--detalle h2').innerText(),'Zapato');
 await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(draft)}));
 const pub=await ctx.newPage();pub.on('pageerror',e=>errors.push(e.message));
 for(const width of [320,390,768,1024]){await pub.setViewportSize({width,height:844});await pub.goto(`${base}/catalogo/prueba`);const g=pub.getByRole('region',{name:'Cuadrícula de productos'});await g.waitFor();assert.equal(await g.locator('article').count(),width<600?3:4);assert.equal(await pub.locator('.cx-o--producto').count(),0);await pub.getByLabel('Buscar productos').fill('pantalon');assert.equal(await g.locator('article').count(),1);assert.match(await g.innerText(),/Pantalón/);assert.ok(await pub.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 const hidden=structuredClone(draft);hidden.pages[0].objects.find(o=>o.type==='cuadricula').responsive={mobile:{hidden:true}};
 await ctx.unroute('**/functions/v1/catalog-links**');await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(hidden)}));await pub.setViewportSize({width:390,height:844});await pub.goto(`${base}/catalogo/oculta`);await pub.locator('.cx-o--producto').first().waitFor();assert.equal(await pub.locator('.cx-o--producto').count(),3);assert.equal(await pub.getByRole('region',{name:'Cuadrícula de productos'}).count(),0);
 const old=structuredClone(draft);old.pages[0].objects=old.pages[0].objects.filter(o=>o.type!=='cuadricula');await ctx.unroute('**/functions/v1/catalog-links**');await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(old)}));await pub.goto(`${base}/catalogo/antiguo`);await pub.locator('.cx-o--producto').first().waitFor();assert.equal(await pub.getByRole('region',{name:'Cuadrícula de productos'}).count(),0);
 assert.deepEqual(errors,[]);console.log('OK cuadrícula: productos únicos, columnas, filtros, variantes, carrito, ficha y catálogo simulado');
}finally{await b.close();}
