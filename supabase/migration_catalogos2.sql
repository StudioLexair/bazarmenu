-- Enlace de catálogo: una sola alta por usuario aunque lleguen peticiones simultáneas.
-- El candado (advisory lock por usuario) se libera al terminar la transacción.
drop function if exists public.catalog_claim_link(uuid, text, smallint, timestamptz);
create or replace function public.catalog_claim_link(p_owner uuid, p_expires timestamptz)
returns table (token text, shard smallint, expires_at timestamptz, created boolean)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token text;
  v_shard smallint;
  v_exp timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 0));

  select l.token, l.shard, l.expires_at into v_token, v_shard, v_exp
  from public.web_catalog_links l
  where l.owner_id = p_owner and l.expires_at > now()
  order by l.created_at desc
  limit 1;

  if found then
    return query select v_token, v_shard, v_exp, false;
    return;
  end if;

  -- Round robin entre las 10 bases D1 y token con el shard en el prefijo (sNN-...).
  v_shard := public.catalog_next_shard();
  v_token := 's' || lpad(v_shard::text, 2, '0') || '-'
    || translate(rtrim(encode(extensions.gen_random_bytes(18), 'base64'), '='), '+/', '-_');

  insert into public.web_catalog_links (owner_id, token, shard, expires_at)
  values (p_owner, v_token, v_shard, p_expires);

  return query select v_token, v_shard, p_expires, true;
end;
$$;
revoke all on function public.catalog_claim_link(uuid, timestamptz) from public, anon, authenticated;

-- Quitar un enlace reservado si falla la escritura en D1.
create or replace function public.catalog_release_link(p_token text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.web_catalog_links where token = p_token;
$$;
revoke all on function public.catalog_release_link(text) from public, anon, authenticated;
