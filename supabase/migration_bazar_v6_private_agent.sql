-- Bazar v6: private API settings and server-managed wallet invariants.
-- Run once after v5. No balances are reset and no Studio/StockDesk tables are changed.
begin;
create table if not exists public.bazar_agent_settings (
  business_id uuid primary key references public.bazar_businesses(id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.bazar_agent_settings enable row level security;
revoke all on public.bazar_agent_settings from anon;
grant select, insert, update, delete on public.bazar_agent_settings to authenticated;
grant all on public.bazar_agent_settings to service_role;
drop policy if exists "bazar_agent_settings: owner" on public.bazar_agent_settings;
create policy "bazar_agent_settings: owner" on public.bazar_agent_settings
  for all to authenticated
  using (exists (select 1 from public.bazar_businesses b where b.id = business_id and (b.owner_id = auth.uid() or public.is_admin())))
  with check (exists (select 1 from public.bazar_businesses b where b.id = business_id and (b.owner_id = auth.uid() or public.is_admin())));

insert into public.bazar_agent_settings (business_id, config)
select id, agent_config_json from public.bazar_businesses
where coalesce(agent_config_json, '{}'::jsonb) <> '{}'::jsonb
on conflict (business_id) do nothing;
update public.bazar_businesses set agent_config_json = '{}'::jsonb
where coalesce(agent_config_json, '{}'::jsonb) <> '{}'::jsonb;

-- Registration must use bazar-merchant, not an arbitrary authenticated INSERT.
drop policy if exists "bazar_businesses: owner insert" on public.bazar_businesses;
revoke insert on public.bazar_businesses from authenticated;

create or replace function public.bazar_guard_business_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(new.agent_config_json, '{}'::jsonb) <> '{}'::jsonb then
    raise exception 'Guarda la API en la configuración privada del agente.';
  end if;
  -- SECURITY DEFINER wallet RPCs and the trusted service role retain their rights.
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if (to_jsonb(new) - array['name','slug','description','categories','catalog_mode','external_url',
      'logo_url','cover_url','country','province','municipality','address','lat','lng',
      'orders_phone','whatsapp_phone','calls_phone','phone_country','contact_email',
      'delivery_enabled','pickup_enabled','currency','usd_rate','currencies_json',
      'accent_color','specialty_badge','socials_json','billing_json','notifications_json',
      'schedule_text','marquee_text','store_style','is_listed','updated_at'])
      is distinct from
      (to_jsonb(old) - array['name','slug','description','categories','catalog_mode','external_url',
      'logo_url','cover_url','country','province','municipality','address','lat','lng',
      'orders_phone','whatsapp_phone','calls_phone','phone_country','contact_email',
      'delivery_enabled','pickup_enabled','currency','usd_rate','currencies_json',
      'accent_color','specialty_badge','socials_json','billing_json','notifications_json',
      'schedule_text','marquee_text','store_style','is_listed','updated_at']) then
      raise exception 'Las billeteras, permisos y permanencia solo se modifican mediante operaciones autorizadas.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists bazar_guard_business_update on public.bazar_businesses;
create trigger bazar_guard_business_update before update on public.bazar_businesses
  for each row execute function public.bazar_guard_business_update();
commit;
