// Selección por Mayús y movimiento conjunto, sin modificar datos reales.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const b=await chromium.launch();const errors=[];
try {
 const p=await b.newPage({viewport:{width:1440,height:900}});p.on('pageerror',e=>errors.push(e.message));
 await p.goto(`${process.env.BASE||'http://localhost:4173'}/editor`);
 await p.getByRole('button',{name:'Eliminar todo'}).click();await p.getByRole('button',{name:'Sí, empezar en blanco'}).click();
 for(let i=0;i<2;i++){await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Texto',exact:true}).click();}
 const items=p.locator('.cx-o--texto');
 await items.nth(0).click({modifiers:['Shift'],position:{x:10,y:10}});
 assert.equal(await p.locator('.cx-o--texto.is-sel').count(),2,'Mayús agrega a la selección');
 assert.equal(await p.getByRole('checkbox',{name:'Seleccionar Texto 1'}).isChecked(),true);
 assert.equal(await p.getByRole('checkbox',{name:'Seleccionar Texto 2'}).isChecked(),true);
 await p.getByRole('button',{name:'Ajustar: cuadrícula'}).click();
 const getBoxes=()=>Promise.all([0,1].map(i=>items.nth(i).boundingBox()));
 const before=await getBoxes();
 await p.mouse.move(before[0].x+15,before[0].y+15);await p.mouse.down();await p.mouse.move(before[0].x+115,before[0].y+65,{steps:8});await p.mouse.up();
 const after=await getBoxes();
 for(const i of [0,1]) {assert.ok(after[i].x>before[i].x+30,`objeto ${i} se movió`);assert.ok(after[i].y>before[i].y+15,`objeto ${i} bajó`);}
 assert.ok(Math.abs((after[0].x-before[0].x)-(after[1].x-before[1].x))<1,'misma distancia horizontal');
 assert.ok(Math.abs((after[0].y-before[0].y)-(after[1].y-before[1].y))<1,'misma distancia vertical');
 await p.getByRole('button',{name:'Deshacer',exact:true}).click();
 const undone=await getBoxes();assert.ok(undone.every((x,i)=>Math.abs(x.x-before[i].x)<1 && Math.abs(x.y-before[i].y)<1),'un solo deshacer restaura grupo');
 await p.getByRole('button',{name:'Rehacer',exact:true}).click();
 const redone=await getBoxes();assert.ok(redone.every((x,i)=>Math.abs(x.x-after[i].x)<1 && Math.abs(x.y-after[i].y)<1),'rehacer restaura movimiento conjunto');
 await p.screenshot({path:'/home/user/studiolexair-evidencias/seleccion-multiple.png',animations:'disabled'});
 await p.keyboard.press('Escape');assert.equal(await p.locator('.cx-o--texto.is-sel').count(),0,'Escape limpia la selección');
 const m=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});m.on('pageerror',e=>errors.push(e.message));
 await m.goto(`${process.env.BASE||'http://localhost:4173'}/editor`);
 await m.getByRole('button',{name:'Eliminar todo'}).click();await m.getByRole('button',{name:'Sí, empezar en blanco'}).click();
 await m.locator('.cxe-burger').click();
 for(let i=0;i<2;i++){await m.getByRole('tab',{name:'Añadir'}).click();await m.getByRole('button',{name:'Añadir Texto',exact:true}).click();}
 await m.getByRole('tab',{name:'Capas'}).click();
 await m.getByRole('checkbox',{name:'Seleccionar Texto 1'}).check();await m.getByRole('checkbox',{name:'Seleccionar Texto 2'}).check();
 await m.locator('.cxe-burger').click();
 const mobileItems=m.locator('.cx-o--texto'); const mobileBefore=await Promise.all([0,1].map(i=>mobileItems.nth(i).boundingBox()));
 const client=await m.context().newCDPSession(m);const x=mobileBefore[0].x+12,y=mobileBefore[0].y+12;
 await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+35,y:y+25}]});
 await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const mobileAfter=await Promise.all([0,1].map(i=>mobileItems.nth(i).boundingBox()));
 assert.ok(mobileAfter.every((rect,i)=>rect.x>mobileBefore[i].x+10),'grupo se mueve con toque');
 assert.ok(Math.abs((mobileAfter[0].x-mobileBefore[0].x)-(mobileAfter[1].x-mobileBefore[1].x))<1,'grupo conserva posición en móvil');
 assert.deepEqual(errors,[]);console.log('OK selección con Mayús, movimiento conjunto en escritorio y táctil, deshacer/rehacer');
} finally {await b.close();}
