// Diseño adaptable del catálogo y del editor: datos simulados, ningún dato de clientes.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const base = process.env.BASE || 'http://localhost:4173';
const doc = { v:2, name:'Tienda adaptable', whatsapp:'', homeId:'home', pages:[
  { id:'home', name:'Inicio', slug:'inicio', bg:'#fff', height:1800, objects:[
    {id:'bg',type:'fondo',x:0,y:0,w:1200,h:1800,color:'#fff',image:'',fit:'cover',overlay:0},
    {id:'band',type:'forma',x:0,y:0,w:1200,h:640,fill:'#eef4ff',shape:'rect',radius:0},
    {id:'nav',type:'navbar',x:0,y:0,w:1200,h:96,brand:'Tienda',bg:'#fff',color:'#111827',links:[{id:'l1',label:'Catálogo',link:{type:'page',pageId:'shop'}}]},
    {id:'title',type:'texto',x:90,y:160,w:900,h:120,text:'Diseño adaptable',size:72,bold:true,color:'#111827'},
    {id:'subtitle',type:'texto',x:90,y:300,w:900,h:80,text:'Productos para todos',size:30,bold:false,color:'#334155'},
    {id:'button',type:'boton',x:90,y:400,w:280,h:80,label:'Ver catálogo',link:{type:'page',pageId:'shop'}},
    {id:'p1',type:'producto',x:100,y:700,w:320,h:440,name:'Camiseta básica',price:1200,currency:'CUP',note:'Algodón',bg:'#fff',color:'#111827',accent:'#2563eb'},
    {id:'p2',type:'producto',x:450,y:700,w:320,h:440,name:'Gorra',price:600,currency:'CUP',bg:'#fff',color:'#111827',accent:'#0ea5b7'},
    {id:'p3',type:'producto',x:800,y:700,w:320,h:440,name:'Bolso',price:950,currency:'CUP',bg:'#fff',color:'#111827',accent:'#f59e0b'},
    {id:'menu',type:'hamburguesa',x:90,y:1200,w:96,h:96,links:[{id:'m1',label:'Catálogo',link:{type:'page',pageId:'shop'}}]},
    {id:'cart',type:'carrito',x:1000,y:100,w:100,h:100,pos:'br'},
  ]},
  {id:'shop',name:'Catálogo',slug:'catalogo',bg:'#fff',height:900,objects:[{id:'shoptext',type:'texto',x:40,y:40,w:900,h:120,text:'Página catálogo',size:56}]},
]};
const browser = await chromium.launch();
const errors = [];
await mkdir('/home/user/studiolexair-evidencias', {recursive:true});
try {
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  await ctx.route('**/functions/v1/catalog-links**', route => route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(doc)}));
  const page=await ctx.newPage(); page.on('pageerror',e=>errors.push(e.message));
  for (const width of [320,390,600,768,899,900,1440]) {
    await page.setViewportSize({width,height:844});
    await page.goto(`${base}/catalogo/prueba`);
    await page.locator('.cx-o--producto').first().waitFor();
    assert.equal(await page.locator('.cx-flow').count(),width <= 899 ? 1 : 0, `modo ${width}`);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1), `desbordamiento ${width}`);
    if(width<=899) {
      const cards=page.locator('.cx-o--producto'); const a=await cards.nth(0).boundingBox(), b=await cards.nth(1).boundingBox();
      assert.ok(a.width < width*0.7 && Math.abs(a.y-b.y)<2 && b.x>a.x, `columnas ${width}`);
      const menu=await page.locator('.cx-o--hamburguesa').boundingBox();
      assert.ok(menu.width>=44 && menu.width<=60,`menú ${width}: ${menu.width}`);
      const band=await page.locator('.cx-o--flow-band').boundingBox();
      const stageWidth=(await page.locator('.cx-stage').boundingBox()).width;
      assert.ok(band.width>=stageWidth-33,`fondo de sección ${width}: ${band.width} / ${stageWidth}`);
      const title=await page.locator('.cx-o--texto').first().boundingBox();
      assert.ok(title.width<=width,`título ${width}`);
      if(width===390){
        await page.screenshot({path:'/home/user/studiolexair-evidencias/responsive-final-movil.png', animations:'disabled'});
        const cart=page.locator('button[aria-label^="Carrito,"]');
        const before=await cart.getAttribute('aria-label');
        await cards.first().getByRole('button',{name:'Añadir'}).click();
        assert.notEqual(await cart.getAttribute('aria-label'),before);
        const y=(await cart.boundingBox()).y; await page.evaluate(()=>window.scrollTo(0,600));
        assert.ok(Math.abs((await cart.boundingBox()).y-y)<1,'carrito fijo al hacer scroll');
        await page.locator('.cx-o--hamburguesa button').click();
        assert.equal(await page.locator('.cx-menu-panel').getAttribute('aria-hidden'),'false');
        await page.locator('.cx-menu-panel').getByRole('button',{name:'Catálogo'}).click();
        assert.equal(await page.getByText('Página catálogo').count(),1,'menú navega en móvil');
      }
    }
    console.log(`OK ${width}px: distribución y sin desbordamiento`);
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('.cx-flow').waitFor({state:'attached',timeout:5000});
  assert.equal(await page.locator('.cx-flow').count(),1,'reaccionar a cambio de tamaño');
  const editor=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});editor.on('pageerror',e=>errors.push(e.message));
  await editor.goto(`${base}/editor`);await editor.locator('.cxe-canvas').waitFor();
  const widths=await editor.locator('.cxe-canvas').evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth}));
  assert.ok(widths.scroll<=widths.client+1,'editor sin desbordamiento horizontal');
  await editor.screenshot({path:'/home/user/studiolexair-evidencias/editor-responsive-final.png',animations:'disabled'});
  await editor.locator('.cxe-burger').click();
  const panel=await editor.locator('#cxe-panel').boundingBox();
  assert.ok(panel.x<2 && panel.width<390,'panel móvil a la izquierda');
  await editor.locator('.cxe-burger').click();
  await editor.getByRole('button',{name:'Probar',exact:true}).click();
  assert.equal(await editor.locator('.cx-flow').count(),1,'vista de prueba móvil adaptable');
  assert.deepEqual(errors,[]);
  console.log('OK editor móvil: lienzo ajustado, panel izquierdo y vista de prueba adaptable');
} finally {await browser.close();}
