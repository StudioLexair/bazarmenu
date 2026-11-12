import {chromium} from 'playwright';import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:4173';const b=await chromium.launch();const errors=[];
try{
 const ctx=await b.newContext({viewport:{width:1440,height:900}});const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(`${base}/editor`);await p.getByRole('button',{name:'Eliminar todo'}).click();await p.getByRole('button',{name:'Sí, empezar en blanco'}).click();
 for(const name of ['Primero','Segundo']){await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Texto',exact:true}).click();let field=p.locator('.cxe-field:has(span:text-is("Texto")) textarea');await field.fill(name);await field.blur();}
 await p.getByRole('tab',{name:'Añadir'}).click();await p.getByRole('button',{name:'Añadir Carrito',exact:true}).click();
 await p.getByRole('tab',{name:'Capas'}).click();await p.getByRole('checkbox',{name:'Seleccionar Texto 1'}).check();await p.getByRole('checkbox',{name:'Seleccionar Texto 2'}).check();await p.getByRole('button',{name:'Crear contenedor con selección'}).click();
 await p.locator('.cx-page').click({position:{x:10,y:10}});await p.getByRole('tab',{name:'Página',exact:true}).click();await p.getByLabel('Diseño en móvil').selectOption('free');
 await p.getByRole('button',{name:'Probar',exact:true}).click();let d=p.getByRole('group',{name:'Dispositivo de vista previa'});await d.getByRole('button',{name:'Móvil',exact:true}).click();
 assert.equal(await p.getByRole('group',{name:'Contenedor 1'}).count(),0);assert.equal(await p.locator('.cx-o--texto').count(),2);
 const cart=p.getByRole('button',{name:/Carrito, 0 artículos/});assert.equal(await cart.count(),1);assert.equal(await cart.evaluate(e=>getComputedStyle(e).position),'fixed');await cart.click();assert.ok(await p.getByText('Tu carrito',{exact:false}).count()>0);await p.getByRole('button',{name:'Cerrar',exact:true}).click();
 await p.getByRole('button',{name:'Editar',exact:true}).click();await p.getByRole('tab',{name:'Página',exact:true}).click();await p.getByLabel('Diseño en móvil').selectOption('auto');
 await p.getByRole('button',{name:'Probar',exact:true}).click();await d.getByRole('button',{name:'Móvil',exact:true}).click();assert.equal(await p.getByRole('group',{name:'Contenedor 1'}).count(),1);
 assert.deepEqual(errors,[]);console.log('OK modo libre: carrito fijo y contenedores se conservan al regresar a automático');
}finally{await b.close();}
