-- =============================================================================
-- StudioLexair · Configuración editable de rangos de embajadores (x2: 6.000 - 10.000 CUP)
-- Idempotente. Guarda los 5 rangos oficiales en web_site_settings ('ambassador_tiers')
-- y actualiza ambassador_tier() / ambassador_rank() para leerlos en vivo desde /admin.
-- =============================================================================

-- 1) Validador SQL del JSON de rangos (exactamente 5 rangos válidos y positivos).
create or replace function public.ambassador_tiers_are_valid(p_val jsonb)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  v_item jsonb;
  v_idx integer := 0;
  v_prev_min integer := -1;
  v_rank integer;
  v_min integer;
  v_cup integer;
  v_name text;
begin
  if p_val is null or jsonb_typeof(p_val) <> 'array' or jsonb_array_length(p_val) <> 5 then
    return false;
  end if;
  for v_item in select * from jsonb_array_elements(p_val) loop
    v_idx := v_idx + 1;
    if jsonb_typeof(v_item) <> 'object' then return false; end if;
    if jsonb_typeof(v_item->'rank') <> 'number'
      or jsonb_typeof(v_item->'minPaid') <> 'number'
      or jsonb_typeof(v_item->'cup') <> 'number'
      or jsonb_typeof(v_item->'name') <> 'string' then
      return false;
    end if;
    begin
      v_rank := (v_item->>'rank')::integer;
      v_min := (v_item->>'minPaid')::integer;
      v_cup := (v_item->>'cup')::integer;
    exception when others then
      return false;
    end;
    v_name := btrim(v_item->>'name');
    if v_rank <> v_idx then return false; end if;
    if v_idx = 1 and v_min <> 0 then return false; end if;
    if v_min <= v_prev_min or v_min < 0 or v_min > 1000 then return false; end if;
    if v_cup < 500 or v_cup > 500000 then return false; end if;
    if char_length(v_name) < 2 or char_length(v_name) > 40 or not public.lead_text_is_clean(v_name) then
      return false;
    end if;
    v_prev_min := v_min;
  end loop;
  return true;
end;
$$;

-- 2) Valor inicial x2 en web_site_settings ('ambassador_tiers'):
--    0-2 pagados: 6.000 · 3-5: 7.000 · 6-9: 8.000 · 10-14: 9.000 · 15+: 10.000 CUP.
insert into public.web_site_settings (key, value)
values (
  'ambassador_tiers',
  '[
    {"rank":1,"name":"Inicial","minPaid":0,"cup":6000},
    {"rank":2,"name":"Bronce","minPaid":3,"cup":7000},
    {"rank":3,"name":"Plata","minPaid":6,"cup":8000},
    {"rank":4,"name":"Oro","minPaid":10,"cup":9000},
    {"rank":5,"name":"Máximo Élite","minPaid":15,"cup":10000}
  ]'::jsonb
)
on conflict (key) do nothing;

alter table public.web_site_settings drop constraint if exists web_site_settings_ambassador_tiers_chk;
alter table public.web_site_settings add constraint web_site_settings_ambassador_tiers_chk check (
  key <> 'ambassador_tiers' or public.ambassador_tiers_are_valid(value)
);

-- 3) Funciones en vivo para web_referrals_stage_guard() (leídas desde web_site_settings con respaldo x2).
create or replace function public.ambassador_tier(p_paid integer)
returns integer
language sql
stable
set search_path = public
as $$
  with cfg as (
    select value
    from public.web_site_settings
    where key = 'ambassador_tiers'
    limit 1
  ),
  tiers as (
    select
      (e->>'minPaid')::integer as min_paid,
      (e->>'cup')::integer as cup
    from cfg, jsonb_array_elements(cfg.value) as e
  )
  select coalesce(
    (select cup from tiers where greatest(0, coalesce(p_paid, 0)) >= min_paid order by min_paid desc limit 1),
    case
      when coalesce(p_paid, 0) >= 15 then 10000
      when coalesce(p_paid, 0) >= 10 then 9000
      when coalesce(p_paid, 0) >= 6 then 8000
      when coalesce(p_paid, 0) >= 3 then 7000
      else 6000
    end
  );
$$;

create or replace function public.ambassador_rank(p_paid integer)
returns smallint
language sql
stable
set search_path = public
as $$
  with cfg as (
    select value
    from public.web_site_settings
    where key = 'ambassador_tiers'
    limit 1
  ),
  tiers as (
    select
      (e->>'minPaid')::integer as min_paid,
      (e->>'rank')::smallint as rnk
    from cfg, jsonb_array_elements(cfg.value) as e
  )
  select coalesce(
    (select rnk from tiers where greatest(0, coalesce(p_paid, 0)) >= min_paid order by min_paid desc limit 1),
    case
      when coalesce(p_paid, 0) >= 15 then 5
      when coalesce(p_paid, 0) >= 10 then 4
      when coalesce(p_paid, 0) >= 6 then 3
      when coalesce(p_paid, 0) >= 3 then 2
      else 1
    end::smallint
  );
$$;
