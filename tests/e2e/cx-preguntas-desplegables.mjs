// Preguntas frecuentes: editor, teclado, responsive y catálogo simulado.
import {chromium} from 'playwright';import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:4173';const b=await chromium.launch();const errors=[];
try{
 const ctx=await b.newContext({viewport:{width:1440,height:900},hasTouch:true});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(`${base}/editor`);await p.getByRole('button',{name:'Eliminar todo'}).click();await p.getByRole('button',{name:'Sí, empezar en blanco'}).click();
 await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Preguntas desplegables',exact:true}).click();
 await p.getByLabel('Título de preguntas').fill('Dudas comunes');await p.getByLabel('Título de preguntas').blur();await p.getByLabel('Pregunta 1',{exact:true}).fill('¿Cuándo llega?');await p.getByLabel('Pregunta 1',{exact:true}).blur();await p.getByLabel('Respuesta 1',{exact:true}).fill('Llegará en dos días.');await p.getByLabel('Respuesta 1',{exact:true}).blur();
 await p.getByRole('button',{name:'Añadir pregunta',exact:true}).click();assert.equal(await p.getByLabel('Pregunta 3',{exact:true}).count(),1);
 await p.getByRole('button',{name:'Quitar pregunta 2'}).click();assert.equal(await p.getByLabel('Pregunta 3',{exact:true}).count(),0);await p.getByRole('button',{name:'Deshacer',exact:true}).click();assert.equal(await p.getByLabel('Pregunta 3',{exact:true}).count(),1);await p.getByRole('button',{name:'Rehacer',exact:true}).click();
 await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Carrito',exact:true}).click();
 await p.waitForFunction(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')||'{}').doc?.pages?.[0]?.objects?.some(o=>o.type==='carrito'));
 const draft=await p.evaluate(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')).doc);const faq=draft.pages[0].objects.find(o=>o.type==='faq_lista');assert.equal(faq.items.length,2);assert.equal(faq.items[0].answer,'Llegará en dos días.');
 await p.reload();await p.locator('.cx-o--faq_lista').waitFor();await p.getByRole('button',{name:'Probar',exact:true}).click();const devices=p.getByRole('group',{name:'Dispositivo de vista previa'});await devices.getByRole('button',{name:'Móvil',exact:true}).click();
 const region=p.getByRole('region',{name:'Dudas comunes'});let details=region.locator('details').first();assert.equal(await details.getAttribute('open'),null);await details.locator('summary').click();assert.notEqual(await details.getAttribute('open'),null);assert.equal(await details.locator('p').innerText(),'Llegará en dos días.');
 await p.screenshot({path:'/home/user/studiolexair-evidencias/preguntas-movil.png',animations:'disabled'});await details.locator('summary').focus();await p.keyboard.press('Enter');assert.equal(await details.getAttribute('open'),null);await p.keyboard.press('Space');assert.notEqual(await details.getAttribute('open'),null);
 assert.equal(await p.getByRole('button',{name:/Carrito, 0 artículos/}).count(),1);
 await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(draft)}));
 const pub=await ctx.newPage();pub.on('pageerror',e=>errors.push(e.message));
 for(const width of [320,390,768,1024]){
  await pub.setViewportSize({width,height:844});await pub.goto(`${base}/catalogo/prueba`);const r=pub.getByRole('region',{name:'Dudas comunes'});await r.waitFor();let d=r.locator('details').first();assert.equal(await d.getAttribute('open'),null);await d.locator('summary').click();assert.equal(await d.locator('p').innerText(),'Llegará en dos días.');assert.ok(await pub.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 const longDoc=structuredClone(draft);longDoc.pages[0].objects.find(o=>o.type==='faq_lista').items[0].answer='Texto largo seguro. '.repeat(38);
 longDoc.pages[0].objects.push({id:'text-follow',type:'texto',x:100,y:1200,w:500,h:120,text:'Contenido siguiente',font:'sans',size:50,bold:true,italic:false,color:'#111827',align:'left'});
 await ctx.unroute('**/functions/v1/catalog-links**');await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(longDoc)}));
 await pub.setViewportSize({width:390,height:844});await pub.goto(`${base}/catalogo/largo`);const longRegion=pub.getByRole('region',{name:'Dudas comunes'});await longRegion.locator('summary').first().click();const rbox=await longRegion.boundingBox(),follow=await pub.locator('.cx-o--texto').boundingBox();assert.ok(follow.y>=rbox.y+rbox.height-1,'la respuesta larga no se solapa con el siguiente objeto');assert.ok(await longRegion.evaluate(el=>el.scrollHeight<=el.clientHeight+1));
 assert.deepEqual(errors,[]);console.log('OK preguntas: crear, borrar, historial, recargar, teclado, móvil y catálogo simulado');
}finally{await b.close();}
