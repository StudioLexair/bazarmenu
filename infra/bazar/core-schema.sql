-- Bazar Official · exact schema export from source; excludes unrelated Studio tables and all data.

begin;

create extension if not exists pgcrypto;

create table if not exists public."profiles" (
  "id" uuid not null,
  "full_name" text,
  "role" text default 'CLIENT'::text not null,
  "avatar_url" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "email" text,
  "username" text,
  "age" integer,
  "national_id" text,
  "phone_country_code" text,
  "phone" text,
  "country" text,
  "policies_accepted_at" timestamp with time zone,
  "terms_accepted_at" timestamp with time zone,
  "account_status" text default 'PENDING'::text not null,
  "blocked_until" timestamp with time zone,
  "policy_strikes" integer default 0 not null,
  "banned_at" timestamp with time zone,
  "ban_reason" text
);

create table if not exists public."bazar_businesses" (
  "id" uuid default gen_random_uuid() not null,
  "owner_id" uuid not null,
  "slug" text not null,
  "name" text not null,
  "description" text default ''::text not null,
  "categories" text[] default ARRAY['Tienda general'::text] not null,
  "catalog_mode" text default 'bazar'::text not null,
  "external_url" text default ''::text not null,
  "logo_url" text default ''::text not null,
  "cover_url" text default ''::text not null,
  "country" text default 'Cuba'::text not null,
  "province" text default 'Villa Clara'::text not null,
  "municipality" text default ''::text not null,
  "address" text default ''::text not null,
  "lat" double precision default 22.4069 not null,
  "lng" double precision default '-79.9647'::numeric not null,
  "orders_phone" text default ''::text not null,
  "whatsapp_phone" text default ''::text not null,
  "contact_email" text default ''::text not null,
  "delivery_enabled" boolean default true not null,
  "pickup_enabled" boolean default true not null,
  "currency" text default 'CUP'::text not null,
  "usd_rate" numeric(10,2) default 920 not null,
  "schedule_text" text default 'Lun–Sáb 9:00 a.m. – 6:00 p.m.'::text not null,
  "marquee_text" text default ''::text not null,
  "plan_tier" text default 'bazar'::text not null,
  "credits_cup" numeric(10,2) default 583.33 not null,
  "daily_rate_cup" numeric(10,2) default 83.33 not null,
  "trial_ends_at" timestamp with time zone default (now() + '7 days'::interval) not null,
  "active_until" timestamp with time zone default (now() + '7 days'::interval) not null,
  "last_deduction_at" timestamp with time zone default now() not null,
  "status" text default 'activo'::text not null,
  "verified" boolean default false not null,
  "is_listed" boolean default true not null,
  "views_count" integer default 0 not null,
  "orders_count" integer default 0 not null,
  "referral_code" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "currencies_json" jsonb default '[{"code": "CUP", "name": "Peso Cubano", "active": true, "symbol": "$", "is_default": true, "rate_to_cup": 1}, {"code": "USD", "name": "Dólar Estadounidense", "active": true, "symbol": "$", "is_default": false, "rate_to_cup": 920}]'::jsonb not null,
  "calls_phone" text default ''::text not null,
  "phone_country" text default '+53'::text not null,
  "accent_color" text default '#0ea5e9'::text not null,
  "specialty_badge" text default ''::text not null,
  "socials_json" jsonb default '{}'::jsonb not null,
  "billing_json" jsonb default '{}'::jsonb not null,
  "notifications_json" jsonb default '{"new_order": true, "low_credit": true, "weekly_summary": false}'::jsonb not null,
  "baz_credits" numeric(12,2) default 850 not null,
  "bazr_credits" numeric(12,2) default 70 not null,
  "bazr_daily_rate" numeric(12,2) default 100.00 not null,
  "store_style" text default 'clasico'::text not null,
  "agent_config_json" jsonb default '{}'::jsonb not null
);

create table if not exists public."bazar_store_categories" (
  "id" uuid default gen_random_uuid() not null,
  "business_id" uuid not null,
  "name" text not null,
  "sort_order" integer default 0 not null,
  "active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists public."bazar_products" (
  "id" uuid default gen_random_uuid() not null,
  "business_id" uuid not null,
  "store_category_id" uuid,
  "bazar_category" text default 'Tienda general'::text not null,
  "title" text not null,
  "description" text default ''::text not null,
  "price_cup" numeric(12,2) default 0 not null,
  "compare_price_cup" numeric(12,2),
  "currency" text default 'CUP'::text not null,
  "image_url" text default ''::text not null,
  "stock_qty" integer,
  "variants" text[] default '{}'::text[] not null,
  "is_featured" boolean default false not null,
  "active" boolean default true not null,
  "sort_order" integer default 0 not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."bazar_orders" (
  "id" uuid default gen_random_uuid() not null,
  "business_id" uuid not null,
  "customer_name" text not null,
  "customer_phone" text default ''::text not null,
  "fulfillment" text default 'domicilio'::text not null,
  "delivery_address" text default ''::text not null,
  "notes" text default ''::text not null,
  "items" jsonb default '[]'::jsonb not null,
  "total_cup" numeric(12,2) default 0 not null,
  "status" text default 'pendiente'::text not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists public."bazar_credit_ledger" (
  "id" uuid default gen_random_uuid() not null,
  "business_id" uuid not null,
  "kind" text not null,
  "amount_cup" numeric(10,2) not null,
  "days_delta" integer default 0 not null,
  "balance_after_cup" numeric(10,2) default 0 not null,
  "cycle_id" text,
  "reference" text default ''::text not null,
  "note" text default ''::text not null,
  "status" text default 'aplicado'::text not null,
  "created_at" timestamp with time zone default now() not null,
  "wallet" text default 'bazr'::text not null
);

create table if not exists public."bazar_agent_settings" (
  "business_id" uuid not null,
  "config" jsonb default '{}'::jsonb not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."bazar_wallet_exchanges" (
  "id" uuid not null,
  "business_id" uuid not null,
  "actor_id" uuid not null,
  "source_wallet" text not null,
  "source_amount" numeric(12,2) not null,
  "target_amount" numeric(12,2) not null,
  "created_at" timestamp with time zone default now() not null
);

alter table public."bazar_agent_settings" add constraint "bazar_agent_settings_pkey" PRIMARY KEY (business_id);

alter table public."bazar_businesses" add constraint "bazar_businesses_baz_credits_check" CHECK ((baz_credits >= (0)::numeric));

alter table public."bazar_businesses" add constraint "bazar_businesses_bazr_credits_check" CHECK ((bazr_credits >= (0)::numeric));

alter table public."bazar_businesses" add constraint "bazar_businesses_bazr_daily_rate_check" CHECK ((bazr_daily_rate > (0)::numeric));

alter table public."bazar_businesses" add constraint "bazar_businesses_catalog_mode_check" CHECK ((catalog_mode = ANY (ARRAY['bazar'::text, 'external'::text])));

alter table public."bazar_businesses" add constraint "bazar_businesses_credits_cup_check" CHECK ((credits_cup >= (0)::numeric));

alter table public."bazar_businesses" add constraint "bazar_businesses_daily_rate_cup_check" CHECK ((daily_rate_cup > (0)::numeric));

alter table public."bazar_businesses" add constraint "bazar_businesses_description_check" CHECK ((char_length(description) <= 1200));

alter table public."bazar_businesses" add constraint "bazar_businesses_name_check" CHECK (((char_length(name) >= 2) AND (char_length(name) <= 80)));

alter table public."bazar_businesses" add constraint "bazar_businesses_pkey" PRIMARY KEY (id);

alter table public."bazar_businesses" add constraint "bazar_businesses_plan_tier_check" CHECK ((plan_tier = ANY (ARRAY['bazar'::text, 'unica_bazar'::text, 'pago_unico'::text])));

alter table public."bazar_businesses" add constraint "bazar_businesses_referral_code_key" UNIQUE (referral_code);

alter table public."bazar_businesses" add constraint "bazar_businesses_slug_check" CHECK ((slug ~ '^[a-z0-9][a-z0-9-]{1,48}$'::text));

alter table public."bazar_businesses" add constraint "bazar_businesses_slug_key" UNIQUE (slug);

alter table public."bazar_businesses" add constraint "bazar_businesses_status_check" CHECK ((status = ANY (ARRAY['activo'::text, 'por_vencer'::text, 'pausado'::text, 'suspendido'::text])));

alter table public."bazar_businesses" add constraint "bazar_businesses_store_style_check" CHECK ((store_style = ANY (ARRAY['clasico'::text, 'shein'::text, 'temu'::text, 'amazon'::text, 'boutique'::text])));

alter table public."bazar_credit_ledger" add constraint "bazar_credit_ledger_kind_check" CHECK ((kind = ANY (ARRAY['bono_prueba'::text, 'bono_baz'::text, 'recarga'::text, 'recarga_baz'::text, 'consumo_diario'::text, 'consumo_baz'::text, 'ajuste_admin'::text, 'referido'::text, 'solicitud_recarga'::text, 'conversion'::text])));

alter table public."bazar_credit_ledger" add constraint "bazar_credit_ledger_pkey" PRIMARY KEY (id);

alter table public."bazar_credit_ledger" add constraint "bazar_credit_ledger_status_check" CHECK ((status = ANY (ARRAY['aplicado'::text, 'pendiente'::text, 'rechazado'::text])));

alter table public."bazar_credit_ledger" add constraint "bazar_credit_ledger_wallet_check" CHECK ((wallet = ANY (ARRAY['bazr'::text, 'baz'::text])));

alter table public."bazar_orders" add constraint "bazar_orders_customer_name_check" CHECK (((char_length(customer_name) >= 1) AND (char_length(customer_name) <= 100)));

alter table public."bazar_orders" add constraint "bazar_orders_customer_phone_check" CHECK ((char_length(customer_phone) <= 40));

alter table public."bazar_orders" add constraint "bazar_orders_delivery_address_check" CHECK ((char_length(delivery_address) <= 300));

alter table public."bazar_orders" add constraint "bazar_orders_fulfillment_check" CHECK ((fulfillment = ANY (ARRAY['domicilio'::text, 'recogida'::text])));

alter table public."bazar_orders" add constraint "bazar_orders_notes_check" CHECK ((char_length(notes) <= 500));

alter table public."bazar_orders" add constraint "bazar_orders_pkey" PRIMARY KEY (id);

alter table public."bazar_orders" add constraint "bazar_orders_status_check" CHECK ((status = ANY (ARRAY['pendiente'::text, 'confirmado'::text, 'entregado'::text, 'cancelado'::text])));

alter table public."bazar_products" add constraint "bazar_products_description_check" CHECK ((char_length(description) <= 800));

alter table public."bazar_products" add constraint "bazar_products_pkey" PRIMARY KEY (id);

alter table public."bazar_products" add constraint "bazar_products_price_cup_check" CHECK ((price_cup >= (0)::numeric));

alter table public."bazar_products" add constraint "bazar_products_title_check" CHECK (((char_length(title) >= 1) AND (char_length(title) <= 120)));

alter table public."bazar_store_categories" add constraint "bazar_store_categories_name_check" CHECK (((char_length(name) >= 1) AND (char_length(name) <= 60)));

alter table public."bazar_store_categories" add constraint "bazar_store_categories_pkey" PRIMARY KEY (id);

alter table public."bazar_wallet_exchanges" add constraint "bazar_wallet_exchanges_pkey" PRIMARY KEY (id);

alter table public."bazar_wallet_exchanges" add constraint "bazar_wallet_exchanges_source_amount_check" CHECK ((source_amount > (0)::numeric));

alter table public."bazar_wallet_exchanges" add constraint "bazar_wallet_exchanges_source_wallet_check" CHECK ((source_wallet = ANY (ARRAY['bazr'::text, 'baz'::text])));

alter table public."bazar_wallet_exchanges" add constraint "bazar_wallet_exchanges_target_amount_check" CHECK ((target_amount > (0)::numeric));

alter table public."profiles" add constraint "profiles_account_status_check" CHECK ((account_status = ANY (ARRAY['PENDING'::text, 'ACTIVE'::text, 'BLOCKED'::text, 'BANNED'::text])));

alter table public."profiles" add constraint "profiles_age_check" CHECK (((age >= 13) AND (age <= 130)));

alter table public."profiles" add constraint "profiles_pkey" PRIMARY KEY (id);

alter table public."profiles" add constraint "profiles_policy_strikes_check" CHECK (((policy_strikes >= 0) AND (policy_strikes <= 4)));

alter table public."profiles" add constraint "profiles_role_check" CHECK ((role = ANY (ARRAY['ADMIN'::text, 'STAFF'::text, 'CLIENT'::text])));

alter table public."bazar_agent_settings" add constraint "bazar_agent_settings_business_id_fkey" FOREIGN KEY (business_id) REFERENCES bazar_businesses(id) ON DELETE CASCADE;

alter table public."bazar_businesses" add constraint "bazar_businesses_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public."bazar_credit_ledger" add constraint "bazar_credit_ledger_business_id_fkey" FOREIGN KEY (business_id) REFERENCES bazar_businesses(id) ON DELETE CASCADE;

alter table public."bazar_orders" add constraint "bazar_orders_business_id_fkey" FOREIGN KEY (business_id) REFERENCES bazar_businesses(id) ON DELETE CASCADE;

alter table public."bazar_products" add constraint "bazar_products_business_id_fkey" FOREIGN KEY (business_id) REFERENCES bazar_businesses(id) ON DELETE CASCADE;

alter table public."bazar_products" add constraint "bazar_products_store_category_id_fkey" FOREIGN KEY (store_category_id) REFERENCES bazar_store_categories(id) ON DELETE SET NULL;

alter table public."bazar_store_categories" add constraint "bazar_store_categories_business_id_fkey" FOREIGN KEY (business_id) REFERENCES bazar_businesses(id) ON DELETE CASCADE;

alter table public."bazar_wallet_exchanges" add constraint "bazar_wallet_exchanges_business_id_fkey" FOREIGN KEY (business_id) REFERENCES bazar_businesses(id) ON DELETE CASCADE;

alter table public."profiles" add constraint "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX bazar_businesses_owner_idx ON public.bazar_businesses USING btree (owner_id, created_at DESC);

CREATE INDEX bazar_businesses_active_idx ON public.bazar_businesses USING btree (is_listed, status, active_until DESC);

CREATE INDEX bazar_credit_ledger_biz_idx ON public.bazar_credit_ledger USING btree (business_id, created_at DESC);

CREATE INDEX bazar_orders_biz_idx ON public.bazar_orders USING btree (business_id, created_at DESC);

CREATE INDEX bazar_products_featured_idx ON public.bazar_products USING btree (is_featured, active) WHERE ((is_featured = true) AND (active = true));

CREATE INDEX bazar_products_biz_idx ON public.bazar_products USING btree (business_id, active, sort_order, created_at DESC);

CREATE INDEX bazar_store_categories_biz_idx ON public.bazar_store_categories USING btree (business_id, sort_order, created_at);

CREATE UNIQUE INDEX profiles_email_unique ON public.profiles USING btree (lower(email)) WHERE (email IS NOT NULL);

CREATE UNIQUE INDEX profiles_username_unique ON public.profiles USING btree (lower(username)) WHERE (username IS NOT NULL);

CREATE UNIQUE INDEX profiles_national_id_unique ON public.profiles USING btree (national_id) WHERE (national_id IS NOT NULL);

CREATE OR REPLACE FUNCTION public.bazar_admin_apply_credit(p_business_id uuid, p_amount_cup numeric, p_cycle_id text DEFAULT 'tokens_bazr'::text, p_note text DEFAULT ''::text, p_request_id uuid DEFAULT NULL::uuid, p_wallet text DEFAULT 'bazr'::text)
 RETURNS bazar_businesses
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.bazar_admin_set_wallets(p_business_id uuid, p_bazr numeric, p_baz numeric, p_note text DEFAULT ''::text)
 RETURNS bazar_businesses
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.bazar_consume_baz(p_business_id uuid, p_amount numeric, p_action text, p_note text DEFAULT ''::text)
 RETURNS bazar_businesses
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.bazar_exchange_wallets(p_business_id uuid, p_source text, p_amount numeric, p_request_id uuid)
 RETURNS bazar_businesses
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.bazar_guard_business_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.bazar_increment_view(p_slug text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.bazar_businesses
     set views_count = views_count + 1
   where slug = lower(btrim(coalesce(p_slug, '')))
     and status in ('activo', 'por_vencer');
$function$
;

CREATE OR REPLACE FUNCTION public.bazar_place_order(p_business_id uuid, p_customer_name text, p_customer_phone text, p_fulfillment text, p_delivery_address text, p_notes text, p_items jsonb, p_total_cup numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_id uuid;
  v_active boolean;
begin
  select (is_listed = true and status in ('activo', 'por_vencer') and active_until > now())
    into v_active
    from public.bazar_businesses
   where id = p_business_id;

  if not coalesce(v_active, false) then
    raise exception 'La tienda no está activa en este momento.';
  end if;

  insert into public.bazar_orders (
    business_id, customer_name, customer_phone, fulfillment, delivery_address, notes, items, total_cup
  ) values (
    p_business_id,
    left(btrim(coalesce(p_customer_name, 'Cliente')), 100),
    left(btrim(coalesce(p_customer_phone, '')), 40),
    case when p_fulfillment = 'recogida' then 'recogida' else 'domicilio' end,
    left(btrim(coalesce(p_delivery_address, '')), 300),
    left(btrim(coalesce(p_notes, '')), 500),
    coalesce(p_items, '[]'::jsonb),
    greatest(0, round(coalesce(p_total_cup, 0)::numeric, 2))
  ) returning id into v_id;

  update public.bazar_businesses
     set orders_count = orders_count + 1
   where id = p_business_id;

  return v_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.bazar_request_recharge(p_business_id uuid, p_amount_cup numeric, p_cycle_id text DEFAULT 'tokens_bazr'::text, p_note text DEFAULT ''::text, p_wallet text DEFAULT 'bazr'::text)
 RETURNS bazar_credit_ledger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.bazar_sync_permanence(p_business_id uuid)
 RETURNS bazar_businesses
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select p.role = 'ADMIN' from public.profiles p where p.id = auth.uid()), false)
$function$
;

CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at := now();
  return new;
end;
$function$
;

CREATE TRIGGER bazar_businesses_updated_at BEFORE UPDATE ON public.bazar_businesses FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER bazar_guard_business_update BEFORE UPDATE ON public.bazar_businesses FOR EACH ROW EXECUTE FUNCTION bazar_guard_business_update();

CREATE TRIGGER bazar_products_updated_at BEFORE UPDATE ON public.bazar_products FOR EACH ROW EXECUTE FUNCTION set_updated_at();

alter table public."profiles" enable row level security;

revoke all on public."profiles" from public, anon, authenticated;

grant all on public."profiles" to service_role;

alter table public."bazar_businesses" enable row level security;

revoke all on public."bazar_businesses" from public, anon, authenticated;

grant all on public."bazar_businesses" to service_role;

alter table public."bazar_store_categories" enable row level security;

revoke all on public."bazar_store_categories" from public, anon, authenticated;

grant all on public."bazar_store_categories" to service_role;

alter table public."bazar_products" enable row level security;

revoke all on public."bazar_products" from public, anon, authenticated;

grant all on public."bazar_products" to service_role;

alter table public."bazar_orders" enable row level security;

revoke all on public."bazar_orders" from public, anon, authenticated;

grant all on public."bazar_orders" to service_role;

alter table public."bazar_credit_ledger" enable row level security;

revoke all on public."bazar_credit_ledger" from public, anon, authenticated;

grant all on public."bazar_credit_ledger" to service_role;

alter table public."bazar_agent_settings" enable row level security;

revoke all on public."bazar_agent_settings" from public, anon, authenticated;

grant all on public."bazar_agent_settings" to service_role;

alter table public."bazar_wallet_exchanges" enable row level security;

revoke all on public."bazar_wallet_exchanges" from public, anon, authenticated;

grant all on public."bazar_wallet_exchanges" to service_role;

create policy "bazar_agent_settings: owner" on public."bazar_agent_settings" as PERMISSIVE for ALL to "authenticated" using ((EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_agent_settings.business_id) AND ((b.owner_id = auth.uid()) OR is_admin()))))) with check ((EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_agent_settings.business_id) AND ((b.owner_id = auth.uid()) OR is_admin())))));

create policy "bazar_businesses: admin delete" on public."bazar_businesses" as PERMISSIVE for DELETE to "authenticated" using (is_admin());

create policy "bazar_businesses: owner write" on public."bazar_businesses" as PERMISSIVE for UPDATE to "authenticated" using (((owner_id = auth.uid()) OR is_admin())) with check (((owner_id = auth.uid()) OR is_admin()));

create policy "bazar_businesses: public active read" on public."bazar_businesses" as PERMISSIVE for SELECT to "anon", "authenticated" using ((((is_listed = true) AND (status = ANY (ARRAY['activo'::text, 'por_vencer'::text])) AND (active_until > now())) OR (owner_id = auth.uid()) OR is_admin()));

create policy "bazar_credit_ledger: owner read" on public."bazar_credit_ledger" as PERMISSIVE for SELECT to "authenticated" using ((EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_credit_ledger.business_id) AND ((b.owner_id = auth.uid()) OR is_admin())))));

create policy "bazar_orders: owner read" on public."bazar_orders" as PERMISSIVE for SELECT to "authenticated" using ((EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_orders.business_id) AND ((b.owner_id = auth.uid()) OR is_admin())))));

create policy "bazar_orders: owner update" on public."bazar_orders" as PERMISSIVE for UPDATE to "authenticated" using ((EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_orders.business_id) AND ((b.owner_id = auth.uid()) OR is_admin()))))) with check ((EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_orders.business_id) AND ((b.owner_id = auth.uid()) OR is_admin())))));

create policy "bazar_products: owner all" on public."bazar_products" as PERMISSIVE for ALL to "authenticated" using ((EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_products.business_id) AND ((b.owner_id = auth.uid()) OR is_admin()))))) with check ((EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_products.business_id) AND ((b.owner_id = auth.uid()) OR is_admin())))));

create policy "bazar_products: read" on public."bazar_products" as PERMISSIVE for SELECT to "anon", "authenticated" using ((((active = true) AND (EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_products.business_id) AND (b.is_listed = true) AND (b.status = ANY (ARRAY['activo'::text, 'por_vencer'::text])) AND (b.active_until > now()))))) OR (EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_products.business_id) AND ((b.owner_id = auth.uid()) OR is_admin()))))));

create policy "bazar_store_categories: owner all" on public."bazar_store_categories" as PERMISSIVE for ALL to "authenticated" using ((EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_store_categories.business_id) AND ((b.owner_id = auth.uid()) OR is_admin()))))) with check ((EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_store_categories.business_id) AND ((b.owner_id = auth.uid()) OR is_admin())))));

create policy "bazar_store_categories: read" on public."bazar_store_categories" as PERMISSIVE for SELECT to "anon", "authenticated" using (((active = true) OR (EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_store_categories.business_id) AND ((b.owner_id = auth.uid()) OR is_admin()))))));

create policy "bazar_exchanges: owner read" on public."bazar_wallet_exchanges" as PERMISSIVE for SELECT to "authenticated" using ((EXISTS ( SELECT 1
   FROM bazar_businesses b
  WHERE ((b.id = bazar_wallet_exchanges.business_id) AND ((b.owner_id = auth.uid()) OR is_admin())))));

create policy bazar_profiles_read on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());

grant select on public.profiles to authenticated;

grant INSERT on public."bazar_agent_settings" to authenticated;

grant SELECT on public."bazar_agent_settings" to authenticated;

grant UPDATE on public."bazar_agent_settings" to authenticated;

grant DELETE on public."bazar_agent_settings" to authenticated;

grant TRUNCATE on public."bazar_agent_settings" to authenticated;

grant REFERENCES on public."bazar_agent_settings" to authenticated;

grant TRIGGER on public."bazar_agent_settings" to authenticated;

grant SELECT on public."bazar_businesses" to anon;

grant SELECT on public."bazar_businesses" to authenticated;

grant UPDATE on public."bazar_businesses" to authenticated;

grant DELETE on public."bazar_businesses" to authenticated;

grant SELECT on public."bazar_credit_ledger" to authenticated;

grant SELECT on public."bazar_orders" to authenticated;

grant UPDATE on public."bazar_orders" to authenticated;

grant SELECT on public."bazar_products" to anon;

grant INSERT on public."bazar_products" to authenticated;

grant SELECT on public."bazar_products" to authenticated;

grant UPDATE on public."bazar_products" to authenticated;

grant DELETE on public."bazar_products" to authenticated;

grant SELECT on public."bazar_store_categories" to anon;

grant INSERT on public."bazar_store_categories" to authenticated;

grant SELECT on public."bazar_store_categories" to authenticated;

grant UPDATE on public."bazar_store_categories" to authenticated;

grant DELETE on public."bazar_store_categories" to authenticated;

grant SELECT on public."bazar_wallet_exchanges" to authenticated;

revoke all on function public.bazar_admin_apply_credit(p_business_id uuid, p_amount_cup numeric, p_cycle_id text, p_note text, p_request_id uuid, p_wallet text) from public, anon, authenticated;

grant all on function public.bazar_admin_apply_credit(p_business_id uuid, p_amount_cup numeric, p_cycle_id text, p_note text, p_request_id uuid, p_wallet text) to service_role;

grant EXECUTE on function public.bazar_admin_apply_credit(p_business_id uuid, p_amount_cup numeric, p_cycle_id text, p_note text, p_request_id uuid, p_wallet text) to authenticated;

revoke all on function public.bazar_admin_set_wallets(p_business_id uuid, p_bazr numeric, p_baz numeric, p_note text) from public, anon, authenticated;

grant all on function public.bazar_admin_set_wallets(p_business_id uuid, p_bazr numeric, p_baz numeric, p_note text) to service_role;

grant EXECUTE on function public.bazar_admin_set_wallets(p_business_id uuid, p_bazr numeric, p_baz numeric, p_note text) to authenticated;

revoke all on function public.bazar_consume_baz(p_business_id uuid, p_amount numeric, p_action text, p_note text) from public, anon, authenticated;

grant all on function public.bazar_consume_baz(p_business_id uuid, p_amount numeric, p_action text, p_note text) to service_role;

grant EXECUTE on function public.bazar_consume_baz(p_business_id uuid, p_amount numeric, p_action text, p_note text) to authenticated;

revoke all on function public.bazar_exchange_wallets(p_business_id uuid, p_source text, p_amount numeric, p_request_id uuid) from public, anon, authenticated;

grant all on function public.bazar_exchange_wallets(p_business_id uuid, p_source text, p_amount numeric, p_request_id uuid) to service_role;

grant EXECUTE on function public.bazar_exchange_wallets(p_business_id uuid, p_source text, p_amount numeric, p_request_id uuid) to authenticated;

revoke all on function public.bazar_guard_business_update() from public, anon, authenticated;

grant all on function public.bazar_guard_business_update() to service_role;

grant EXECUTE on function public.bazar_guard_business_update() to public;

grant EXECUTE on function public.bazar_guard_business_update() to anon;

grant EXECUTE on function public.bazar_guard_business_update() to authenticated;

revoke all on function public.bazar_increment_view(p_slug text) from public, anon, authenticated;

grant all on function public.bazar_increment_view(p_slug text) to service_role;

grant EXECUTE on function public.bazar_increment_view(p_slug text) to anon;

grant EXECUTE on function public.bazar_increment_view(p_slug text) to authenticated;

revoke all on function public.bazar_place_order(p_business_id uuid, p_customer_name text, p_customer_phone text, p_fulfillment text, p_delivery_address text, p_notes text, p_items jsonb, p_total_cup numeric) from public, anon, authenticated;

grant all on function public.bazar_place_order(p_business_id uuid, p_customer_name text, p_customer_phone text, p_fulfillment text, p_delivery_address text, p_notes text, p_items jsonb, p_total_cup numeric) to service_role;

grant EXECUTE on function public.bazar_place_order(p_business_id uuid, p_customer_name text, p_customer_phone text, p_fulfillment text, p_delivery_address text, p_notes text, p_items jsonb, p_total_cup numeric) to anon;

grant EXECUTE on function public.bazar_place_order(p_business_id uuid, p_customer_name text, p_customer_phone text, p_fulfillment text, p_delivery_address text, p_notes text, p_items jsonb, p_total_cup numeric) to authenticated;

revoke all on function public.bazar_request_recharge(p_business_id uuid, p_amount_cup numeric, p_cycle_id text, p_note text, p_wallet text) from public, anon, authenticated;

grant all on function public.bazar_request_recharge(p_business_id uuid, p_amount_cup numeric, p_cycle_id text, p_note text, p_wallet text) to service_role;

grant EXECUTE on function public.bazar_request_recharge(p_business_id uuid, p_amount_cup numeric, p_cycle_id text, p_note text, p_wallet text) to authenticated;

revoke all on function public.bazar_sync_permanence(p_business_id uuid) from public, anon, authenticated;

grant all on function public.bazar_sync_permanence(p_business_id uuid) to service_role;

grant EXECUTE on function public.bazar_sync_permanence(p_business_id uuid) to authenticated;

revoke all on function public.is_admin() from public, anon, authenticated;

grant all on function public.is_admin() to service_role;

grant EXECUTE on function public.is_admin() to public;

grant EXECUTE on function public.is_admin() to anon;

grant EXECUTE on function public.is_admin() to authenticated;

revoke all on function public.set_updated_at() from public, anon, authenticated;

grant all on function public.set_updated_at() to service_role;

grant EXECUTE on function public.set_updated_at() to public;

grant EXECUTE on function public.set_updated_at() to anon;

grant EXECUTE on function public.set_updated_at() to authenticated;

commit;
