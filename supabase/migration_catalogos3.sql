-- Catálogo con nombre propio: /catalogo/nombre-del-negocio (único entre enlaces activos).
-- Un usuario tiene un enlace activo; si cambia el nombre, el enlace toma el nuevo nombre.

alter table public.web_catalog_links add column if not exists slug text;
update public.web_catalog_links set slug = token where slug is null;
alter table public.web_catalog_links alter column slug set not null;
create unique index if not exists web_catalog_links_slug_key on public.web_catalog_links (slug);

drop function if exists public.catalog_claim_link(uuid, timestamptz);
create or replace function public.catalog_claim_link(p_owner uuid, p_expires timestamptz, p_slug text)
returns table (token text, shard smallint, expires_at timestamptz, created boolean, slug text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token text;
  v_shard smallint;
  v_exp timestamptz;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('slug:' || p_slug, 0));

  -- Un nombre vencido queda libre.
  delete from public.web_catalog_links l
  where l.slug = p_slug and l.expires_at <= now() and l.owner_id <> p_owner;

  if exists (select 1 from public.web_catalog_links l where l.slug = p_slug and l.owner_id <> p_owner) then
    raise exception 'slug_taken' using errcode = 'P0001';
  end if;

  select l.id, l.token, l.shard, l.expires_at into v_id, v_token, v_shard, v_exp
  from public.web_catalog_links l
  where l.owner_id = p_owner and l.expires_at > now()
  order by l.created_at desc
  limit 1;

  if found then
    update public.web_catalog_links set slug = p_slug where id = v_id;
    return query select v_token, v_shard, v_exp, false, p_slug;
    return;
  end if;

  -- Restos vencidos del mismo dueño con ese nombre.
  delete from public.web_catalog_links l where l.slug = p_slug and l.owner_id = p_owner;

  v_shard := public.catalog_next_shard();
  v_token := 's' || lpad(v_shard::text, 2, '0') || '-'
    || translate(rtrim(encode(extensions.gen_random_bytes(18), 'base64'), '='), '+/', '-_');

  insert into public.web_catalog_links (owner_id, token, shard, expires_at, slug)
  values (p_owner, v_token, v_shard, p_expires, p_slug);

  return query select v_token, v_shard, p_expires, true, p_slug;
end;
$$;
revoke all on function public.catalog_claim_link(uuid, timestamptz, text) from public, anon, authenticated;
