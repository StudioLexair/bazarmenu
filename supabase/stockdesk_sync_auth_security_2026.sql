-- Migración StockDesk DB (bfuywgwaabzigghhonyq):
-- 1) Código corto único del negocio (business_code) en pos_accounts_cache para login de empleados en Madre o Hijos.
-- 2) Candado de reuso de Token SDK (bound_device_fingerprint + relink_allowed) en pos_machine_tokens.
-- 3) Tabla pos_staff_accounts sincronizada desde Madre para autenticación de empleados (Madre o Caja hija).

alter table public.pos_accounts_cache
  add column if not exists business_code text;

update public.pos_accounts_cache
set business_code = 'SD-' || upper(substr(md5(owner_user_id::text), 1, 6))
where business_code is null or trim(business_code) = '';

create unique index if not exists pos_accounts_cache_business_code_idx
  on public.pos_accounts_cache (upper(business_code))
  where business_code is not null;

alter table public.pos_machine_tokens
  add column if not exists bound_device_fingerprint text,
  add column if not exists relink_allowed boolean not null default false;

update public.pos_machine_tokens t
set bound_device_fingerprint = d.device_fingerprint
from public.pos_devices d
where t.activated_device_id = d.id
  and (t.bound_device_fingerprint is null or trim(t.bound_device_fingerprint) = '');

create table if not exists public.pos_staff_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null,
  staff_id text not null default '',
  username text not null,
  full_name text not null,
  role_name text not null,
  password_hash text not null default '',
  status text not null default 'active',
  permissions_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists pos_staff_accounts_owner_user_idx
  on public.pos_staff_accounts (owner_user_id, lower(username));

alter table public.pos_staff_accounts enable row level security;
