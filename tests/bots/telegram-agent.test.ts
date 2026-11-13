import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = (request: Request) => Promise<Response>;
let isLexCode: (s:string)=>boolean; let isFolio: (s:string)=>boolean;
let handle: Handler; let calls: Array<{url:string;body:any}>; let failure: string;
let lockHeld=false; let entered:()=>void; let release:()=>void; let waiting:Promise<void>; let gate:Promise<void>;
const env: Record<string,string> = {TELEGRAM_AGENT_TOKEN:'token-agente-ficticio',TELEGRAM_ORDER_TOKEN:'token-pedidos-ficticio',TELEGRAM_WEBHOOK_SECRET:'secreto-agente-ficticio',TELEGRAM_ORDER_WEBHOOK_SECRET:'secreto-pedidos-ficticio',TELEGRAM_INTERNAL_SECRET:'secreto-interno-ficticio',TELEGRAM_ADMIN_CHAT_ID:'123',TELEGRAM_ALERT_CHAT_IDS:'123',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'clave-ficticia'};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
async function webhook(bot:string,callback:unknown) {return handle(new Request(`https://example.invalid/?bot=${bot}`,{method:'POST',headers:{'x-telegram-bot-api-secret-token':bot==='pedidos'?env.TELEGRAM_ORDER_WEBHOOK_SECRET:env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({callback_query:callback})}));}
beforeEach(async()=>{
 vi.resetModules();calls=[];failure='';lockHeld=false;waiting=new Promise(r=>{entered=r});gate=new Promise(r=>{release=r});
 vi.stubGlobal('Deno',{env:{get:(name:string)=>env[name]},serve:(fn:Handler)=>{handle=fn;}});
 vi.stubGlobal('fetch',vi.fn(async (input:string|URL|Request,init?:RequestInit)=>{
  const url=String(input),body=init?.body?JSON.parse(String(init.body)):null;calls.push({url,body});
  if(url.startsWith('https://api.telegram.org/')){
   if(failure==='answer-network'&&url.endsWith('/answerCallbackQuery')) throw new TypeError('fallo de red simulado');
   if(failure==='edit-network'&&url.endsWith('/editMessageReplyMarkup')) throw new TypeError('fallo de red simulado');
   return json({ok:true,result:{message_id:1}});
  }
  if(url.startsWith('https://db.invalid/')){
   if((failure==='tick-concurrent'||failure==='tick-db') && url.includes('/web_bot_tick_locks')) {
    if(init?.method==='POST') {if(lockHeld)return json([]);lockHeld=true;return json([{lock_key:'tick'}]);}
    if(init?.method==='DELETE') {lockHeld=false;return json([]);}
   }
   if(failure==='tick-db' && url.includes('web_bot_jobs?status=eq.pendiente')) return json({message:'error simulado'},500);
   if(failure==='tick-concurrent' && url.includes('web_bot_jobs?status=eq.pendiente')) {entered();await gate;return json([{id:7,kind:'anuncio',body:'Anuncio simulado'}]);}
   if(failure==='db'&&url.includes('web_orders')) return json({message:'error simulado'},500);
   if(failure==='edit-network'&&url.includes('web_orders')) return json([{id:'pedido-simulado'}]);
   return json([]);
  }
  throw new Error('Red externa bloqueada en la prueba');
 }));
 const module = await import('../../supabase/functions/telegram-agent/index.ts');isLexCode=module.isLexCode;isFolio=module.isFolio;
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
const id='11111111-1111-4111-8111-111111111111';
describe('telegram-agent: transporte y botones',()=>{
 it('contesta el callback de pedidos aunque falle la base de datos',async()=>{
  failure='db';expect((await webhook('pedidos',{id:'c1',from:{id:123},message:{chat:{id:123},message_id:1},data:`o:c:${id}`})).status).toBe(200);
  expect(calls.filter(c=>c.url.endsWith('/answerCallbackQuery'))).toHaveLength(1);
  expect(calls.find(c=>c.url.endsWith('/answerCallbackQuery'))?.body.text).toMatch(/error|intenta|no se pudo/i);
 });
 it('continúa la acción pública aunque falle la respuesta al callback',async()=>{
  failure='answer-network';await webhook('agente',{id:'c2',from:{id:456},message:{chat:{id:456},message_id:2},data:'pub:lex'});
  expect(calls.some(c=>c.url.endsWith('/web_bot_state?on_conflict=chat_id'))).toBe(true);
  expect(calls.some(c=>c.url.endsWith('/sendMessage'))).toBe(true);
 });
 it('contesta el callback aunque falle la edición de botones',async()=>{
  failure='edit-network';await webhook('pedidos',{id:'c3',from:{id:123},message:{chat:{id:123},message_id:1},data:`o:c:${id}`});
  expect(calls.filter(c=>c.url.endsWith('/answerCallbackQuery'))).toHaveLength(1);
 });
 it('solo permite modificar pedidos desde el chat privado de administración',async()=>{
  await webhook('pedidos',{id:'c4',from:{id:123},message:{chat:{id:-456},message_id:1},data:`o:c:${id}`});
  expect(calls.some(c=>c.url.includes('/web_orders?'))).toBe(false);
  expect(calls.find(c=>c.url.endsWith('/answerCallbackQuery'))?.body.text).toMatch(/no autorizado/i);
 });
 it('audita el intento antes de cambiar un pedido y no confirma cambios inexistentes',async()=>{
  await webhook('pedidos',{id:'c5',from:{id:123},message:{chat:{id:123},message_id:1},data:`o:c:${id}`});
  const audit=calls.findIndex(c=>c.url.endsWith('/web_bot_audit')); const update=calls.findIndex(c=>c.url.includes('/web_orders?'));
  expect(audit).toBeGreaterThanOrEqual(0);expect(audit).toBeLessThan(update);
  expect(calls.find(c=>c.url.endsWith('/answerCallbackQuery'))?.body.text).toMatch(/no se pudo|ya|no existe/i);
 });
 it('no acepta una tasa de botón fuera de los límites',async()=>{
  await webhook('agente',{id:'c6',from:{id:123},message:{chat:{id:123},message_id:1},data:'tasa:set:999999'});
  expect(calls.some(c=>c.url.includes('web_site_settings?on_conflict'))).toBe(false);
 });
 it('valida el código LEX de acuerdo con el formato hexadecimal de la base',()=>{
  expect(isLexCode('LEX-AB12-CD34')).toBe(true);expect(isLexCode('LEX-ZZ12-CD34')).toBe(false);expect(isLexCode('LEX-AB12-CD3')).toBe(false);
  expect(isFolio('COT-2026-ABC234')).toBe(true);expect(isFolio('COT-2026-OLI001')).toBe(false);
 });
 it('un segundo tick simultáneo no procesa el mismo trabajo',async()=>{
  failure='tick-concurrent';const request=()=>new Request('https://example.invalid/?op=tick',{method:'POST',headers:{'x-internal-secret':env.TELEGRAM_INTERNAL_SECRET}});
  const first=handle(request());await waiting;const second=handle(request());await new Promise(r=>setTimeout(r,20));release();await Promise.all([first,second]);
  expect(calls.filter(c=>c.url.endsWith('/sendMessage'))).toHaveLength(1);
 });
 it('libera el bloqueo e informa error si falla la base durante tick',async()=>{
  failure='tick-db';const response=await handle(new Request('https://example.invalid/?op=tick',{method:'POST',headers:{'x-internal-secret':env.TELEGRAM_INTERNAL_SECRET}}));
  expect(response.status).toBe(500);expect(lockHeld).toBe(false);expect(calls.some(c=>c.url.includes('/web_bot_tick_locks?lock_key=eq.tick&owner=eq.'))).toBe(true);
 });
 it('rechaza operaciones internas sin secreto antes de contactar servicios',async()=>{
  for(const op of ['tick','notify'])expect((await handle(new Request(`https://example.invalid/?op=${op}`,{method:'POST'}))).status).toBe(403);
  expect(calls).toHaveLength(0);
 });
});
