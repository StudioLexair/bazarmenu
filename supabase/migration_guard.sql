-- =============================================================================
-- StudioLexair · Blindaje de datos (fase 1 de promts.txt)
-- ESTADO: escrito, NO aplicado. Aplicar solo con autorización explícita.
-- Idempotente. Ejecutar en el SQL Editor de Supabase.
--
-- Qué hace:
--  1) Función lead_text_is_clean(): rechaza etiquetas peligrosas, javascript: y atributos on*=.
--  2) CHECK en web_leads y web_client_requests que usan esa función.
--  3) Nada de esto sustituye a RLS: sigue siendo la defensa real.
-- =============================================================================

-- 1) Texto limpio ------------------------------------------------------------
create or replace function public.lead_text_is_clean(t text)
returns boolean
language sql
immutable
as $$
  select t is null
      or (
        t !~* '<\s*/?\s*(script|iframe|object|embed|svg|img|style|link|meta|base|form)'
        and t !~* 'javascript\s*:'
        and t !~* 'data\s*:\s*text/html'
        and t !~* '\son[a-z]+\s*='
      );
$$;

-- 2) web_leads: texto limpio (los límites de longitud ya existen en supabase_schema.sql) ---
alter table public.web_leads drop constraint if exists web_leads_text_clean_chk;
alter table public.web_leads add constraint web_leads_text_clean_chk check (
  public.lead_text_is_clean(name)
  and public.lead_text_is_clean(phone)
  and public.lead_text_is_clean(email)
  and public.lead_text_is_clean(business)
  and public.lead_text_is_clean(message)
  and public.lead_text_is_clean(plan_code)
  and (modules is null or public.lead_text_is_clean(array_to_string(modules, ' ')))
) not valid;

-- Validar filas existentes (si alguna incumple, el comando falla y no cambia nada).
alter table public.web_leads validate constraint web_leads_text_clean_chk;

-- 3) web_client_requests: texto limpio (los límites de longitud ya existen) ---
alter table public.web_client_requests drop constraint if exists web_client_requests_text_clean_chk;
alter table public.web_client_requests add constraint web_client_requests_text_clean_chk check (
  public.lead_text_is_clean(title)
  and public.lead_text_is_clean(description)
) not valid;

alter table public.web_client_requests validate constraint web_client_requests_text_clean_chk;

-- 4) Comprobación rápida (solo lectura) --------------------------------------
-- select conname, convalidated from pg_constraint
--  where conname in ('web_leads_text_clean_chk', 'web_client_requests_text_clean_chk');
