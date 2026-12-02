// Registro ligero de auditoría administrativa en /admin (public.web_admin_audit).
import { getSupabase } from './supabase';

export interface AdminAuditRow {
  id: number;
  actor_email: string | null;
  section: string;
  action: string;
  detail: string;
  created_at: string;
}

export async function logAdminAction(section: string, action: string, detail = ''): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  try {
    if (import.meta.env.VITE_BAZAR_OFFICIAL === '1') {
      const { data } = await sb.auth.getSession();
      if (data.session) await fetch('/api/audit', { method:'POST', headers:{'content-type':'application/json',Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify({section,action,detail}) });
      return;
    }
    const auth = sb.auth as { getUser?: () => Promise<{ data?: { user?: { email?: string | null } } }> };
    const u = typeof auth.getUser === 'function' ? await auth.getUser().catch(() => null) : null;
    const actorEmail = u?.data?.user?.email ?? null;
    await sb.from('web_admin_audit').insert({
      actor_email: actorEmail,
      section: section.slice(0, 40),
      action: action.slice(0, 60),
      detail: detail.slice(0, 500),
    });
  } catch {
    /* La auditoría nunca bloquea la operación principal */
  }
}
