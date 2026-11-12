// Geometría independiente en vista de prueba y catálogo público simulado.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.BASE || 'http://localhost:4173';const browser=await chromium.launch();const errors=[];
try {
 const ctx=await browser.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(`${base}/editor`);await p.getByRole('button',{name:'Eliminar todo'}).click();await p.getByRole('button',{name:'Sí, empezar en blanco'}).click();
 await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Texto',exact:true}).click();
 await p.locator('.cxe-field:has(span:text-is("Texto")) textarea').fill('Texto manual');await p.locator('.cxe-field:has(span:text-is("Texto")) textarea').blur();
 const desktop=await p.locator('.cx-o--texto').evaluate(el=>({left:el.style.left,top:el.style.top,width:el.style.width,height:el.style.height}));
 await p.locator('.cx-page').click({position:{x:10,y:10}});await p.getByRole('tab',{name:'Página',exact:true}).click();
 await p.getByLabel('Diseño en móvil').selectOption('free');await p.getByLabel('Diseño en tableta').selectOption('free');
 await p.locator('.cx-o--texto').click({position:{x:10,y:10}});
 for(const [label,value] of [['X en móvil','20'],['Y en móvil','100'],['Ancho libre en móvil','250'],['Alto libre en móvil','80'],['X en tableta','200'],['Y en tableta','150'],['Ancho libre en tableta','300'],['Alto libre en tableta','100']]) {let inp=p.getByLabel(label,{exact:true});await inp.fill(value);await inp.blur();}
 await p.getByRole('button',{name:'Deshacer',exact:true}).click();assert.notEqual(await p.getByLabel('Alto libre en tableta').inputValue(),'100');await p.getByRole('button',{name:'Rehacer',exact:true}).click();assert.equal(await p.getByLabel('Alto libre en tableta').inputValue(),'100');
 assert.deepEqual(await p.locator('.cx-o--texto').evaluate(el=>({left:el.style.left,top:el.style.top,width:el.style.width,height:el.style.height})),desktop);
 await p.waitForFunction(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')||'{}').doc?.pages?.[0]?.objects?.[0]?.responsive?.tablet?.rect?.h===100);
 const draft=await p.evaluate(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')).doc);
 assert.deepEqual(draft.pages[0].objects[0].responsive.mobile.rect,{x:20,y:100,w:250,h:80});assert.deepEqual(draft.pages[0].objects[0].responsive.tablet.rect,{x:200,y:150,w:300,h:100});
 await p.reload();await p.locator('.cx-o--texto').waitFor();
 await p.getByRole('button',{name:'Probar',exact:true}).click();const controls=p.getByRole('group',{name:'Dispositivo de vista previa'});
 const check=async (device,x,y,w,h)=>{await controls.getByRole('button',{name:device,exact:true}).click();const page=p.locator('.cx-page');const pb=await page.boundingBox(),ob=await p.locator('.cx-o--texto').boundingBox();const ref=device==='Móvil'?390:768;const scale=pb.width/ref;for(const [a,b] of [[ob.x-pb.x,x],[ob.y-pb.y,y],[ob.width,w],[ob.height,h]]) assert.ok(Math.abs(a-b*scale)<1.2,`${device}: ${a} vs ${b*scale}`);};
 await check('Móvil',20,100,250,80);await p.screenshot({path:'/home/user/studiolexair-evidencias/modo-libre-movil.png',animations:'disabled'});await check('Tableta',200,150,300,100);
 await controls.getByRole('button',{name:'Escritorio',exact:true}).click();assert.deepEqual(await p.locator('.cx-o--texto').evaluate(el=>({left:el.style.left,top:el.style.top,width:el.style.width,height:el.style.height})),desktop);
 await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(draft)}));
 const pub=await ctx.newPage();pub.on('pageerror',e=>errors.push(e.message));
 for(const [width,ref,x,y,w,h] of [[320,390,20,100,250,80],[390,390,20,100,250,80],[768,768,200,150,300,100]]){
  await pub.setViewportSize({width,height:844});await pub.goto(`${base}/catalogo/prueba`);await pub.locator('.cx-o--texto').waitFor();const pb=await pub.locator('.cx-page').boundingBox(),ob=await pub.locator('.cx-o--texto').boundingBox();const scale=pb.width/ref;
  for(const [a,b] of [[ob.x-pb.x,x],[ob.y-pb.y,y],[ob.width,w],[ob.height,h]]) assert.ok(Math.abs(a-b*scale)<1.2,`${width}: ${a} vs ${b*scale}`);
  assert.ok(await pub.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'sin desbordamiento horizontal');
 }
 await pub.setViewportSize({width:1024,height:844});await pub.goto(`${base}/catalogo/prueba`);await pub.locator('.cx-o--texto').waitFor();assert.equal(await pub.locator('.cx-page.cx-manual').count(),0);
 await p.getByRole('button',{name:'Editar',exact:true}).click();await p.getByRole('tab',{name:'Página',exact:true}).click();await p.getByLabel('Diseño en móvil').selectOption('auto');
 await p.getByRole('button',{name:'Probar',exact:true}).click();await controls.getByRole('button',{name:'Móvil',exact:true}).click();assert.equal(await p.locator('.cx-page.cx-flow').count(),1,'volver a automático');
 await p.getByRole('button',{name:'Editar',exact:true}).click();await p.getByRole('tab',{name:'Página',exact:true}).click();await p.getByLabel('Diseño en móvil').selectOption('free');
 await p.getByRole('button',{name:'Probar',exact:true}).click();await check('Móvil',20,100,250,80);
 assert.deepEqual(errors,[]);console.log('OK modo libre: edición numérica independiente, vista previa, persistencia, catálogo simulado, escala y vuelta a automático');
}finally{await browser.close();}
