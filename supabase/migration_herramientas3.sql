-- Herramienta 3 (ajuste): las alertas de pedidos llegan a varios chats de Telegram.
-- Vault guarda telegram_chat_id como lista separada por comas (por ejemplo: "6426157677,123456789").

-- 1) El disparador envía una alerta por cada chat de la lista.
create or replace function public.notify_web_order_telegram() returns trigger
language plpgsql security definer set search_path = public, vault as $$
declare
  v_token  text;
  v_chats  text;
  v_chat   text;
  v_items  text;
  v_text   text;
begin
  select d.decrypted_secret into v_token from vault.decrypted_secrets d where d.name = 'telegram_bot_token';
  select d.decrypted_secret into v_chats from vault.decrypted_secrets d where d.name = 'telegram_chat_id';

  if v_token is null or v_chats is null or btrim(v_chats) = '' then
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

  for v_chat in select btrim(x) from unnest(string_to_array(v_chats, ',')) as x where btrim(x) <> '' loop
    perform net.http_post(
      url     := 'https://api.telegram.org/bot' || v_token || '/sendMessage',
      body    := jsonb_build_object('chat_id', v_chat, 'text', v_text, 'disable_web_page_preview', true),
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 5000
    );
  end loop;

  update public.web_orders set telegram_status = 'en_cola' where id = new.id;
  return new;
end $$;

-- 2) El administrador guarda uno o varios IDs de chat (separados por comas o espacios).
create or replace function public.admin_set_telegram_chat(p_chat text) returns void
language plpgsql security definer set search_path = public, vault as $$
declare
  v_clean text;
  v_id    uuid;
begin
  if not public.is_admin() then raise exception 'no_autorizado'; end if;
  v_clean := regexp_replace(coalesce(p_chat, ''), '[[:space:]]+', '', 'g');
  if v_clean !~ '^-?[0-9]{5,15}(,-?[0-9]{5,15}){0,4}$' then raise exception 'chat_invalido'; end if;
  select id into v_id from vault.secrets where name = 'telegram_chat_id';
  if v_id is null then
    perform vault.create_secret(v_clean, 'telegram_chat_id', 'IDs de chat de Telegram que reciben las alertas de pedidos (separados por comas)');
  else
    perform vault.update_secret(v_id, v_clean);
  end if;
end $$;

revoke all on function public.admin_set_telegram_chat(text) from public;
grant execute on function public.admin_set_telegram_chat(text) to authenticated;
