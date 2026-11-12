// Ajustes independientes en editor y catálogo simulado; sin publicar datos reales.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const b=await chromium.launch();const errors=[];const base=process.env.BASE||'http://localhost:4173';
try {
 const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(`${base}/editor`);await p.getByRole('button',{name:'Eliminar todo'}).click();await p.getByRole('button',{name:'Sí, empezar en blanco'}).click();
 for(const name of ['Primero','Segundo']){
   await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Texto',exact:true}).click();
   await p.locator('.cxe-field:has(span:text-is("Texto")) textarea').fill(name);
   await p.locator('.cxe-field:has(span:text-is("Texto")) textarea').blur();
 }
 const items=p.locator('.cx-o--texto');await items.first().click({position:{x:10,y:10}});
 await p.getByLabel('Ocultar en móvil').check();
 await items.nth(1).click({position:{x:10,y:10}});
 await p.getByLabel('Orden en tableta').selectOption('first');
 await p.getByLabel('Ancho en tableta').selectOption('50');
 await p.waitForFunction(()=>!!localStorage.getItem('lx_catalogo_v2'));
 const draft=await p.evaluate(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')).doc);
 const saved=draft.pages[0].objects.filter(o=>o.type==='texto');
 assert.equal(saved[0].responsive.mobile.hidden,true);assert.equal(saved[1].responsive.tablet.width,50);
 await p.getByRole('button',{name:'Probar',exact:true}).click();
 const group=p.getByRole('group',{name:'Dispositivo de vista previa'});
 await group.getByRole('button',{name:'Móvil',exact:true}).click();
 assert.equal(await p.locator('.cx-o--texto').count(),1);
 assert.equal(await p.getByText('Segundo',{exact:true}).count(),1);
 await group.getByRole('button',{name:'Tableta',exact:true}).click();
 assert.equal(await p.locator('.cx-o--texto').count(),2);
 assert.equal(await p.locator('.cx-o--texto').first().innerText(),'Segundo');
 const stage=(await p.locator('.cx-stage').boundingBox()).width;
 const second=(await p.locator('.cx-o--texto').first().boundingBox()).width;
 assert.ok(second/stage>0.46 && second/stage<0.51,`ancho tableta ${second}/${stage}`);
 await p.screenshot({path:'/home/user/studiolexair-evidencias/ajustes-tableta.png',animations:'disabled'});
 await group.getByRole('button',{name:'Escritorio',exact:true}).click();
 assert.equal(await p.locator('.cx-o--texto').count(),2);
 const textXs=await p.locator('.cx-o--texto').evaluateAll(es=>es.map(e=>e.style.width));
 assert.ok(textXs.every(x=>!x.includes('%')),'geometría escritorio intacta');
 await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(draft)}));
 const pub=await ctx.newPage();pub.on('pageerror',e=>errors.push(e.message));
 for(const [width,expected] of [[390,1],[768,2],[1024,2]]){
   await pub.setViewportSize({width,height:844});await pub.goto(`${base}/catalogo/prueba`);await pub.locator('.cx-o--texto').first().waitFor();
   assert.equal(await pub.locator('.cx-o--texto').count(),expected,`visibilidad pública ${width}`);
   if(width===768){assert.equal(await pub.locator('.cx-o--texto').first().innerText(),'Segundo');const r=await pub.locator('.cx-o--texto').first().boundingBox();const stage=(await pub.locator('.cx-stage').boundingBox()).width;assert.ok(r.width/stage>0.46&&r.width/stage<0.51);}
 }
 assert.deepEqual(errors,[]);console.log('OK ajustes independientes móvil/tableta, vista previa, persistencia y catálogo simulado');
} finally {await b.close();}
