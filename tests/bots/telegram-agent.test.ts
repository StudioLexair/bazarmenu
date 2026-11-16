import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = (request: Request) => Promise<Response>;
let isLexCode: (s:string)=>boolean; let isFolio: (s:string)=>boolean;
let handle: Handler; let calls: Array<{url:string;body:any}>; let failure: string;
let lockHeld=false; let lockExpired=false; let entered:()=>void; let release:()=>void; let waiting:Promise<void>; let gate:Promise<void>;
const env: Record<string,string> = {TELEGRAM_AGENT_TOKEN:'token-agente-ficticio',TELEGRAM_ORDER_TOKEN:'token-pedidos-ficticio',TELEGRAM_WEBHOOK_SECRET:'secreto-agente-ficticio',TELEGRAM_ORDER_WEBHOOK_SECRET:'secreto-pedidos-ficticio',TELEGRAM_INTERNAL_SECRET:'secreto-interno-ficticio',TELEGRAM_ADMIN_CHAT_ID:'123',TELEGRAM_GROUP_ID:'-777',TELEGRAM_ALERT_CHAT_IDS:'123',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'clave-ficticia'};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
async function webhook(bot:string,callback:unknown) {return handle(new Request(`https://example.invalid/?bot=${bot}`,{method:'POST',headers:{'x-telegram-bot-api-secret-token':bot==='pedidos'?env.TELEGRAM_ORDER_WEBHOOK_SECRET:env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({callback_query:callback})}));}
beforeEach(async()=>{
 vi.resetModules();calls=[];failure='';lockHeld=false;lockExpired=false;waiting=new Promise(r=>{entered=r});gate=new Promise(r=>{release=r});
 vi.stubGlobal('Deno',{env:{get:(name:string)=>env[name]},serve:(fn:Handler)=>{handle=fn;}});
 vi.stubGlobal('fetch',vi.fn(async (input:string|URL|Request,init?:RequestInit)=>{
  const url=String(input),body=init?.body?JSON.parse(String(init.body)):null;calls.push({url,body});
  if(url.startsWith('https://api.telegram.org/')){
   if(failure==='answer-network'&&url.endsWith('/answerCallbackQuery')) throw new TypeError('fallo de red simulado');
   if(failure==='edit-network'&&url.endsWith('/editMessageReplyMarkup')) throw new TypeError('fallo de red simulado');
   if(failure==='delete-rejected'&&url.endsWith('/deleteMessage'))return json({ok:false,description:'rechazado'});
   if(failure==='restrict-rejected'&&url.endsWith('/restrictChatMember'))return json({ok:false,description:'rechazado'});
   if(url.endsWith('/getChat'))return json({ok:true,result:{permissions:{can_send_messages:true,can_send_photos:true}}});
   return json({ok:true,result:{message_id:1}});
  }
  if(url.startsWith('https://db.invalid/')){
   if(url.includes('/web_bot_state?chat_id=') && failure.startsWith('cot-')) return json([{action:failure==='cot-folio'?'pub_cot':'pub_cot_last4',payload:failure==='cot-null'?null:{folio:'COT-2026-ABC234'}}]);
   if(url.endsWith('/rpc/get_quote') && failure==='cot-db') return json({message:'error simulado'},500);
   if(url.endsWith('/rpc/get_quote') && failure==='cot-correct') return json([{folio:'COT-2026-ABC234',plan_name:'Plan de prueba',total_cup:1000,expires_at:'2099-01-01T00:00:00Z'}]);
   if(url.includes('/web_bot_state?chat_id=') && failure.startsWith('lookup-missing-')) return json([{action:failure.endsWith('lex')?'pub_lex':'pub_cot',payload:{}}]);
   if(failure==='restrict-rejected'&&url.includes('web_bot_audit?chat_id='))return json([{id:1},{id:2},{id:3}]);
   if((failure==='tick-concurrent'||failure==='tick-db'||failure==='tick-stale') && url.endsWith('/rpc/acquire_bot_tick_lock')) {
    if(lockHeld && !lockExpired) return json(false);
    lockHeld=true; lockExpired=false; return json(true);
   }
   if((failure==='tick-concurrent'||failure==='tick-db'||failure==='tick-stale') && url.includes('/web_bot_tick_locks') && init?.method==='DELETE') {
    lockHeld=false; return json([]);
   }
   if(failure==='tick-db' && url.includes('web_bot_jobs?status=eq.pendiente')) return json({message:'error simulado'},500);
   if(failure==='tick-stale' && url.includes('web_bot_jobs?status=eq.pendiente')) return json([{id:8,kind:'anuncio',body:'Anuncio tras TTL'}]);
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
const assert24h=(now:number,since:number)=>expect(Math.abs((now-since)-86_400_000)).toBeLessThan(1000);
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
 it('recupera el bloqueo si el anterior superó su TTL y procesa el trabajo pendiente',async()=>{
  failure='tick-stale';lockHeld=true;lockExpired=true;
  const response=await handle(new Request('https://example.invalid/?op=tick',{method:'POST',headers:{'x-internal-secret':env.TELEGRAM_INTERNAL_SECRET}}));
  expect(response.status).toBe(200);expect(lockHeld).toBe(false);
  expect(calls.find(c=>c.url.endsWith('/rpc/acquire_bot_tick_lock'))?.body).toMatchObject({p_ttl_seconds:120});
  expect(calls.filter(c=>c.url.endsWith('/sendMessage'))).toHaveLength(1);
 });
 it('permite levantar restricción solo desde chat admin y registra intento',async()=>{
  const request=(chat:number,from:number)=>new Request('https://example.invalid/?bot=agente',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({message:{chat:{id:chat,type:chat===123?'private':'group'},from:{id:from,first_name:'Prueba'},message_id:99,text:'/levantar 555'}})});
  await handle(request(-777,123));expect(calls.some(c=>c.url.endsWith('/restrictChatMember'))).toBe(false);
  calls=[];await handle(request(123,123));const audit=calls.findIndex(c=>c.url.endsWith('/web_bot_audit'));const change=calls.findIndex(c=>c.url.endsWith('/restrictChatMember'));expect(audit).toBeGreaterThanOrEqual(0);expect(change).toBeGreaterThan(audit);expect(calls[change].body.user_id).toBe(555);expect(calls[change].body.permissions.can_send_messages).toBe(true);
 });
 it('no afirma que haya aplicado restricción si Telegram la rechaza',async()=>{
  failure='restrict-rejected';const req=new Request('https://example.invalid/?bot=agente',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({message:{chat:{id:-777,type:'group'},from:{id:555,first_name:'Prueba'},message_id:99,photo:[{}]}})});
  await handle(req);const warning=calls.find(c=>c.url.endsWith('/sendMessage')&&c.body.chat_id===-777);expect(warning?.body.text).not.toMatch(/Quedas restringido|Quedas en pausa/);
 });
 it('no afirma que borró un mensaje si Telegram lo rechazó',async()=>{
  failure='delete-rejected';const req=new Request('https://example.invalid/?bot=agente',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({message:{chat:{id:-777,type:'group'},from:{id:555,first_name:'Prueba'},message_id:99,photo:[{}]}})});
  await handle(req);const warning=calls.find(c=>c.url.endsWith('/sendMessage')&&c.body.chat_id===-777);expect(warning?.body.text).not.toMatch(/se eliminó tu mensaje/i);
 });
 it('consulta avisos en una ventana móvil de 24 horas',async()=>{
  failure='restrict-rejected';const before=Date.now();const req=new Request('https://example.invalid/?bot=agente',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({message:{chat:{id:-777,type:'group'},from:{id:555,first_name:'Prueba'},message_id:99,photo:[{}]}})});
  await handle(req);const query=calls.find(c=>c.url.includes('web_bot_audit?chat_id='))!.url;const since=new URL(query).searchParams.get('created_at')!.slice(4);assert24h(before,new Date(since).getTime());
 });
 it('informa cuando el código LEX válido no existe sin consultar datos externos reales',async()=>{
  for(const [kind,code,expected] of [['lex','LEX-AB12-CD34',/No encontré ese proyecto/]] as const){
   calls=[];failure=`lookup-missing-${kind}`;const req=new Request('https://example.invalid/?bot=agente',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({message:{chat:{id:456,type:'private'},from:{id:456},text:code}})});
   await handle(req);expect(calls.find(c=>c.url.endsWith('/sendMessage'))?.body.text).toMatch(expected);
  }
 });
 it('pide cuatro dígitos antes de consultar una cotización',async()=>{
  failure='cot-folio';const req=new Request('https://example.invalid/?bot=agente',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({message:{chat:{id:456,type:'private'},from:{id:456},text:'cot-2026-abc234'}})});await handle(req);
  expect(calls.some(c=>c.url.includes('/web_quotes?'))).toBe(false);
  expect(calls.find(c=>c.url.endsWith('/web_bot_state?on_conflict=chat_id'))?.body).toMatchObject({action:'pub_cot_last4',payload:{folio:'COT-2026-ABC234'}});
  expect(calls.find(c=>c.url.endsWith('/sendMessage'))?.body.text).toMatch(/últimos cuatro dígitos/i);
 });
 it('usa RPC de la web y audita antes de verificar, sin guardar el teléfono',async()=>{
  failure='cot-correct';const req=new Request('https://example.invalid/?bot=agente',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({message:{chat:{id:456,type:'private'},from:{id:456},text:'1234'}})});await handle(req);
  const a=calls.findIndex(c=>c.url.endsWith('/web_bot_audit')),i=calls.findIndex(c=>c.url.endsWith('/rpc/get_quote'));expect(a).toBeGreaterThanOrEqual(0);expect(i).toBeGreaterThan(a);expect(calls[i].body).toEqual({p_folio:'COT-2026-ABC234',p_last4:'1234'});
  expect(JSON.stringify(calls[a].body)).not.toContain('1234');expect(calls.find(c=>c.url.endsWith('/sendMessage'))?.body.text).toMatch(/Plan de prueba/);
 });
 it('no revela si existe un folio cuando la verificación falla',async()=>{
  failure='cot-wrong';const req=new Request('https://example.invalid/?bot=agente',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({message:{chat:{id:456,type:'private'},from:{id:456},text:'1234'}})});await handle(req);
  expect(calls.find(c=>c.url.endsWith('/sendMessage'))?.body.text).toMatch(/no se pudo verificar/i);expect(calls.some(c=>c.url.includes('/web_quotes?'))).toBe(false);
 });
 it('descarta un estado COT corrupto sin consultar cotizaciones',async()=>{
  failure='cot-null';const req=new Request('https://example.invalid/?bot=agente',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({message:{chat:{id:456,type:'private'},from:{id:456},text:'1234'}})});await handle(req);
  expect(calls.find(c=>c.url.endsWith('/sendMessage'))?.body.text).toMatch(/caducado/i);expect(calls.some(c=>c.url.endsWith('/rpc/get_quote'))).toBe(false);
 });
 it('rechaza números con formato inválido sin llamar a la base de cotizaciones',async()=>{
  failure='cot-wrong';const req=new Request('https://example.invalid/?bot=agente',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({message:{chat:{id:456,type:'private'},from:{id:456},text:'12a4'}})});await handle(req);
  expect(calls.some(c=>c.url.endsWith('/rpc/get_quote'))).toBe(false);expect(calls.find(c=>c.url.endsWith('/sendMessage'))?.body.text).toMatch(/exactamente/i);
 });
 it('no revela si existe un folio cuando la RPC falla y conserva el estado',async()=>{
  failure='cot-db';const req=new Request('https://example.invalid/?bot=agente',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.TELEGRAM_WEBHOOK_SECRET},body:JSON.stringify({message:{chat:{id:456,type:'private'},from:{id:456},text:'1234'}})});await handle(req);
  expect(calls.find(c=>c.url.endsWith('/sendMessage'))?.body.text).toMatch(/no se pudo verificar/i);expect(calls.some(c=>c.url.includes('/web_bot_state?chat_id=eq.') && c.url.includes('expires_at')===false)).toBe(false);
 });
 it('rechaza webhooks sin secreto válido y no realiza llamadas',async()=>{
  const req=new Request('https://example.invalid/?bot=pedidos',{method:'POST',headers:{'x-telegram-bot-api-secret-token':'incorrecto'},body:'{}'});expect((await handle(req)).status).toBe(403);expect(calls).toHaveLength(0);
 });
 it('rechaza operaciones internas sin secreto antes de contactar servicios',async()=>{
  for(const op of ['tick','notify'])expect((await handle(new Request(`https://example.invalid/?op=${op}`,{method:'POST'}))).status).toBe(403);
  expect(calls).toHaveLength(0);
 });
});
