// Capas, selección múltiple, alineación y distribución: solo datos locales.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:4173';
const browser=await chromium.launch(); const errors=[];
try {
 const p=await browser.newPage({viewport:{width:1440,height:900}});p.on('pageerror',e=>errors.push(e.message));
 await p.goto(`${base}/editor`);await p.getByRole('button',{name:'Eliminar todo'}).click();await p.getByRole('button',{name:'Sí, empezar en blanco'}).click();
 for(let i=0;i<3;i++){await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Texto',exact:true}).click();}
 await p.getByRole('tab',{name:'Capas'}).click();
 for(let i=1;i<=3;i++) await p.getByRole('checkbox',{name:`Seleccionar Texto ${i}`}).check();
 assert.equal(await p.locator('.cx-o--texto.is-sel').count(),3,'selección múltiple visible');
 await p.getByRole('button',{name:'Distribuir vertical'}).click();
 const items=p.locator('.cx-o--texto');
 let boxes=await Promise.all([0,1,2].map(i=>items.nth(i).boundingBox()));
 const gap1=boxes[1].y-(boxes[0].y+boxes[0].height),gap2=boxes[2].y-(boxes[1].y+boxes[1].height);
 assert.ok(Math.abs(gap1-gap2)<2,'distribución vertical uniforme');
 await p.getByRole('button',{name:'Arriba',exact:true}).click();
 boxes=await Promise.all([0,1,2].map(i=>items.nth(i).boundingBox()));
 assert.ok(boxes.every(b=>Math.abs(b.y-boxes[0].y)<1),'alineación superior');
 await p.getByRole('button',{name:'Deshacer',exact:true}).click();
 boxes=await Promise.all([0,1,2].map(i=>items.nth(i).boundingBox()));
 assert.ok(Math.abs(boxes[0].y-boxes[2].y)>10,'se puede deshacer la alineación');
 await p.getByRole('button',{name:'Bloquear Texto 1'}).click();
 assert.equal(await p.getByRole('checkbox',{name:'Seleccionar Texto 1'}).isDisabled(),true);
 assert.equal(await items.first().evaluate(el=>el.classList.contains('is-locked')),true);
 await p.getByRole('button',{name:'Ocultar Texto 2'}).click();
 assert.equal(await p.locator('.cx-o--texto').count(),2,'la capa oculta no se muestra');
 await p.getByRole('button',{name:'Probar',exact:true}).click();
 assert.equal(await p.locator('.cx-o--texto').count(),2,'capa oculta tampoco aparece en vista pública');
 await p.getByRole('button',{name:'Editar',exact:true}).click();
 await p.getByRole('button',{name:'Mostrar Texto 2'}).click();
 await p.getByRole('button',{name:'Desbloquear Texto 1'}).click();
 assert.equal(await p.locator('.cx-o--texto').count(),3);
 await p.screenshot({path:'/home/user/studiolexair-evidencias/capas-editor.png',animations:'disabled'});
 await p.reload();await p.getByRole('tab',{name:'Capas'}).click();
 assert.equal(await p.getByRole('checkbox',{name:'Seleccionar Texto 1'}).isDisabled(),false,'el desbloqueo persiste');
 const m=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});m.on('pageerror',e=>errors.push(e.message));
 await m.goto(`${base}/editor`);await m.locator('.cxe-burger').click();await m.getByRole('tab',{name:'Capas'}).click();
 assert.ok((await m.locator('#cxe-panel').boundingBox()).x<2,'panel a la izquierda en móvil');
 assert.ok(await m.getByRole('list',{name:'Lista de capas'}).isVisible());
 assert.equal(await m.getByRole('button',{name:/Ocultar Carrito/}).count(),0,'el carrito no puede ocultarse');
 assert.deepEqual(errors,[]);
 console.log('OK capas: selección múltiple, distribución, alineación, deshacer, ocultar, bloqueo y móvil');
} finally {await browser.close();}
