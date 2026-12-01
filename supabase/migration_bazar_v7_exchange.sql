-- Bazar v7: authorized 1:10 bidirectional exchange, no recharge bonus.
-- No existing balances are reset. Each exchange is atomic and idempotent.
begin;
alter table public.bazar_credit_ledger drop constraint if exists bazar_credit_ledger_kind_check;
alter table public.bazar_credit_ledger add constraint bazar_credit_ledger_kind_check check (kind in
 ('bono_prueba','bono_baz','recarga','recarga_baz','consumo_diario','consumo_baz','ajuste_admin','referido','solicitud_recarga','conversion'));
create table if not exists public.bazar_wallet_exchanges (
 id uuid primary key,
 business_id uuid not null references public.bazar_businesses(id) on delete cascade,
 actor_id uuid not null,
 source_wallet text not null check (source_wallet in ('bazr','baz')),
 source_amount numeric(12,2) not null check (source_amount > 0),
 target_amount numeric(12,2) not null check (target_amount > 0),
 created_at timestamptz not null default now()
);
alter table public.bazar_wallet_exchanges enable row level security;
revoke all on public.bazar_wallet_exchanges from public, anon, authenticated;
grant select on public.bazar_wallet_exchanges to authenticated;
create policy "bazar_exchanges: owner read" on public.bazar_wallet_exchanges for select to authenticated
using (exists(select 1 from public.bazar_businesses b where b.id=business_id and (b.owner_id=auth.uid() or public.is_admin())));

create or replace function public.bazar_exchange_wallets(p_business_id uuid, p_source text, p_amount numeric, p_request_id uuid)
returns public.bazar_businesses language plpgsql security definer set search_path = public as $$
declare
 b public.bazar_businesses;
 prior public.bazar_wallet_exchanges;
 received numeric(12,2);
 next_r numeric(12,2);
 next_b numeric(12,2);
 rate numeric;
 ref text;
begin
 if auth.uid() is null then raise exception 'Sesión requerida.'; end if;
 if p_source is null or p_source not in ('bazr','baz') or p_request_id is null or p_amount is null
   or p_amount::text in ('NaN','Infinity','-Infinity') or p_amount<=0 or p_amount>10000000 or p_amount<>trunc(p_amount,2)
 then raise exception 'Conversión inválida.'; end if;
 -- BAZ -> BAZR must be a multiple of 0.10 BAZ: no rounding profit/loss.
 if p_source='baz' and mod(p_amount,0.1)<>0 then raise exception 'BAZ debe ser múltiplo de 0.10.'; end if;
 select * into b from public.bazar_businesses where id=p_business_id for update;
 if not found or b.owner_id is distinct from auth.uid() then raise exception 'Negocio no autorizado.'; end if;
 select * into prior from public.bazar_wallet_exchanges where id=p_request_id;
 if found then
   if prior.business_id<>p_business_id or prior.actor_id<>auth.uid() or prior.source_wallet<>p_source or prior.source_amount<>p_amount
   then raise exception 'Referencia ya utilizada.'; end if;
   return b;
 end if;
 if b.status='suspendido' then raise exception 'Negocio suspendido.'; end if;
 -- Synchronize elapsed permanence before spending/converting the current balance.
 b := public.bazar_sync_permanence(p_business_id);
 received := case when p_source='bazr' then p_amount*10 else p_amount/10 end;
 next_r := b.bazr_credits + case when p_source='bazr' then -p_amount else received end;
 next_b := b.baz_credits + case when p_source='baz' then -p_amount else received end;
 if next_r<0 or next_b<0 then raise exception 'Saldo insuficiente.'; end if;
 rate := greatest(coalesce(b.bazr_daily_rate,100),1);
 insert into public.bazar_wallet_exchanges(id,business_id,actor_id,source_wallet,source_amount,target_amount)
 values(p_request_id,p_business_id,auth.uid(),p_source,p_amount,received);
 update public.bazar_businesses set bazr_credits=next_r, credits_cup=next_r, baz_credits=next_b,
   active_until=now()+(next_r/rate)*interval '1 day',
   status=case when next_r<=0 then 'pausado' when next_r/rate<=3 then 'por_vencer' else 'activo' end,
   updated_at=now() where id=p_business_id returning * into b;
 ref := 'CONV-'||p_request_id::text;
 insert into public.bazar_credit_ledger(business_id,wallet,kind,amount_cup,days_delta,balance_after_cup,cycle_id,reference,note,status)
 values
 (p_business_id,p_source,'conversion',-p_amount,0,
 case when p_source='bazr' then next_r else next_b end,'conversion',ref,'Intercambio 1 BAZR = 10 BAZ; sin bono','aplicado'),
 (p_business_id,case when p_source='bazr' then 'baz' else 'bazr' end,'conversion',received,
 0,
 case when p_source='bazr' then next_b else next_r end,'conversion',ref,'Intercambio 1 BAZR = 10 BAZ; sin bono','aplicado');
 return b;
end;
$$;
revoke all on function public.bazar_exchange_wallets(uuid,text,numeric,uuid) from public, anon;
grant execute on function public.bazar_exchange_wallets(uuid,text,numeric,uuid) to authenticated;
commit;
