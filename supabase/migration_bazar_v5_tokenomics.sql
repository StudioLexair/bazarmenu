-- Bazar Studio Lexair v5: Economía de Tokens Acumulativos BAZR (100/día) + BAZ (1 BAZR = 10 BAZ)
-- Reglas:
--   * Sin planes mensuales ni expiración de BAZ: todo es compra acumulativa de tokens.
--   * 1 BAZR = $0.8333 ref. -> 3,000 BAZR = 30 días (100 BAZR/día) ≈ $2,500.
--   * 1 BAZR = 10 BAZ -> al acreditar BAZR, se acreditan +10x BAZ acumulativos (ej. 3,000 BAZR -> +30,000 BAZ).
--   * Bienvenida inicial: 700 BAZR (7 días a 100/día) + 7,000 BAZ (1,000/día).

alter table public.bazar_businesses
  alter column bazr_daily_rate set default 100.00;

-- Escalar negocios existentes que venían de tasa 10/día -> 100/día para preservar sus días exactos
update public.bazar_businesses
   set bazr_credits = round((coalesce(bazr_credits, credits_cup, 0) * 10)::numeric, 2),
       credits_cup = round((coalesce(bazr_credits, credits_cup, 0) * 10)::numeric, 2),
       bazr_daily_rate = 100.00,
       daily_rate_cup = 100.00,
       baz_credits = case
         when lower(coalesce(contact_email, '')) = 'studio.lexair@gmail.com'
           then 750000.00
         else greatest(round((coalesce(baz_credits, 700) * 10)::numeric, 2), 7000.00)
       end
 where coalesce(bazr_daily_rate, 10) < 100;

-- Garantizar saldo administrador 75,000 BAZR (750 días) + 750,000 BAZ para studio-lexair
update public.bazar_businesses
   set bazr_credits = 75000.00,
       credits_cup = 75000.00,
       bazr_daily_rate = 100.00,
       daily_rate_cup = 100.00,
       baz_credits = 750000.00,
       status = 'activo',
       active_until = now() + interval '750 days',
       last_deduction_at = now()
 where lower(coalesce(contact_email, '')) = 'studio.lexair@gmail.com'
    or slug = 'studio-lexair';

-- Recalcular permanencia diaria con tasa BAZR (100 BAZR/día por defecto)
create or replace function public.bazar_sync_permanence(p_business_id uuid)
returns public.bazar_businesses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_biz public.bazar_businesses;
  v_now timestamptz := now();
  v_days integer;
  v_rate numeric(12,2);
  v_deduct numeric(12,2);
  v_new_bazr numeric(12,2);
  v_until timestamptz;
  v_status text;
begin
  select * into v_biz from public.bazar_businesses where id = p_business_id for update;
  if not found then
    raise exception 'Negocio no encontrado.';
  end if;

  v_rate := greatest(coalesce(v_biz.bazr_daily_rate, 100), 1);
  if v_biz.status = 'suspendido' then
    return v_biz;
  end if;

  v_days := greatest(0, floor(extract(epoch from (v_now - coalesce(v_biz.last_deduction_at, v_biz.created_at))) / 86400)::integer);
  if v_days > 0 and coalesce(v_biz.bazr_credits, 0) > 0 then
    v_deduct := least(v_biz.bazr_credits, round((v_days * v_rate)::numeric, 2));
    v_new_bazr := greatest(0, round((v_biz.bazr_credits - v_deduct)::numeric, 2));

    if v_new_bazr <= 0 then
      v_until := v_now;
      v_status := 'pausado';
    else
      v_until := v_now + ((v_new_bazr / v_rate) * interval '1 day');
      v_status := case when (v_new_bazr / v_rate) <= 3 then 'por_vencer' else 'activo' end;
    end if;

    update public.bazar_businesses
       set bazr_credits = v_new_bazr,
           credits_cup = v_new_bazr,
           daily_rate_cup = v_rate,
           last_deduction_at = coalesce(v_biz.last_deduction_at, v_biz.created_at) + (v_days * interval '1 day'),
           active_until = v_until,
           status = v_status,
           updated_at = v_now
     where id = p_business_id
    returning * into v_biz;

    if v_deduct > 0 then
      insert into public.bazar_credit_ledger (
        business_id, wallet, kind, amount_cup, days_delta, balance_after_cup, cycle_id, reference, note, status
      ) values (
        p_business_id,
        'bazr',
        'consumo_diario',
        -v_deduct,
        -v_days,
        v_new_bazr,
        'consumo_bazr',
        'DIA-' || to_char(v_now, 'YYMMDD'),
        'Consumo de permanencia (' || v_days || 'd × ' || v_rate || ' BAZR)',
        'aplicado'
      );
    end if;
  end if;

  return v_biz;
end;
$$;
revoke all on function public.bazar_sync_permanence(uuid) from public, anon;
grant execute on function public.bazar_sync_permanence(uuid) to authenticated;

-- Solicitar compra acumulativa de tokens BAZR (+10x BAZ incluido) o BAZ directo
drop function if exists public.bazar_request_recharge(uuid, numeric, text, text, text);
create or replace function public.bazar_request_recharge(
  p_business_id uuid,
  p_amount_cup numeric,
  p_cycle_id text default 'tokens_bazr',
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
  if p_amount_cup is null or p_amount_cup < 100 or p_amount_cup > 5000000 then
    raise exception 'La cantidad mínima de compra es 100 tokens.';
  end if;

  v_wallet := case when lower(coalesce(p_wallet, 'bazr')) = 'baz' then 'baz' else 'bazr' end;
  v_days := case when v_wallet = 'baz' then 0 else greatest(1, round(p_amount_cup / greatest(coalesce(v_biz.bazr_daily_rate, 100), 1))::integer) end;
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
    coalesce(p_cycle_id, 'tokens_bazr'),
    v_ref,
    left(btrim(coalesce(p_note, '')), 240),
    'pendiente'
  ) returning * into v_row;

  return v_row;
end;
$$;
revoke all on function public.bazar_request_recharge(uuid, numeric, text, text, text) from public, anon;
grant execute on function public.bazar_request_recharge(uuid, numeric, text, text, text) to authenticated;

-- Aprobación / acreditación acumulativa por administrador (1 BAZR = +1 BAZR + 10 BAZ acumulados)
drop function if exists public.bazar_admin_apply_credit(uuid, numeric, text, text, uuid);
drop function if exists public.bazar_admin_apply_credit(uuid, numeric, text, text, uuid, text);
create or replace function public.bazar_admin_apply_credit(
  p_business_id uuid,
  p_amount_cup numeric,
  p_cycle_id text default 'tokens_bazr',
  p_note text default '',
  p_request_id uuid default null,
  p_wallet text default 'bazr'
)
returns public.bazar_businesses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_biz public.bazar_businesses;
  v_rate numeric(12,2);
  v_wallet text;
  v_amt numeric(12,2);
  v_baz_bonus numeric(12,2);
  v_new_bazr numeric(12,2);
  v_new_baz numeric(12,2);
  v_until timestamptz;
  v_status text;
  v_email text;
  v_ref text;
begin
  v_email := lower(coalesce(auth.jwt() ->> 'email', ''));
  if not public.is_admin() and v_email <> 'studio.lexair@gmail.com' then
    raise exception 'Solo administrador.';
  end if;

  select * into v_biz from public.bazar_businesses where id = p_business_id for update;
  if not found then raise exception 'Negocio no encontrado.'; end if;

  v_wallet := case when lower(coalesce(p_wallet, 'bazr')) = 'baz' then 'baz' else 'bazr' end;
  v_amt := greatest(1, round(coalesce(p_amount_cup, 0)::numeric, 2));
  v_rate := greatest(coalesce(v_biz.bazr_daily_rate, 100), 1);
  v_ref := (case when v_wallet = 'baz' then 'BAZ-' else 'BZR-' end) || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  if v_wallet = 'baz' then
    v_new_baz := round((coalesce(v_biz.baz_credits, 0) + v_amt)::numeric, 2);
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
      'recarga_baz',
      v_amt,
      0,
      v_new_baz,
      coalesce(p_cycle_id, 'tokens_baz'),
      v_ref,
      left(coalesce(nullif(btrim(p_note), ''), 'Compra acumulativa ' || v_amt || ' BAZ'), 240),
      'aplicado'
    );
  else
    v_baz_bonus := round((v_amt * 10)::numeric, 2);
    v_new_bazr := round((coalesce(v_biz.bazr_credits, 0) + v_amt)::numeric, 2);
    v_new_baz := round((coalesce(v_biz.baz_credits, 0) + v_baz_bonus)::numeric, 2);
    v_until := now() + ((v_new_bazr / v_rate) * interval '1 day');
    v_status := case when (v_new_bazr / v_rate) <= 3 then 'por_vencer' else 'activo' end;

    update public.bazar_businesses
       set bazr_credits = v_new_bazr,
           credits_cup = v_new_bazr,
           bazr_daily_rate = v_rate,
           daily_rate_cup = v_rate,
           baz_credits = v_new_baz,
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
      'recarga',
      v_amt,
      round(v_amt / v_rate)::integer,
      v_new_bazr,
      coalesce(p_cycle_id, 'tokens_bazr'),
      v_ref,
      left(coalesce(nullif(btrim(p_note), ''), 'Compra acumulativa ' || v_amt || ' BAZR'), 240),
      'aplicado'
    );

    insert into public.bazar_credit_ledger (
      business_id, wallet, kind, amount_cup, days_delta, balance_after_cup, cycle_id, reference, note, status
    ) values (
      p_business_id,
      'baz',
      'bono_baz',
      v_baz_bonus,
      0,
      v_new_baz,
      'bonus_10x',
      v_ref || '-X10',
      'Bonus 10x por compra de ' || v_amt || ' BAZR (+' || v_baz_bonus || ' BAZ)',
      'aplicado'
    );
  end if;

  if p_request_id is not null then
    update public.bazar_credit_ledger
       set status = 'aplicado'
     where id = p_request_id
       and business_id = p_business_id;
  end if;

  return v_biz;
end;
$$;
revoke all on function public.bazar_admin_apply_credit(uuid, numeric, text, text, uuid, text) from public, anon;
grant execute on function public.bazar_admin_apply_credit(uuid, numeric, text, text, uuid, text) to authenticated;
