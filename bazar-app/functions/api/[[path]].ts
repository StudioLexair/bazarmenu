type Statement={bind:(...args:unknown[])=>Statement;first:<T=Record<string,unknown>>()=>Promise<T|null>;run:()=>Promise<unknown>};
type Database={prepare:(sql:string)=>Statement};
type Env={CORE_URL:string;CORE_PUBLIC_KEY:string;SERVICES_URL:string;SERVICES_SECRET_KEY:string;D1_API_ORIGIN?:string;DIRECTORY?:Database;SEARCH?:Database;ANALYTICS?:Database;AUDIT?:Database;NOTIFICATIONS?:Database;AGENT_HISTORY?:Database;IMPORTS?:Database;EXPORTS?:Database;WEBHOOKS?:Database;ARCHIVE?:Database};
type Context={request:Request;env:Env};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store'}});
async function user(request:Request,env:Env){
 const authorization=request.headers.get('authorization')||'';
 if(!authorization.startsWith('Bearer '))return null;
 const r=await fetch(env.CORE_URL+'/auth/v1/user',{headers:{apikey:env.CORE_PUBLIC_KEY,Authorization:authorization}});
 if(!r.ok)return null;const data=await r.json() as {id?:string};return data.id?{id:data.id,authorization}:null;
}
async function isAdmin(auth:{authorization:string},env:Env){
 const r=await fetch(env.CORE_URL+'/rest/v1/rpc/is_admin',{method:'POST',headers:{apikey:env.CORE_PUBLIC_KEY,Authorization:auth.authorization,'content-type':'application/json'},body:'{}'});
 return r.ok&&await r.json()===true;
}
async function services(env:Env,path:string,method='GET',body?:unknown){
 const r=await fetch(env.SERVICES_URL+'/rest/v1/'+path,{method,headers:{apikey:env.SERVICES_SECRET_KEY,Authorization:'Bearer '+env.SERVICES_SECRET_KEY,'content-type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body)});
 if(!r.ok)throw new Error('Servicios temporalmente no disponibles.');return r.status===204?null:await r.json();
}
export async function onRequest({request,env}:Context):Promise<Response>{
 const path=new URL(request.url).pathname;
 try{
  if(path==='/api/health'&&request.method==='GET')return json({service:'bazar-menu-oficial',status:'ok',infrastructure:'owned',database_partition:'core-and-services'});
  const auth=await user(request,env);if(!auth)return json({error:'Sesión requerida.'},401);
  // D1 belongs to the official Bazar account. The retained Pages hostname is
  // in the legacy account: relay these admin APIs server-to-server, preserving
  // core user authorization. No service key or D1 data is sent to the browser.
  if(!env.AUDIT && env.D1_API_ORIGIN &&
    ((path==='/api/infra'&&request.method==='GET')||(path==='/api/audit'&&request.method==='POST'))){
   const origin=new URL(env.D1_API_ORIGIN);
   if(origin.origin!=='https://bazar-menu-oficial.pages.dev'||new URL(request.url).hostname===origin.hostname)return json({error:'Configuración de infraestructura inválida.'},503);
   if(!await isAdmin(auth,env))return json({error:'Acceso restringido.'},403);
   const body=request.method==='POST'?await request.text():undefined;
   if(body&&new TextEncoder().encode(body).length>4096)return json({error:'Solicitud demasiado grande.'},413);
   const upstream=await fetch(origin.origin+path,{method:request.method,headers:{Authorization:auth.authorization,'content-type':'application/json'},body,redirect:'manual'});
   if(upstream.status>=300&&upstream.status<400)return json({error:'Infraestructura temporalmente no disponible.'},503);
   return new Response(upstream.body,{status:upstream.status,headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store'}});
  }
  if(path==='/api/infra'&&request.method==='GET'){
   if(!await isAdmin(auth,env))return json({error:'Acceso restringido.'},403);
   const checks=[];
   // At most one active D1 connection at a time; avoid exceeding per-invocation limits.
   for(const binding of ['DIRECTORY','SEARCH','ANALYTICS','AUDIT','NOTIFICATIONS','AGENT_HISTORY','IMPORTS','EXPORTS','WEBHOOKS','ARCHIVE'] as const){
    const db=env[binding];
    if(!db){checks.push({binding,ready:false,note:'not_bound_in_this_deployment'});continue;}
    const row=await db.prepare("select version from schema_migrations where version='001'").first();checks.push({binding,ready:!!row});
   }
   const secondary=await services(env,'bazar_infrastructure_events?select=id&limit=1');
   return json({d1:checks,core:true,services:Array.isArray(secondary),r2:'pending_activation'});
  }
  if(path==='/api/audit'&&request.method==='POST'){
   if(!await isAdmin(auth,env))return json({error:'Acceso restringido.'},403);
   if(Number(request.headers.get('content-length')||0)>4096)return json({error:'Solicitud demasiado grande.'},413);
   const b=await request.json() as Record<string,unknown>;
   const action=String(b.action||'').slice(0,60);if(!action)return json({error:'Acción requerida.'},400);
   const details={actor_id:auth.id,section:String(b.section||'').slice(0,40),detail:String(b.detail||'').slice(0,500)};
   if(env.AUDIT){
    await env.AUDIT.prepare('insert into operational_events(id,actor_id,event_type,details_json,created_at) values(?,?,?,?,?)').bind(crypto.randomUUID(),auth.id,action,JSON.stringify(details),new Date().toISOString()).run();
    return json({ok:true,store:'d1'});
   }
   await services(env,'bazar_infrastructure_events','POST',{event_type:action,details});
   return json({ok:true,store:'services'});
  }
  if(path==='/api/support'&&request.method==='GET'){
   const rows=await services(env,'bazar_support_tickets?owner_id=eq.'+encodeURIComponent(auth.id)+'&select=id,business_id,subject,status,created_at&order=created_at.desc&limit=50');return json({tickets:rows});
  }
  if(path==='/api/support'&&request.method==='POST'){
   if(Number(request.headers.get('content-length')||0)>8192)return json({error:'Solicitud demasiado grande.'},413);
   const b=await request.json() as Record<string,unknown>;const business=String(b.business_id||'');const subject=String(b.subject||'').trim();const body=String(b.body||'').trim();
   if(!/^[0-9a-f-]{36}$/i.test(business)||subject.length<3||subject.length>160||body.length<1||body.length>5000)return json({error:'Revisa el negocio, asunto y mensaje.'},400);
   const owned=await fetch(env.CORE_URL+'/rest/v1/bazar_businesses?id=eq.'+encodeURIComponent(business)+'&owner_id=eq.'+auth.id+'&select=id',{headers:{apikey:env.CORE_PUBLIC_KEY,Authorization:auth.authorization}});
   if(!owned.ok)return json({error:'No pudimos comprobar el negocio.'},503);
   const owners=await owned.json() as unknown[];if(!owners.length)return json({error:'No tienes acceso a ese negocio.'},403);
   const id=await services(env,'rpc/bazar_create_support_ticket','POST',{p_owner:auth.id,p_business:business,p_subject:subject,p_body:body});return json({id},201);
  }
  return json({error:'Ruta no encontrada.'},404);
 }catch(error){console.error('Bazar API failure',error instanceof Error?error.message:'unknown');return json({error:'No pudimos completar la solicitud. Inténtalo de nuevo.'},503);}
}
