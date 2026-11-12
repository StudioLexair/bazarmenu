// Galería y presentación de oferta: editor, persistencia y catálogo público simulado.
import {chromium} from 'playwright';import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:4173';const b=await chromium.launch();const errors=[];
try{
 const ctx=await b.newContext({viewport:{width:1440,height:900},hasTouch:true});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(`${base}/editor`);await p.getByRole('button',{name:'Eliminar todo'}).click();await p.getByRole('button',{name:'Sí, empezar en blanco'}).click();
 await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Producto',exact:true}).click();
 await p.getByLabel('Nombre del producto').fill('Gorra');await p.getByLabel('Nombre del producto').blur();
 await p.getByLabel('Precio',{exact:true}).fill('600');await p.getByLabel('Precio',{exact:true}).blur();
 await p.getByLabel('Precio anterior (opcional)').fill('900');await p.getByLabel('Precio anterior (opcional)').blur();await p.getByLabel('Etiqueta del producto').selectOption('oferta');
 async function png(color){const data=await p.evaluate(color=>{const c=document.createElement('canvas');c.width=80;c.height=80;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,80,80);return c.toDataURL('image/png').split(',')[1]},color);return Buffer.from(data,'base64');}
 const [red,blue]=await Promise.all([png('red'),png('blue')]);
 await p.locator('.cxe-field:has(span:text-is("Foto del producto")) input[type=file]').setInputFiles({name:'principal.png',mimeType:'image/png',buffer:red});
 await p.waitForFunction(()=>!!JSON.parse(localStorage.getItem('lx_catalogo_v2')||'{}').doc?.pages?.[0]?.objects?.[0]?.image);
 await p.locator('.cxe-field:has(span:text-is("Añadir foto a la galería")) input[type=file]').setInputFiles({name:'extra.png',mimeType:'image/png',buffer:blue});
 await p.getByRole('button',{name:'Quitar foto adicional 1'}).waitFor();
 await p.waitForFunction(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')||'{}').doc?.pages?.[0]?.objects?.[0]?.gallery?.length===1);
 await p.getByRole('tab',{name:'Páginas'}).click();await p.getByRole('button',{name:'+ Nueva página'}).click();await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Ficha de producto',exact:true}).click();await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Carrito',exact:true}).click();
 await p.waitForFunction(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')||'{}').doc?.pages?.length===2);
 const draft=await p.evaluate(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')).doc);const product=draft.pages[0].objects[0];
 assert.equal(product.previousPrice,900);assert.equal(product.badge,'oferta');assert.equal(product.gallery.length,1);
 await p.locator('.cxe-pagesel select').selectOption({label:'Inicio (inicio)'});await p.getByRole('button',{name:'Probar',exact:true}).click();
 assert.equal(await p.locator('.cx-o--producto .cx-product-badge').textContent(),'Oferta');assert.equal(await p.locator('.cx-o--producto del').textContent(),'900 CUP');
 await p.locator('.cx-o--producto article').click({position:{x:20,y:20}});
 await p.getByRole('button',{name:'Ver foto 2'}).click();assert.equal(await p.getByRole('button',{name:'Ver foto 2'}).getAttribute('aria-pressed'),'true');
 const image=p.locator('.cx-product-gallery-main');assert.equal(await image.getAttribute('aria-label'),'Gorra, foto 2 de 2');
 await image.evaluate(el=>{const t=(x)=>new Touch({identifier:1,target:el,clientX:x,clientY:50});el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[t(100)],changedTouches:[t(100)]}));el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[],changedTouches:[t(170)]}));});assert.equal(await p.getByRole('button',{name:'Ver foto 1'}).getAttribute('aria-pressed'),'true');
 assert.equal(await p.locator('.cx-o--detalle del').textContent(),'900 CUP');await p.getByRole('button',{name:'Añadir al pedido'}).click();
 await p.getByRole('button',{name:/Carrito, 1 artículos/}).click();assert.ok((await p.getByRole('dialog',{name:'Tu carrito'}).innerText()).includes('600 CUP'));assert.ok(!(await p.getByRole('dialog',{name:'Tu carrito'}).innerText()).includes('900 CUP'));await p.getByRole('button',{name:'Cerrar',exact:true}).click();
 await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(draft)}));
 const pub=await ctx.newPage();pub.on('pageerror',e=>errors.push(e.message));
 for(const width of [320,390,768,1024]){await pub.setViewportSize({width,height:844});await pub.goto(`${base}/catalogo/prueba`);await pub.locator('.cx-o--producto article').waitFor();assert.equal(await pub.locator('.cx-o--producto del').textContent(),'900 CUP');await pub.locator('.cx-o--producto article').click({position:{x:15,y:15}});await pub.getByRole('button',{name:'Ver foto 2'}).click();assert.equal(await pub.getByRole('button',{name:'Ver foto 2'}).getAttribute('aria-pressed'),'true');assert.ok(await pub.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));if(width===390)await pub.screenshot({path:'/home/user/studiolexair-evidencias/producto-galeria.png',animations:'disabled'});}
 assert.deepEqual(errors,[]);console.log('OK producto: galería accesible y táctil, oferta, persistencia, carrito y catálogo simulado');
}finally{await b.close();}
