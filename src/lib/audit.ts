// Auditoría administrativa exclusiva de Bazarmenu mediante su API de servidor.
import { getSupabase } from './supabase';
export async function logAdminAction(section: string, action: string, detail = ''): Promise<void> {
  const sb = getSupabase(); if (!sb) return;
  try {
    const { data } = await sb.auth.getSession();
    if (data.session) await fetch('/api/audit', { method:'POST', headers:{'content-type':'application/json',Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify({section,action,detail}) });
  } catch { /* La auditoría nunca bloquea la operación principal. */ }
}
