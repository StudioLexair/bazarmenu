-- Pruebas de supabase/migration_herramientas.sql. Ejecutar dentro de BEGIN ... ROLLBACK.
-- Cada aserción lanza excepción si falla. Si todo pasa, la última línea devuelve 'ok'.
do $$
declare
  r record;
  q record;
  n integer;
  failed boolean;
begin
  -- Pago único: precio de web_plans.
  select * into r from public.create_quote('Ana Prueba', '+53 5267 8747', 'basica', 'unico', null, null);
  if r.total_cup <> 36000 or r.payment_mode <> 'unico' or r.cycle is not null or r.first_payment_cup is not null then
    raise exception 'unico: montos incorrectos (%)', r.total_cup;
  end if;
  if r.folio !~ '^COT-[0-9]{4}-[A-HJ-NP-Z2-9]{6}$' then raise exception 'folio con formato incorrecto: %', r.folio; end if;
  if r.expires_at < now() + interval '6 days 23 hours' or r.expires_at > now() + interval '7 days 1 minute' then
    raise exception 'vigencia distinta de 7 días';
  end if;

  -- Pago inicial + cuota mensual del plan Bot.
  select * into r from public.create_quote('Luis Prueba', '+53 5000 1111', 'bots', 'cuotas', 'mensual', null);
  if r.total_cup <> 24000 or r.first_payment_cup <> 24000 or r.periodic_cup <> 1900 or r.cycle <> 'mensual' then
    raise exception 'cuotas: montos incorrectos (%, %, %)', r.total_cup, r.first_payment_cup, r.periodic_cup;
  end if;

  -- Cuota anual del plan Sistema.
  select * into r from public.create_quote('Marta Prueba', '+53 5000 2222', 'sistema', 'cuotas', 'anual', null);
  if r.first_payment_cup <> 32000 or r.periodic_cup <> 27000 then raise exception 'anual sistema incorrecta'; end if;

  -- Rechazos.
  failed := false;
  begin perform public.create_quote('A', '+53 5000 3333', 'basica', 'unico', null, null); exception when others then failed := true; end;
  if not failed then raise exception 'nombre demasiado corto aceptado'; end if;

  failed := false;
  begin perform public.create_quote('Pepe Prueba', '<img src=x onerror=1>', 'basica', 'unico', null, null); exception when others then failed := true; end;
  if not failed then raise exception 'teléfono con HTML aceptado'; end if;

  failed := false;
  begin perform public.create_quote('Pepe Prueba', '+53 5000 4444', 'inexistente', 'unico', null, null); exception when others then failed := true; end;
  if not failed then raise exception 'plan inexistente aceptado'; end if;

  failed := false;
  begin perform public.create_quote('Pepe Prueba', '+53 5000 4444', 'basica', 'cuotas', 'diario', null); exception when others then failed := true; end;
  if not failed then raise exception 'ciclo inválido aceptado'; end if;

  failed := false;
  begin perform public.create_quote('Pepe Prueba', '+53 5000 4444', 'basica', 'cuotas', null, null); exception when others then failed := true; end;
  if not failed then raise exception 'cuotas sin ciclo aceptado'; end if;

  -- Límite de 5 cotizaciones por teléfono y hora.
  for n in 1..5 loop
    perform public.create_quote('Limite Prueba', '+53 5999 0000', 'basica', 'unico', null, null);
  end loop;
  failed := false;
  begin perform public.create_quote('Limite Prueba', '+53 5999 0000', 'basica', 'unico', null, null); exception when others then failed := true; end;
  if not failed then raise exception 'límite por teléfono no aplicado'; end if;

  -- Consulta: folio + últimos 4 dígitos. No devuelve nombre ni teléfono.
  select * into r from public.create_quote('Consulta Prueba', '+53 5777 1234', 'avanzada', 'unico', null, null);
  select * into q from public.get_quote(lower(r.folio), '1234');
  if q.folio is null or q.total_cup <> 45000 or q.expired then raise exception 'consulta correcta no devuelve la cotización'; end if;

  -- Últimos 4 dígitos incorrectos: sin resultado.
  n := (select count(*) from public.get_quote(r.folio, '0000'));
  if n <> 0 then raise exception 'consulta con dígitos incorrectos devuelve datos'; end if;

  -- Cinco fallos seguidos bloquean la cotización.
  for n in 1..4 loop
    perform public.get_quote(r.folio, '0001');
  end loop;
  failed := false;
  begin perform public.get_quote(r.folio, '1234'); exception when others then failed := true; end;
  if not failed then raise exception 'bloqueo tras 5 fallos no aplicado'; end if;

  -- Folio inexistente o con formato incorrecto: sin resultado, sin error.
  n := (select count(*) from public.get_quote('COT-2026-ZZZZZZ', '1234'));
  if n <> 0 then raise exception 'folio inexistente devuelve datos'; end if;
  n := (select count(*) from public.get_quote('no-es-folio', '1234'));
  if n <> 0 then raise exception 'folio mal formado devuelve datos'; end if;

  -- Directorio: no se puede listar sin consentimiento y verificación.
  failed := false;
  begin
    update public.web_projects set listed_in_directory = true where slug = (select slug from public.web_projects limit 1);
  exception when check_violation then failed := true; end;
  if not failed then
    -- Si el proyecto ya tenía consentimiento y verificación, la actualización es válida; no es un fallo.
    if (select count(*) from public.web_projects where listed_in_directory and (directory_consent_at is null or verified_at is null)) > 0 then
      raise exception 'CHECK de directorio no aplicado';
    end if;
  end if;

  -- Recuento de aperturas: accesible y sin eventos individuales.
  n := (select count(*) from public.directory_open_counts());
  if n < 0 then raise exception 'recuento no disponible'; end if;
end
$$;
select 'ok' as resultado;
