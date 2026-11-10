-- Herramientas 1 a 6 (base de datos): tasa MLC, zonas de envío, pedidos con alerta a Telegram y contratos digitales.
-- Secretos: el token del bot y el ID del chat viven en Vault (telegram_bot_token, telegram_chat_id).
-- Ningún secreto se guarda en web_site_settings, que es de lectura pública.

-- 0) Extensión para llamadas HTTP desde la base (alertas a Telegram).
create extension if not exists pg_net with schema extensions;

-- 1) Tasa de referencia MLC (CUP por 1 MLC). Se edita desde /admin.
alter table public.web_site_settings drop constraint if exists web_site_settings_mlc_range;
alter table public.web_site_settings add constraint web_site_settings_mlc_range check (
  key <> 'mlc_reference_cup'
  or (jsonb_typeof(value) = 'number' and (value #>> '{}')::numeric between 100 and 10000)
);

-- 2) Zonas de reparto y costo de mensajería en CUP.
-- is_example = true marca los valores de demostración hasta que Yolexis los confirme desde /admin.
create table if not exists public.web_delivery_zones (
  id            uuid primary key default gen_random_uuid(),
  municipality  text not null check (char_length(municipality) between 2 and 60),
  zone          text not null check (char_length(zone) between 2 and 80),
  fee_cup       integer not null check (fee_cup between 0 and 100000),
  is_example    boolean not null default true,
  active        boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  constraint web_delivery_zones_unique unique (municipality, zone)
);

alter table public.web_delivery_zones enable row level security;
revoke all on public.web_delivery_zones from anon, authenticated;
grant select on public.web_delivery_zones to anon, authenticated;
grant insert, update, delete on public.web_delivery_zones to authenticated;

drop policy if exists "zonas: lectura activas" on public.web_delivery_zones;
create policy "zonas: lectura activas" on public.web_delivery_zones
  for select to anon, authenticated using (active or public.is_admin());

drop policy if exists "zonas: admin escribe" on public.web_delivery_zones;
create policy "zonas: admin escribe" on public.web_delivery_zones
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.web_delivery_zones (municipality, zone, fee_cup, is_example, sort_order) values
  ('Playa',                      'Todo el municipio', 500, true, 1),
  ('Plaza de la Revolución',     'Todo el municipio', 500, true, 2),
  ('Centro Habana',              'Todo el municipio', 500, true, 3),
  ('La Habana Vieja',            'Todo el municipio', 500, true, 4),
  ('Regla',                      'Todo el municipio', 600, true, 5),
  ('Habana del Este',            'Todo el municipio', 600, true, 6),
  ('Guanabacoa',                 'Todo el municipio', 700, true, 7),
  ('San Miguel del Padrón',      'Todo el municipio', 600, true, 8),
  ('Diez de Octubre',            'Todo el municipio', 500, true, 9),
  ('Cerro',                      'Todo el municipio', 500, true, 10),
  ('Marianao',                   'Todo el municipio', 500, true, 11),
  ('La Lisa',                    'Todo el municipio', 600, true, 12),
  ('Boyeros',                    'Todo el municipio', 600, true, 13),
  ('Arroyo Naranjo',             'Todo el municipio', 600, true, 14),
  ('Cotorro',                    'Todo el municipio', 700, true, 15),
  ('Otra provincia',             'Envío a provincia', 1500, true, 99)
on conflict (municipality, zone) do nothing;

-- 3) Pedidos. Los totales los calcula el servidor; el cliente solo envía productos, cantidades y precios unitarios.
create table if not exists public.web_orders (
  id               uuid primary key default gen_random_uuid(),
  order_number     text not null unique check (order_number ~ '^PED-[0-9]{6}-[A-Z0-9]{4}$'),
  client_name      text not null check (char_length(client_name) between 2 and 80),
  client_phone     text not null check (client_phone ~ '^\+?[0-9]{8,16}$'),
  municipality     text not null,
  zone             text not null,
  reference        text check (reference is null or char_length(reference) <= 200),
  items            jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  subtotal_cup     integer not null check (subtotal_cup >= 0),
  fee_cup          integer not null check (fee_cup >= 0),
  total_cup        integer not null check (total_cup >= 0),
  total_usd        numeric(12,2),
  currency_view    text not null check (currency_view in ('CUP', 'USD', 'MLC')),
  status           text not null default 'nuevo' check (status in ('nuevo', 'confirmado', 'entregado', 'cancelado')),
  telegram_status  text not null default 'pendiente' check (telegram_status in ('pendiente', 'omitido', 'en_cola')),
  created_at       timestamptz not null default now()
);

create index if not exists web_orders_phone_idx on public.web_orders (client_phone, created_at desc);

alter table public.web_orders enable row level security;
revoke all on public.web_orders from anon, authenticated;
grant select, update on public.web_orders to authenticated;

drop policy if exists "pedidos: admin lee" on public.web_orders;
create policy "pedidos: admin lee" on public.web_orders
  for select to authenticated using (public.is_admin());

drop policy if exists "pedidos: admin actualiza" on public.web_orders;
create policy "pedidos: admin actualiza" on public.web_orders
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- 4) Crear pedido. Valida todo, calcula totales y limita a 5 pedidos por teléfono cada 10 minutos.
create or replace function public.create_web_order(
  p_name text,
  p_phone text,
  p_municipality text,
  p_zone text,
  p_items jsonb,
  p_reference text default null,
  p_currency text default 'CUP'
) returns table (out_order_number text, out_total_cup integer, out_total_usd numeric, out_fee_cup integer)
language plpgsql security definer set search_path = public as $$
declare
  v_name     text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'));
  v_phone    text := regexp_replace(coalesce(p_phone, ''), '[[:space:]()._-]', '', 'g');
  v_muni     text := btrim(coalesce(p_municipality, ''));
  v_zone     text := btrim(coalesce(p_zone, ''));
  v_ref      text := nullif(btrim(regexp_replace(coalesce(p_reference, ''), '[[:cntrl:]]', ' ', 'g')), '');
  v_cur      text := case when upper(coalesce(p_currency, '')) in ('CUP', 'USD', 'MLC') then upper(p_currency) else 'CUP' end;
  v_item     jsonb;
  v_iname    text;
  v_qty_t    text;
  v_price_t  text;
  v_qty      integer;
  v_price    integer;
  v_line     bigint;
  v_sub      bigint := 0;
  v_fee      integer;
  v_total    bigint;
  v_rate     numeric;
  v_usd      numeric;
  v_clean    jsonb := '[]'::jsonb;
  v_recent   integer;
  v_number   text;
  v_code     text;
  v_try      integer := 0;
  v_alpha    text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  i          integer;
begin
  if char_length(v_name) not between 2 and 80 then raise exception 'nombre_invalido'; end if;
  if v_phone !~ '^\+?[0-9]{8,16}$' then raise exception 'telefono_invalido'; end if;
  if v_ref is not null and char_length(v_ref) > 200 then raise exception 'referencia_larga'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'pedido_vacio';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object' then raise exception 'producto_invalido'; end if;
    v_iname := btrim(regexp_replace(coalesce(v_item->>'name', ''), '[[:cntrl:]]', '', 'g'));
    v_qty_t := coalesce(v_item->>'qty', '');
    v_price_t := coalesce(v_item->>'price_cup', '');
    if char_length(v_iname) not between 1 and 120 then raise exception 'producto_invalido'; end if;
    if v_qty_t !~ '^[0-9]{1,2}$' or v_qty_t::integer not between 1 and 99 then raise exception 'cantidad_invalida'; end if;
    if v_price_t !~ '^[0-9]{1,8}$' or v_price_t::integer > 10000000 then raise exception 'precio_invalido'; end if;
    v_qty := v_qty_t::integer;
    v_price := v_price_t::integer;
    v_line := v_qty::bigint * v_price::bigint;
    v_sub := v_sub + v_line;
    v_clean := v_clean || jsonb_build_object('name', v_iname, 'qty', v_qty, 'price_cup', v_price, 'line_cup', v_line);
  end loop;

  select fee_cup into v_fee from public.web_delivery_zones
    where municipality = v_muni and zone = v_zone and active;
  if v_fee is null then raise exception 'zona_no_valida'; end if;

  v_total := v_sub + v_fee;
  if v_total > 10000000 then raise exception 'total_excesivo'; end if;

  select count(*) into v_recent from public.web_orders
    where client_phone = v_phone and created_at > now() - interval '10 minutes';
  if v_recent >= 5 then raise exception 'demasiados_pedidos'; end if;

  select (value #>> '{}')::numeric into v_rate from public.web_site_settings where key = 'usd_reference_cup';
  v_usd := case when v_rate is null or v_rate <= 0 then null else round(v_total::numeric / v_rate, 2) end;

  -- Número PED-AAMMDD-XXXX con reintento si chocara con otro.
  loop
    v_code := '';
    for i in 1..4 loop
      v_code := v_code || substr(v_alpha, 1 + (get_byte(uuid_send(gen_random_uuid()), 0) % length(v_alpha)), 1);
    end loop;
    v_number := 'PED-' || to_char(now() at time zone 'America/Havana', 'YYMMDD') || '-' || v_code;
    exit when not exists (select 1 from public.web_orders where order_number = v_number);
    v_try := v_try + 1;
    if v_try > 5 then raise exception 'numero_no_disponible'; end if;
  end loop;

  insert into public.web_orders (
    order_number, client_name, client_phone, municipality, zone, reference, items,
    subtotal_cup, fee_cup, total_cup, total_usd, currency_view
  ) values (
    v_number, v_name, v_phone, v_muni, v_zone, v_ref, v_clean,
    v_sub, v_fee, v_total, v_usd, v_cur
  );

  return query select v_number, v_total::integer, v_usd, v_fee;
end $$;

revoke all on function public.create_web_order(text, text, text, text, jsonb, text, text) from public;
grant execute on function public.create_web_order(text, text, text, text, jsonb, text, text) to anon, authenticated;

-- 5) Alerta a Telegram al crear un pedido. Texto plano (sin formato) para que nada de lo que escribe el cliente se interprete.
create or replace function public.notify_web_order_telegram() returns trigger
language plpgsql security definer set search_path = public, vault as $$
declare
  v_token text;
  v_chat  text;
  v_items text;
  v_text  text;
begin
  select d.decrypted_secret into v_token from vault.decrypted_secrets d where d.name = 'telegram_bot_token';
  select d.decrypted_secret into v_chat from vault.decrypted_secrets d where d.name = 'telegram_chat_id';

  if v_token is null or v_chat is null then
    update public.web_orders set telegram_status = 'omitido' where id = new.id;
    return new;
  end if;

  select string_agg(format('- %s x%s = %s CUP', i->>'name', i->>'qty', i->>'line_cup'), E'\n')
    into v_items from jsonb_array_elements(new.items) i;

  v_text := left(format(
    E'Nuevo pedido %s\n\n%s\n\nSubtotal: %s CUP\nEnvío (%s, %s): %s CUP\nTotal: %s CUP%s\n\nMunicipio: %s\nCliente: %s\nTeléfono: %s\nReferencia: %s\nMoneda vista: %s',
    new.order_number, v_items, new.subtotal_cup, new.municipality, new.zone, new.fee_cup,
    new.total_cup,
    case when new.total_usd is null then '' else ' (' || new.total_usd::text || ' USD)' end,
    new.municipality, new.client_name, new.client_phone,
    coalesce(new.reference, '-'), new.currency_view
  ), 4000);

  perform net.http_post(
    url     := 'https://api.telegram.org/bot' || v_token || '/sendMessage',
    body    := jsonb_build_object('chat_id', v_chat, 'text', v_text, 'disable_web_page_preview', true),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 5000
  );

  update public.web_orders set telegram_status = 'en_cola' where id = new.id;
  return new;
end $$;

drop trigger if exists web_orders_telegram on public.web_orders;
create trigger web_orders_telegram after insert on public.web_orders
  for each row execute function public.notify_web_order_telegram();

-- 6) Administración del chat de Telegram y estado de la configuración (sin mostrar los valores).
create or replace function public.admin_set_telegram_chat(p_chat text) returns void
language plpgsql security definer set search_path = public, vault as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'no_autorizado'; end if;
  if coalesce(p_chat, '') !~ '^-?[0-9]{5,15}$' then raise exception 'chat_invalido'; end if;
  select id into v_id from vault.secrets where name = 'telegram_chat_id';
  if v_id is null then
    perform vault.create_secret(p_chat, 'telegram_chat_id', 'ID del chat de Telegram que recibe las alertas de pedidos');
  else
    perform vault.update_secret(v_id, p_chat);
  end if;
end $$;

create or replace function public.admin_telegram_status() returns jsonb
language plpgsql security definer set search_path = public, vault as $$
begin
  if not public.is_admin() then raise exception 'no_autorizado'; end if;
  return jsonb_build_object(
    'token_configurado', exists (select 1 from vault.secrets where name = 'telegram_bot_token'),
    'chat_configurado', exists (select 1 from vault.secrets where name = 'telegram_chat_id')
  );
end $$;

revoke all on function public.admin_set_telegram_chat(text) from public;
revoke all on function public.admin_telegram_status() from public;
grant execute on function public.admin_set_telegram_chat(text) to authenticated;
grant execute on function public.admin_telegram_status() to authenticated;

-- 7) Contratos digitales (ACU-AAAA-XXXX). El enlace /contrato/:id usa un UUID aleatorio.
create table if not exists public.web_contracts (
  id              uuid primary key default gen_random_uuid(),
  contract_number text not null unique check (contract_number ~ '^ACU-[0-9]{4}-[A-Z0-9]{4}$'),
  client_name     text not null check (char_length(client_name) between 2 and 80),
  client_phone    text not null check (client_phone ~ '^\+?[0-9]{8,16}$'),
  plan_name       text not null check (char_length(plan_name) between 2 and 80),
  total_cup       integer not null check (total_cup > 0),
  advance_cup     integer not null check (advance_cup > 0 and advance_cup <= total_cup),
  scope_items     jsonb not null check (jsonb_typeof(scope_items) = 'array' and jsonb_array_length(scope_items) between 1 and 40),
  phases          jsonb not null default '[]'::jsonb check (jsonb_typeof(phases) = 'array'),
  timeline_text   text not null check (char_length(timeline_text) between 2 and 600),
  warranty_text   text not null check (char_length(warranty_text) between 2 and 1000),
  content_hash    text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  status          text not null default 'borrador' check (status in ('borrador', 'firmado')),
  signer_name     text check (signer_name is null or char_length(signer_name) between 2 and 80),
  signature_data  text check (signature_data is null or char_length(signature_data) <= 300000),
  signature_hash  text check (signature_hash is null or signature_hash ~ '^[0-9a-f]{64}$'),
  signed_at       timestamptz,
  created_at      timestamptz not null default now(),
  constraint web_contracts_signed_consistency check (
    (status = 'borrador' and signed_at is null and signature_data is null)
    or (status = 'firmado' and signed_at is not null and signature_data is not null and signature_hash is not null and signer_name is not null)
  )
);

alter table public.web_contracts enable row level security;
revoke all on public.web_contracts from anon, authenticated;
grant select on public.web_contracts to authenticated;

drop policy if exists "contratos: admin lee" on public.web_contracts;
create policy "contratos: admin lee" on public.web_contracts
  for select to authenticated using (public.is_admin());

-- 7a) El administrador crea el contrato (sin tabla pública; devuelve el número y el id para el enlace).
create or replace function public.admin_create_contract(
  p_client_name text,
  p_client_phone text,
  p_plan_name text,
  p_total_cup integer,
  p_advance_cup integer,
  p_scope jsonb,
  p_phases jsonb,
  p_timeline text,
  p_warranty text
) returns table (out_id uuid, out_contract_number text)
language plpgsql security definer set search_path = public as $$
declare
  v_name     text := btrim(regexp_replace(coalesce(p_client_name, ''), '[[:cntrl:]]', '', 'g'));
  v_phone    text := regexp_replace(coalesce(p_client_phone, ''), '[[:space:]()._-]', '', 'g');
  v_plan     text := btrim(regexp_replace(coalesce(p_plan_name, ''), '[[:cntrl:]]', '', 'g'));
  v_timeline text := btrim(regexp_replace(coalesce(p_timeline, ''), '[[:cntrl:]]', ' ', 'g'));
  v_warranty text := btrim(regexp_replace(coalesce(p_warranty, ''), '[[:cntrl:]]', ' ', 'g'));
  v_scope    jsonb := '[]'::jsonb;
  v_item     jsonb;
  v_text     text;
  v_phase    jsonb;
  v_phases   jsonb := '[]'::jsonb;
  v_days     text;
  v_number   text;
  v_code     text;
  v_hash     text;
  v_id       uuid;
  v_alpha    text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  i          integer;
begin
  if not public.is_admin() then raise exception 'no_autorizado'; end if;
  if char_length(v_name) not between 2 and 80 then raise exception 'nombre_invalido'; end if;
  if v_phone !~ '^\+?[0-9]{8,16}$' then raise exception 'telefono_invalido'; end if;
  if char_length(v_plan) not between 2 and 80 then raise exception 'plan_invalido'; end if;
  if p_total_cup is null or p_total_cup <= 0 or p_total_cup > 10000000 then raise exception 'total_invalido'; end if;
  if p_advance_cup is null or p_advance_cup <= 0 or p_advance_cup > p_total_cup then raise exception 'anticipo_invalido'; end if;
  if char_length(v_timeline) not between 2 and 600 then raise exception 'plazos_invalidos'; end if;
  if char_length(v_warranty) not between 2 and 1000 then raise exception 'garantia_invalida'; end if;
  if p_scope is null or jsonb_typeof(p_scope) <> 'array' or jsonb_array_length(p_scope) not between 1 and 40 then
    raise exception 'alcance_vacio';
  end if;

  for v_item in select value from jsonb_array_elements(p_scope) loop
    v_text := btrim(regexp_replace(coalesce(v_item #>> '{}', ''), '[[:cntrl:]]', ' ', 'g'));
    if char_length(v_text) not between 1 and 200 then raise exception 'alcance_invalido'; end if;
    v_scope := v_scope || to_jsonb(v_text);
  end loop;

  if p_phases is not null and jsonb_typeof(p_phases) = 'array' then
    for v_phase in select value from jsonb_array_elements(p_phases) loop
      v_text := btrim(regexp_replace(coalesce(v_phase->>'name', ''), '[[:cntrl:]]', '', 'g'));
      v_days := coalesce(v_phase->>'days', '');
      if char_length(v_text) not between 1 and 80 or v_days !~ '^[0-9]{1,3}$' then raise exception 'fase_invalida'; end if;
      v_phases := v_phases || jsonb_build_object('name', v_text, 'days', v_days::integer);
    end loop;
  end if;

  loop
    v_code := '';
    for i in 1..4 loop
      v_code := v_code || substr(v_alpha, 1 + (get_byte(uuid_send(gen_random_uuid()), 0) % length(v_alpha)), 1);
    end loop;
    v_number := 'ACU-' || to_char(now() at time zone 'America/Havana', 'YYYY') || '-' || v_code;
    exit when not exists (select 1 from public.web_contracts where contract_number = v_number);
  end loop;

  v_hash := encode(sha256(convert_to(concat_ws('|', v_number, v_name, v_plan, p_total_cup::text,
    p_advance_cup::text, v_scope::text, v_phases::text, v_timeline, v_warranty), 'UTF8')), 'hex');

  insert into public.web_contracts (
    contract_number, client_name, client_phone, plan_name, total_cup, advance_cup,
    scope_items, phases, timeline_text, warranty_text, content_hash
  ) values (
    v_number, v_name, v_phone, v_plan, p_total_cup, p_advance_cup,
    v_scope, v_phases, v_timeline, v_warranty, v_hash
  ) returning id into v_id;

  return query select v_id, v_number;
end $$;

-- 7b) Lectura pública por id: sin teléfono, solo lo necesario para firmar.
create or replace function public.get_contract(p_id uuid) returns table (
  out_contract_number text, out_client_name text, out_plan_name text, out_total_cup integer,
  out_advance_cup integer, out_scope_items jsonb, out_phases jsonb, out_timeline_text text,
  out_warranty_text text, out_content_hash text, out_status text, out_signer_name text,
  out_signed_at timestamptz, out_signature_hash text
) language sql security definer set search_path = public stable as $$
  select c.contract_number, c.client_name, c.plan_name, c.total_cup, c.advance_cup, c.scope_items,
         c.phases, c.timeline_text, c.warranty_text, c.content_hash, c.status, c.signer_name,
         c.signed_at, c.signature_hash
  from public.web_contracts c where c.id = p_id;
$$;

-- 7c) Firma. Exige el mismo hash del contenido que vio el cliente y una imagen PNG en base64.
create or replace function public.sign_contract(
  p_id uuid,
  p_signer text,
  p_signature text,
  p_content_hash text
) returns table (out_contract_number text, out_signed_at timestamptz, out_signature_hash text)
language plpgsql security definer set search_path = public as $$
declare
  v_signer text := btrim(regexp_replace(coalesce(p_signer, ''), '[[:cntrl:]]', '', 'g'));
  v_row    public.web_contracts%rowtype;
  v_now    timestamptz := now();
  v_sig_h  text;
begin
  select * into v_row from public.web_contracts where id = p_id for update;
  if not found then raise exception 'contrato_no_encontrado'; end if;
  if v_row.status <> 'borrador' then raise exception 'ya_firmado'; end if;
  if p_content_hash is distinct from v_row.content_hash then raise exception 'contenido_cambiado'; end if;
  if char_length(v_signer) not between 2 and 80 then raise exception 'nombre_invalido'; end if;
  if coalesce(p_signature, '') !~ '^data:image/png;base64,[A-Za-z0-9+/=]{200,}$' then raise exception 'firma_invalida'; end if;
  if char_length(p_signature) > 300000 then raise exception 'firma_grande'; end if;

  v_sig_h := encode(sha256(convert_to(v_row.content_hash || '|' || p_signature || '|' || v_now::text, 'UTF8')), 'hex');

  update public.web_contracts set
    status = 'firmado', signer_name = v_signer, signature_data = p_signature,
    signed_at = v_now, signature_hash = v_sig_h
  where id = p_id;

  return query select v_row.contract_number, v_now, v_sig_h;
end $$;

-- Permisos de las funciones públicas
revoke all on function public.get_contract(uuid) from public;
revoke all on function public.sign_contract(uuid, text, text, text) from public;
revoke all on function public.admin_create_contract(text, text, text, integer, integer, jsonb, jsonb, text, text) from public;
grant execute on function public.get_contract(uuid) to anon, authenticated;
grant execute on function public.sign_contract(uuid, text, text, text) to anon, authenticated;
grant execute on function public.admin_create_contract(text, text, text, integer, integer, jsonb, jsonb, text, text) to authenticated;
