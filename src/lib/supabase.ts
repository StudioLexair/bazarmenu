import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Proyecto Supabase «Studio Lexair». La clave publicable es pública por diseño:
// la seguridad real está en las políticas RLS (ver supabase/supabase_schema.sql).
// Nunca poner aquí la clave secreta (sb_secret_...) ni la service_role.
const officialBazar = import.meta.env.VITE_BAZAR_OFFICIAL === '1';
export const SUPABASE_URL: string =
  import.meta.env.VITE_SUPABASE_URL || (officialBazar ? '' : 'https://ywrspyrplgwxkwdboaiz.supabase.co');
export const SUPABASE_PUBLISHABLE_KEY: string =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || (officialBazar ? '' : 'sb_publishable_wX4mqmMp8mb0C_mc0YwbJw_vprpzMXr');

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return client;
}
