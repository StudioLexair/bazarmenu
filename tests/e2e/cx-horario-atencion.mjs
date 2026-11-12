// Hora y zona del negocio controladas, catálogo público simulado.
import {chromium} from 'playwright';import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:4173';const b=await chromium.launch();const errors=[];
try{
 const ctx=await b.newContext({viewport:{width:1440,height:900},timezoneId:'UTC'});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.clock.install({time:new Date('2026-11-09T10:00:00Z')});
 await p.goto(`${base}/editor`);await p.getByRole('button',{name:'Eliminar todo'}).click();await p.getByRole('button',{name:'Sí, empezar en blanco'}).click();await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Horario de atención',exact:true}).click();
 const zone=p.getByLabel('Zona horaria del negocio');await zone.fill('Europe/Madrid');await zone.blur();
 await p.getByLabel('Abrir Lunes').check();await p.getByLabel('Apertura Lunes').fill('09:00');await p.getByLabel('Apertura Lunes').blur();await p.getByLabel('Cierre Lunes').fill('18:00');await p.getByLabel('Cierre Lunes').blur();
 await p.getByLabel('Abrir Domingo').check();await p.getByLabel('Apertura Domingo').fill('22:00');await p.getByLabel('Apertura Domingo').blur();await p.getByLabel('Cierre Domingo').fill('02:00');await p.getByLabel('Cierre Domingo').blur();
 await p.waitForFunction(()=>{const o=JSON.parse(localStorage.getItem('lx_catalogo_v2')||'{}').doc?.pages?.[0]?.objects?.[0];return o?.days?.[6]?.end==='02:00' && o.timeZone==='Europe/Madrid'});
 const draft=await p.evaluate(()=>JSON.parse(localStorage.getItem('lx_catalogo_v2')).doc);const h=draft.pages[0].objects[0];assert.equal(h.days[0].enabled,true);assert.equal(h.days[6].end,'02:00');
 await p.getByRole('button',{name:'Probar',exact:true}).click();const controls=p.getByRole('group',{name:'Dispositivo de vista previa'});await controls.getByRole('button',{name:'Móvil',exact:true}).click();
 const hours=p.getByRole('region',{name:'Horario de atención'});assert.equal(await hours.getByRole('status').innerText(),'Abierto ahora');assert.match(await hours.innerText(),/Zona horaria: Europe\/Madrid/);assert.match(await hours.innerText(),/22:00 – 02:00 \(día siguiente\)/);
 await p.screenshot({path:'/home/user/studiolexair-evidencias/horario-movil.png',animations:'disabled'});
 await p.clock.fastForward('08:00:00');await hours.getByText('Cerrado ahora').waitFor();assert.equal(await hours.getByRole('status').innerText(),'Cerrado ahora');
 await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(draft)}));
 const pub=await ctx.newPage();pub.on('pageerror',e=>errors.push(e.message));await pub.clock.install({time:new Date('2026-11-09T10:00:00Z')});
 for(const width of [320,390,768,1024]){await pub.setViewportSize({width,height:844});await pub.goto(`${base}/catalogo/prueba`);const h=pub.getByRole('region',{name:'Horario de atención'});await h.waitFor();assert.equal(await h.getByRole('status').innerText(),'Abierto ahora');assert.ok(await pub.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 await pub.clock.fastForward('08:00:00');await pub.getByRole('region',{name:'Horario de atención'}).getByText('Cerrado ahora').waitFor();assert.equal(await pub.getByRole('region',{name:'Horario de atención'}).getByRole('status').innerText(),'Cerrado ahora');
 const invalid=structuredClone(draft);invalid.pages[0].objects[0].timeZone='No/Existe';await ctx.unroute('**/functions/v1/catalog-links**');await ctx.route('**/functions/v1/catalog-links**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:JSON.stringify(invalid)}));await pub.goto(`${base}/catalogo/invalido`);assert.equal(await pub.getByRole('region',{name:'Horario de atención'}).getByRole('status').innerText(),'Horario no válido');
 assert.deepEqual(errors,[]);console.log('OK horario: edición, zona, turnos nocturnos, abierto/cerrado en reloj simulado y catálogo simulado');
}finally{await b.close();}
