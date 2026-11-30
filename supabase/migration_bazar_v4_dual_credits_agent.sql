-- ============================================================================
-- Bazar Studio Lexair v4: Doble moneda (BAZR permanencia + BAZ uso/agente),
-- estilos de vitrina (clasico/shein/temu/amazon/boutique) y RPCs seguras.
-- ============================================================================

alter table public.bazar_businesses
  add column if not exists baz_credits numeric(12,2) not null default 850 check (baz_credits >= 0),
  add column if not exists bazr_credits numeric(12,2) not null default 70 check (bazr_credits >= 0),
  add column if not exists bazr_daily_rate numeric(12,2) not null default 10 check (bazr_daily_rate > 0),
  add column if not exists store_style text not null default 'clasico' check (store_style in ('clasico', 'shein', 'temu', 'amazon', 'boutique')),
  add column if not exists agent_config_json jsonb not null default '{}'::jsonb;

alter table public.bazar_credit_ledger
  add column if not exists wallet text not null default 'bazr' check (wallet in ('bazr', 'baz'));

alter table public.bazar_credit_ledger
  drop constraint if exists bazar_credit_ledger_kind_check;

alter table public.bazar_credit_ledger
  add constraint bazar_credit_ledger_kind_check
  check (kind in (
    'bono_prueba',
    'bono_baz',
    'recarga',
    'recarga_baz',
    'consumo_diario',
    'consumo_baz',
    'ajuste_admin',
    'referido',
    'solicitud_recarga'
  ));

-- Inicializa cuentas existentes con el nuevo esquema dual (10 BAZR/día, 70 BAZR + 850 BAZ)
update public.bazar_businesses
   set bazr_daily_rate = 10,
       daily_rate_cup = 10,
       bazr_credits = case when slug = 'studio-lexair' then 7500 else 70 end,
       credits_cup = case when slug = 'studio-lexair' then 7500 else 70 end,
       baz_credits = case when slug = 'studio-lexair' then 7500 else 850 end,
       active_until = case when slug = 'studio-lexair' then now() + interval '750 days' else now() + interval '7 days' end,
       last_deduction_at = now(),
       status = 'activo';

insert into public.bazar_credit_ledger (business_id, wallet, kind, amount_cup, days_delta, balance_after_cup, cycle_id, reference, note, status)
select id, 'baz', 'bono_baz', case when slug = 'studio-lexair' then 7500 else 850 end, 0,
       case when slug = 'studio-lexair' then 7500 else 850 end,
       'alta_baz', 'BAZ-INICIAL',
       case when slug = 'studio-lexair' then 'Saldo admin inicial · 7,500 BAZ para herramientas y Modo Agente' else 'Bono inicial · 850 BAZ para uso de plataforma y Modo Agente' end,
       'aplicado'
from public.bazar_businesses b
where not exists (
  select 1 from public.bazar_credit_ledger l
  where l.business_id = b.id and l.wallet = 'baz' and l.kind = 'bono_baz'
);

-- Sincronización de permanencia: 10 BAZR por día
create or replace function public.bazar_sync_permanence(p_business_id uuid)
returns public.bazar_businesses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_biz public.bazar_businesses;
  v_days integer;
  v_deduct numeric(12,2);
  v_new_bazr numeric(12,2);
  v_rate numeric(12,2);
  v_until timestamptz;
  v_status text;
  v_email text;
begin
  select * into v_biz from public.bazar_businesses where id = p_business_id for update;
  if not found then
    raise exception 'Negocio no encontrado.';
  end if;
  v_email := lower(coalesce(auth.jwt() ->> 'email', ''));
  if v_biz.owner_id <> auth.uid() and not public.is_admin() and v_email <> 'studio.lexair@gmail.com' then
    raise exception 'Sin permisos sobre este negocio.';
  end if;

  if v_biz.status = 'suspendido' then
    return v_biz;
  end if;

  v_rate := greatest(coalesce(v_biz.bazr_daily_rate, 10), 1);
  v_days := greatest(0, floor(extract(epoch from (now() - v_biz.last_deduction_at)) / 86400)::integer);
  v_new_bazr := greatest(0, coalesce(v_biz.bazr_credits, 0));

  if v_days >= 1 and v_new_bazr > 0 then
    v_deduct := least(v_new_bazr, round((v_days * v_rate)::numeric, 2));
    v_new_bazr := greatest(0, round((v_new_bazr - v_deduct)::numeric, 2));

    update public.bazar_businesses
       set bazr_credits = v_new_bazr,
           credits_cup = v_new_bazr,
           last_deduction_at = case
             when v_new_bazr <= 0 then now()
             else v_biz.last_deduction_at + make_interval(days => v_days)
           end
     where id = p_business_id;

    insert into public.bazar_credit_ledger (business_id, wallet, kind, amount_cup, days_delta, balance_after_cup, note, status)
    values (
      p_business_id,
      'bazr',
      'consumo_diario',
      -v_deduct,
      -v_days,
      v_new_bazr,
      'Permanencia diaria (' || v_days || case when v_days = 1 then ' día · 10 BAZR/día)' else ' días · 10 BAZR/día)' end,
      'aplicado'
    );
  end if;

  if v_new_bazr <= 0 then
    v_until := now();
    v_status := 'pausado';
  else
    v_until := now() + ((v_new_bazr / v_rate) * interval '1 day');
    if (v_new_bazr / v_rate) <= 3 then
      v_status := 'por_vencer';
    else
      v_status := 'activo';
    end if;
  end if;

  update public.bazar_businesses
     set active_until = v_until,
         status = v_status,
         daily_rate_cup = v_rate,
         bazr_daily_rate = v_rate,
         updated_at = now()
   where id = p_business_id
  returning * into v_biz;

  return v_biz;
end;
$$;
revoke all on function public.bazar_sync_permanence(uuid) from public, anon;
grant execute on function public.bazar_sync_permanence(uuid) to authenticated;

-- Consumo atómico de créditos BAZ por uso de plataforma / herramientas / Modo Agente
create or replace function public.bazar_consume_baz(
  p_business_id uuid,
  p_amount numeric,
  p_action text,
  p_note text default ''
)
returns public.bazar_businesses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_biz public.bazar_businesses;
  v_new_baz numeric(12,2);
  v_email text;
  v_cost numeric(12,2);
begin
  select * into v_biz from public.bazar_businesses where id = p_business_id for update;
  if not found then
    raise exception 'Negocio no encontrado.';
  end if;

  v_email := lower(coalesce(auth.jwt() ->> 'email', ''));
  if v_biz.owner_id <> auth.uid() and not public.is_admin() and v_email <> 'studio.lexair@gmail.com' then
    raise exception 'Sin permisos sobre este negocio.';
  end if;

  v_cost := greatest(0, round(coalesce(p_amount, 0)::numeric, 2));
  if v_cost = 0 then
    return v_biz;
  end if;

  if coalesce(v_biz.baz_credits, 0) < v_cost then
    raise exception 'Saldo BAZ insuficiente (disponible: % BAZ, requerido: % BAZ).', coalesce(v_biz.baz_credits, 0), v_cost;
  end if;

  v_new_baz := round((v_biz.baz_credits - v_cost)::numeric, 2);

  update public.bazar_businesses
     set baz_credits = v_new_baz,
         updated_at = now()
   where id = p_business_id
  returning * into v_biz;

  insert into public.bazar_credit_ledger (
    business_id, wallet, kind, amount_cup, days_delta, balance_after_cup, cycle_id, reference, note, status
  ) values (
    p_business_id,
    'baz',
    'consumo_baz',
    -v_cost,
    0,
    v_new_baz,
    left(coalesce(p_action, 'uso_plataforma'), 40),
    'BAZ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5)),
    left(coalesce(nullif(btrim(p_note), ''), coalesce(p_action, 'Uso de plataforma')), 240),
    'aplicado'
  );

  return v_biz;
end;
$$;
revoke all on function public.bazar_consume_baz(uuid, numeric, text, text) from public, anon;
grant execute on function public.bazar_consume_baz(uuid, numeric, text, text) to authenticated;

-- Ajuste directo de billeteras BAZR y BAZ exclusivo para administrador Studio Lexair
create or replace function public.bazar_admin_set_wallets(
  p_business_id uuid,
  p_bazr numeric,
  p_baz numeric,
  p_note text default ''
)
returns public.bazar_businesses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_biz public.bazar_businesses;
  v_bazr numeric(12,2);
  v_baz numeric(12,2);
  v_rate numeric(12,2);
  v_until timestamptz;
  v_status text;
  v_email text;
begin
  v_email := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not public.is_admin() and v_email <> 'studio.lexair@gmail.com' then
    raise exception 'Solo el administrador de Studio Lexair puede ajustar créditos directamente.';
  end if;

  select * into v_biz from public.bazar_businesses where id = p_business_id for update;
  if not found then
    raise exception 'Negocio no encontrado.';
  end if;

  v_rate := greatest(coalesce(v_biz.bazr_daily_rate, 10), 1);
  v_bazr := greatest(0, round(coalesce(p_bazr, v_biz.bazr_credits)::numeric, 2));
  v_baz := greatest(0, round(coalesce(p_baz, v_biz.baz_credits)::numeric, 2));

  if v_bazr <= 0 then
    v_until := now();
    v_status := 'pausado';
  else
    v_until := now() + ((v_bazr / v_rate) * interval '1 day');
    v_status := case when (v_bazr / v_rate) <= 3 then 'por_vencer' else 'activo' end;
  end if;

  update public.bazar_businesses
     set bazr_credits = v_bazr,
         credits_cup = v_bazr,
         baz_credits = v_baz,
         bazr_daily_rate = v_rate,
         daily_rate_cup = v_rate,
         active_until = v_until,
         last_deduction_at = now(),
         status = v_status,
         updated_at = now()
   where id = p_business_id
  returning * into v_biz;

  insert into public.bazar_credit_ledger (
    business_id, wallet, kind, amount_cup, days_delta, balance_after_cup, cycle_id, reference, note, status
  ) values (
    p_business_id,
    'bazr',
    'ajuste_admin',
    v_bazr,
    round(v_bazr / v_rate)::integer,
    v_bazr,
    'admin_ajuste',
    'ADMIN-WALLET',
    left(coalesce(nullif(btrim(p_note), ''), 'Ajuste admin · BAZR=' || v_bazr || ' · BAZ=' || v_baz), 240),
    'aplicado'
  );

  return v_biz;
end;
$$;
revoke all on function public.bazar_admin_set_wallets(uuid, numeric, numeric, text) from public, anon;
grant execute on function public.bazar_admin_set_wallets(uuid, numeric, numeric, text) to authenticated;

drop function if exists public.bazar_request_recharge(uuid, numeric, text, text);
create or replace function public.bazar_request_recharge(
  p_business_id uuid,
  p_amount_cup numeric,
  p_cycle_id text default 'libre',
  p_note text default '',
  p_wallet text default 'bazr'
)
returns public.bazar_credit_ledger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_biz public.bazar_businesses;
  v_days integer;
  v_ref text;
  v_row public.bazar_credit_ledger;
  v_wallet text;
  v_email text;
begin
  select * into v_biz from public.bazar_businesses where id = p_business_id;
  if not found then raise exception 'Negocio no encontrado.'; end if;
  v_email := lower(coalesce(auth.jwt() ->> 'email', ''));
  if v_biz.owner_id <> auth.uid() and not public.is_admin() and v_email <> 'studio.lexair@gmail.com' then
    raise exception 'Sin permisos.';
  end if;
  if p_amount_cup is null or p_amount_cup < 10 or p_amount_cup > 500000 then
    raise exception 'El monto de recarga debe ser entre 10 y 500.000.';
  end if;

  v_wallet := case when lower(coalesce(p_wallet, 'bazr')) = 'baz' then 'baz' else 'bazr' end;
  v_days := case when v_wallet = 'baz' then 0 else greatest(1, round(p_amount_cup / greatest(coalesce(v_biz.bazr_daily_rate, 10), 1))::integer) end;
  v_ref := (case when v_wallet = 'baz' then 'BAZ-' else 'BZR-' end) || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.bazar_credit_ledger (
    business_id, wallet, kind, amount_cup, days_delta, balance_after_cup, cycle_id, reference, note, status
  ) values (
    p_business_id,
    v_wallet,
    'solicitud_recarga',
    round(p_amount_cup::numeric, 2),
    v_days,
    case when v_wallet = 'baz' then coalesce(v_biz.baz_credits, 0) else coalesce(v_biz.bazr_credits, 0) end,
    coalesce(p_cycle_id, 'libre'),
    v_ref,
    left(btrim(coalesce(p_note, '')), 240),
    'pendiente'
  ) returning * into v_row;

  return v_row;
end;
$$;
revoke all on function public.bazar_request_recharge(uuid, numeric, text, text, text) from public, anon;
grant execute on function public.bazar_request_recharge(uuid, numeric, text, text, text) to authenticated;

