import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { getSupabase } from '../lib/supabase';
import { BazarAdmin } from '../admin/BazarAdmin';
import { AdminToastHost } from '../admin/AdminToast';
import { useBazarHead } from './BazarChrome';

export function BazarAdminPage() {
  useBazarHead('Administración · Bazar');
  const [state,setState]=useState<'loading'|'login'|'denied'|'ready'>('loading');
  const [email,setEmail]=useState(''); const [password,setPassword]=useState('');
  const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  async function check() {
    const sb=getSupabase(); if(!sb){setState('login');setError('Sin conexión.');return;}
    try {
      const {data,error:userError}=await sb.auth.getUser();
      if(userError||!data.user){setState('login');return;}
      // The role is resolved by the database, never by an editable UI field/email.
      const {data:allowed,error:roleError}=await sb.rpc('is_admin');
      if(roleError)throw new Error('No pudimos verificar los permisos.');
      setState(allowed===true?'ready':'denied');
    }catch(err){setState('denied');setError(err instanceof Error?err.message:'Acceso no disponible.');}
  }
  useEffect(()=>{void check();},[]);
  async function login(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError('');
    try {const sb=getSupabase();if(!sb)throw new Error('Sin conexión.');const {error}=await sb.auth.signInWithPassword({email:email.trim(),password});if(error)throw new Error('Credenciales incorrectas.');setPassword('');await check();}
    catch(err){setError(err instanceof Error?err.message:'No se pudo acceder.');}finally{setBusy(false);}}
  return <div className="bazar-market bazar-platform-admin"><header className="bazar-admin-header"><Link to="/">Bazar</Link><strong>Administración</strong><Link to="/panel">Mi negocio</Link></header>
    {state==='loading'?<div className="bazar-admin-gate" role="status">Verificando acceso…</div>:state==='ready'?<main className="bazar-admin-content"><BazarAdmin/><AdminToastHost/></main>:<main className="bazar-admin-gate">
      {state==='denied'?<><h1>Acceso restringido</h1><p>Esta sección requiere permisos de administración.</p><Link to="/panel" className="btn bazar-btn-sky">Volver a mi negocio</Link><button className="btn btn--ghost" onClick={async()=>{await getSupabase()?.auth.signOut();setState('login');}}>Cambiar de cuenta</button></>:<form onSubmit={login} className="bazar-form"><h1>Administración de Bazar</h1><label>Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button type="submit" className="btn bazar-btn-sky" disabled={busy}>{busy?'Verificando…':'Acceder'}</button></form>}
      {error&&<p role="alert">{error}</p>}
    </main>}
  </div>;
}
