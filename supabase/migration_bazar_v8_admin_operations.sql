-- Role-protected Bazar administration. Approval retries cannot duplicate a recharge.
begin;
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
  v_request public.bazar_credit_ledger;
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
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Solo administrador.';
  end if;

  select * into v_biz from public.bazar_businesses where id = p_business_id for update;
  if not found then raise exception 'Negocio no encontrado.'; end if;

  v_wallet := case when lower(coalesce(p_wallet, 'bazr')) = 'baz' then 'baz' else 'bazr' end;
  v_amt := greatest(1, round(coalesce(p_amount_cup, 0)::numeric, 2));
  if p_amount_cup is null or p_amount_cup::text in ('NaN','Infinity','-Infinity') or p_amount_cup<=0 or p_amount_cup>10000000 then
    raise exception 'Cantidad inválida.';
  end if;
  if p_request_id is not null then
    select * into v_request from public.bazar_credit_ledger where id=p_request_id for update;
    if not found or v_request.business_id<>p_business_id or v_request.kind<>'solicitud_recarga'
       or v_request.wallet<>v_wallet or v_request.amount_cup<>v_amt then
      raise exception 'Solicitud no válida.';
    end if;
    if v_request.status='aplicado' then return v_biz; end if;
    if v_request.status<>'pendiente' then raise exception 'La solicitud no está pendiente.'; end if;
  end if;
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
  if auth.uid() is null or not public.is_admin() then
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
commit;
