// Comprueba la geometría real de las copias en el editor sin datos de usuarios.
import {chromium} from 'playwright';import assert from 'node:assert/strict';
const base=process.env.BASE||'http://localhost:4173';const b=await chromium.launch();
try{
 const p=await b.newPage({viewport:{width:1280,height:900}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(`${base}/catalogo/plantilla`);await p.locator('.template-card').first().waitFor();const slugs=await p.locator('.template-card a').evaluateAll(xs=>xs.map(x=>x.getAttribute('href').split('/').at(-1)));
 for(const slug of slugs){
  await p.goto(`${base}/editor?plantilla=${slug}`);await p.getByRole('button',{name:'Sí, cargar copia'}).click();
  const title=p.locator('.cx-o[data-id="titulo"]'),intro=p.locator('.cx-o[data-id="intro"]'),brand=p.locator('.cx-o[data-id="marca"]'),cart=p.locator('.cx-o[data-id="carrito"]');
  await title.waitFor();const t=await title.locator('div').first().evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);const x=r.getBoundingClientRect();return {top:x.top,bottom:x.bottom}});const i=await intro.boundingBox();const m=await brand.boundingBox(),c=await cart.boundingBox();
  assert.ok(t.bottom<=i.y+1,`${slug}: título se monta en subtítulo (${t.bottom} > ${i.y})`);
  assert.ok(!(m.x<c.x+c.width&&m.x+m.width>c.x&&m.y<c.y+c.height&&m.y+m.height>c.y),`${slug}: carrito tapa marca`);
  const product=p.locator('.cx-o--producto').first();const image=product.locator('article > div').first();assert.ok((await image.boundingBox()).height>90,`${slug}: imagen demasiado pequeña`);
  const heading=product.locator('h3');assert.equal(await heading.evaluate(el=>getComputedStyle(el).whiteSpace),'normal');
  if(slug==='reposteria') await p.screenshot({path:'/home/user/studiolexair-evidencias/plantilla-editor-corregida.png',fullPage:false,animations:'disabled'});
 }
 await p.getByRole('tab',{name:'Página',exact:true}).click();const height=p.getByLabel('Altura de la página (diseño)');
 const ratio=await height.evaluate(el=>{const c=s=>s.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});const l=a=>.2126*a[0]+.7152*a[1]+.0722*a[2];const s=getComputedStyle(el),a=l(c(s.color)),b=l(c(s.backgroundColor));return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)});assert.ok(ratio>=4.5);
 const redo=p.getByRole('button',{name:'Rehacer'});assert.equal(await redo.isDisabled(),true);assert.equal(await redo.evaluate(el=>getComputedStyle(el).opacity),'1');const disabledRatio=await redo.evaluate(el=>{const c=s=>s.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});const l=a=>.2126*a[0]+.7152*a[1]+.0722*a[2];const s=getComputedStyle(el),a=l(c(s.color)),b=l(c(s.backgroundColor));return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)});assert.ok(disabledRatio>=4.5,`contraste de Rehacer deshabilitado: ${disabledRatio}`);assert.deepEqual(errors,[]);console.log('OK copias: 12 plantillas sin solapamiento, carrito, tarjetas, contraste y carga');
}finally{await b.close()}
