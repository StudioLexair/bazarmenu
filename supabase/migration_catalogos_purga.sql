-- Purga de catálogos vencidos en D1: cada hora pg_cron llama a la función con la clave de Vault.
-- La clave 'catalog_purge_key' está en Vault y el secreto CATALOG_PURGE_KEY en la función (no se guardan aquí).
select cron.unschedule('catalog-purge') where exists (select 1 from cron.job where jobname = 'catalog-purge');
select cron.schedule('catalog-purge', '5 * * * *', $$
  select net.http_post(
    url := 'https://ywrspyrplgwxkwdboaiz.supabase.co/functions/v1/catalog-links?action=purge',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-purge-key', (select decrypted_secret from vault.decrypted_secrets where name = 'catalog_purge_key')),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$$);
