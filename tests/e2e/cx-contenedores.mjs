// Contenedor responsive con datos locales y catálogo público simulado.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:4173';const b=await chromium.launch();const errors=[];
try {
 const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(`${base}/editor`);await p.getByRole('button',{name:'Eliminar todo'}).click();await p.getByRole('button',{name:'Sí, empezar en blanco'}).click();
 for(const name of ['Primero','Segundo']){await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Texto',exact:true}).click();const field=p.locator('.cxe-field:has(span:text-is("Texto")) textarea');await field.fill(name);await field.blur();}
 const original=await p.locator('.cx-o--texto').evaluateAll(es=>es.map(e=>({left:e.style.left,top:e.style.top})));
 await p.getByRole('tab',{name:'Capas'}).click();await p.getByRole('checkbox',{name:'Seleccionar Texto 1'}).check();await p.getByRole('checkbox',{name:'Seleccionar Texto 2'}).check();
 await p.getByRole('button',{name:'Crear contenedor con selección'}).click();
 assert.equal(await p.getByText('Contenedor 1',{exact:true}).count(),1);
 await p.getByLabel('Distribución de Contenedor 1').selectOption('row');await p.getByLabel('Separación de Contenedor 1').selectOption('24');
 assert.deepEqual(await p.locator('.cx-o--texto').evaluateAll(es=>es.map(e=>({left:e.style.left,top:e.style.top}))),original,'escritorio no cambió');
 await p.waitForFunction(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')||'{}').doc?.pages?.[0]?.flowGroups?.[0]?.gap===24);
 const draft=await p.evaluate(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')).doc);
 assert.equal(draft.pages[0].flowGroups[0].direction,'row');
 await p.getByRole('button',{name:'Probar',exact:true}).click();
 const devices=p.getByRole('group',{name:'Dispositivo de vista previa'});await devices.getByRole('button',{name:'Móvil',exact:true}).click();
 const group=p.getByRole('group',{name:'Contenedor 1'});assert.equal(await group.locator('.cx-o--texto').count(),2);
 let boxes=await Promise.all([0,1].map(i=>group.locator('.cx-o--texto').nth(i).boundingBox()));
 assert.ok(Math.abs(boxes[0].y-boxes[1].y)<2 && boxes[1].x>boxes[0].x,'fila adaptable en móvil');
 assert.ok(await p.locator('.cx-stage').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await p.screenshot({path:'/home/user/studiolexair-evidencias/contenedor-movil.png',animations:'disabled'});
 await devices.getByRole('button',{name:'Escritorio',exact:true}).click();assert.equal(await p.getByRole('group',{name:'Contenedor 1'}).count(),0);
 await p.getByRole('button',{name:'Editar',exact:true}).click();await p.getByRole('button',{name:'Quitar Contenedor 1'}).click();
 assert.equal(await p.getByText('Contenedor 1',{exact:true}).count(),0);
 await p.getByRole('button',{name:'Deshacer',exact:true}).click();assert.equal(await p.getByText('Contenedor 1',{exact:true}).count(),1,'deshacer restaura contenedor');
 await p.getByRole('tab',{name:'Páginas'}).click();await p.getByRole('button',{name:'Duplicar página Inicio'}).click();
 await p.getByRole('tab',{name:'Capas'}).click();assert.equal(await p.getByText('Contenedor 1',{exact:true}).count(),1,'duplicar copia contenedor');
 await p.getByRole('button',{name:'Probar',exact:true}).click();await devices.getByRole('button',{name:'Móvil',exact:true}).click();
 assert.equal(await p.getByRole('group',{name:'Contenedor 1'}).locator('.cx-o--texto').count(),2,'copia apunta a objetos copiados');
 await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(draft)}));
 const pub=await ctx.newPage();pub.on('pageerror',e=>errors.push(e.message));
 for(const width of [320,390,768,1024]){await pub.setViewportSize({width,height:844});await pub.goto(`${base}/catalogo/prueba`);await pub.locator('.cx-o--texto').first().waitFor();assert.equal(await pub.getByRole('group',{name:'Contenedor 1'}).count(),width<900?1:0,`grupo público ${width}`);assert.ok(await pub.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 assert.deepEqual(errors,[]);console.log('OK contenedores: creación, fila móvil, escritorio intacto, persistencia, duplicación, deshacer y catálogo simulado');
}finally{await b.close();}
