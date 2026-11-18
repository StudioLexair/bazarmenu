-- Árbol interactivo de dispositivos StockDesk: enlace padre-hijo (cuerda/soga) entre Semilla Madre y equipos hijos.

alter table public.web_stockdesk_devices
  add column if not exists parent_device_id uuid references public.web_stockdesk_devices(id) on delete set null,
  add column if not exists rope_label text;

create or replace function public.stockdesk_devices_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_status jsonb;
  v_owner_uid uuid;
  v_devices jsonb := '[]'::jsonb;
  v_tokens jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'Inicia sesión para consultar tus equipos y tokens.';
  end if;

  v_status := public.stockdesk_access_status();
  if coalesce((v_status->>'allowed')::boolean, false) = false then
    raise exception 'Tu cuenta no tiene acceso activo a StockDesk Online.';
  end if;

  v_owner_uid := coalesce((v_status->>'owner_user_id')::uuid, v_uid);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'device_fingerprint', d.device_fingerprint,
    'device_name', d.device_name,
    'platform', d.platform,
    'token_used', d.token_used,
    'active', d.active,
    'parent_device_id', d.parent_device_id,
    'rope_label', d.rope_label,
    'last_seen_at', d.last_seen_at,
    'created_at', d.created_at,
    'is_owner_account', (d.operator_user_id is null or d.operator_user_id = d.owner_user_id)
  ) order by d.created_at asc), '[]'::jsonb)
  into v_devices
  from public.web_stockdesk_devices d
  where d.owner_user_id = v_owner_uid and d.active = true;

  if v_owner_uid = v_uid or public.is_admin() then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id,
      'token_code', t.token_code,
      'machine_label', t.machine_label,
      'platform_hint', t.platform_hint,
      'signature_digest', t.signature_digest,
      'status', t.status,
      'activated_device_id', t.activated_device_id,
      'expires_at', t.expires_at,
      'activated_at', t.activated_at,
      'created_at', t.created_at
    ) order by t.created_at desc), '[]'::jsonb)
    into v_tokens
    from public.web_stockdesk_machine_tokens t
    where t.owner_user_id = v_owner_uid
      and t.status in ('pending', 'activated');
  end if;

  return jsonb_build_object(
    'status', v_status,
    'devices', v_devices,
    'tokens', v_tokens
  );
end;
$$;

revoke all on function public.stockdesk_devices_overview() from public;
grant execute on function public.stockdesk_devices_overview() to authenticated;

create or replace function public.stockdesk_set_device_link(
  p_device_id uuid,
  p_parent_device_id uuid default null,
  p_rope_label text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_owner_uid uuid;
  v_dev public.web_stockdesk_devices;
  v_parent public.web_stockdesk_devices;
  v_rope text := nullif(left(btrim(coalesce(p_rope_label, '')), 40), '');
begin
  if v_uid is null then
    raise exception 'Inicia sesión para editar la conexión del árbol.';
  end if;

  select * into v_dev
  from public.web_stockdesk_devices
  where id = p_device_id and active = true;

  if not found then
    raise exception 'Dispositivo no encontrado o revocado.';
  end if;

  if v_dev.owner_user_id <> v_uid and not public.is_admin() then
    raise exception 'Solo el titular puede reconfigurar las conexiones del árbol.';
  end if;

  v_owner_uid := v_dev.owner_user_id;

  if p_parent_device_id is not null then
    if p_parent_device_id = p_device_id then
      raise exception 'Un equipo no puede conectarse consigo mismo.';
    end if;
    select * into v_parent
    from public.web_stockdesk_devices
    where id = p_parent_device_id
      and owner_user_id = v_owner_uid
      and active = true;
    if not found then
      raise exception 'El nodo destino no existe en este negocio.';
    end if;
    if v_parent.parent_device_id = p_device_id then
      raise exception 'No se permiten bucles circulares entre equipos.';
    end if;
  end if;

  update public.web_stockdesk_devices
  set parent_device_id = p_parent_device_id,
      rope_label = v_rope
  where id = p_device_id;

  return public.stockdesk_devices_overview();
end;
$$;

revoke all on function public.stockdesk_set_device_link(uuid, uuid, text) from public;
grant execute on function public.stockdesk_set_device_link(uuid, uuid, text) to authenticated;
