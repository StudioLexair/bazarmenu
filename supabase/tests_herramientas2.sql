-- Pruebas de migration_herramientas2.sql. Se ejecutan dentro de begin ... rollback.
do $$
declare
  r record;
  v_sum integer;
  v_contract_id uuid := gen_random_uuid();
  v_hash text := repeat('a', 64);
  v_sig text := 'data:image/png;base64,' || repeat('A', 300);
  v_ok boolean;
begin
  -- 1) Pedido válido: total = suma de líneas + envío; teléfono normalizado; número con formato
  select * into r from public.create_web_order(
    'Ana Pérez', '+53 5267 8747', 'Playa', 'Todo el municipio',
    '[{"name":"Pizza","qty":2,"price_cup":350},{"name":"Refresco","qty":1,"price_cup":120}]'::jsonb,
    'Frente al parque', 'CUP');
  if r.out_order_number !~ '^PED-[0-9]{6}-[A-Z0-9]{4}$' then raise exception 'FALLO numero de pedido %', r.out_order_number; end if;
  if r.out_fee_cup <> 500 then raise exception 'FALLO envio %', r.out_fee_cup; end if;
  if r.out_total_cup <> 1320 then raise exception 'FALLO total % (esperado 1320)', r.out_total_cup; end if;
  if r.out_total_usd is null then raise exception 'FALLO total USD sin tasa'; end if;
  if (select telegram_status from public.web_orders where order_number = r.out_order_number) not in ('omitido','en_cola') then
    raise exception 'FALLO estado telegram';
  end if;
  if (select client_phone from public.web_orders where order_number = r.out_order_number) <> '+5352678747' then
    raise exception 'FALLO normalizacion de telefono';
  end if;

  -- 2) Zona inexistente
  begin
    perform public.create_web_order('Ana Pérez', '52678747', 'Narnia', 'X', '[{"name":"A","qty":1,"price_cup":10}]'::jsonb);
    raise exception 'FALLO: zona inexistente aceptada';
  exception when others then
    if sqlerrm <> 'zona_no_valida' then raise; end if;
  end;

  -- 3) Precio no numérico o cantidad fuera de rango
  begin
    perform public.create_web_order('Ana Pérez', '52678748', 'Playa', 'Todo el municipio', '[{"name":"A","qty":1,"price_cup":"1e5"}]'::jsonb);
    raise exception 'FALLO: precio invalido aceptado';
  exception when others then
    if sqlerrm <> 'precio_invalido' then raise; end if;
  end;
  begin
    perform public.create_web_order('Ana Pérez', '52678749', 'Playa', 'Todo el municipio', '[{"name":"A","qty":100,"price_cup":10}]'::jsonb);
    raise exception 'FALLO: cantidad invalida aceptada';
  exception when others then
    if sqlerrm <> 'cantidad_invalida' then raise; end if;
  end;

  -- 4) Límite de 5 pedidos por teléfono cada 10 minutos
  for i in 1..5 loop
    perform public.create_web_order('Luis Ruiz', '52110001', 'Centro Habana', 'Todo el municipio', '[{"name":"A","qty":1,"price_cup":10}]'::jsonb);
  end loop;
  begin
    perform public.create_web_order('Luis Ruiz', '52110001', 'Centro Habana', 'Todo el municipio', '[{"name":"A","qty":1,"price_cup":10}]'::jsonb);
    raise exception 'FALLO: limite de pedidos no aplicado';
  exception when others then
    if sqlerrm <> 'demasiados_pedidos' then raise; end if;
  end;

  -- 5) Administración sin sesión de administrador: rechazada
  begin
    perform public.admin_set_telegram_chat('123456789');
    raise exception 'FALLO: admin_set_telegram_chat sin admin';
  exception when others then
    if sqlerrm <> 'no_autorizado' then raise; end if;
  end;
  begin
    perform public.admin_create_contract('Ana Pérez', '+5352678747', 'Plan 1', 36000, 18000,
      '["Diseño"]'::jsonb, '[]'::jsonb, '15 días', 'Garantía de 30 días');
    raise exception 'FALLO: admin_create_contract sin admin';
  exception when others then
    if sqlerrm <> 'no_autorizado' then raise; end if;
  end;

  -- 6) Contrato: lectura pública sin teléfono, firma con validaciones
  insert into public.web_contracts (id, contract_number, client_name, client_phone, plan_name, total_cup, advance_cup,
    scope_items, phases, timeline_text, warranty_text, content_hash)
  values (v_contract_id, 'ACU-2026-TEST', 'Ana Pérez', '+5352678747', 'Plan 1', 36000, 18000,
    '["Diseño de la web"]'::jsonb, '[]'::jsonb, '15 días hábiles', 'Garantía de 30 días', v_hash);

  select * into r from public.get_contract(v_contract_id);
  if r.out_contract_number <> 'ACU-2026-TEST' or r.out_status <> 'borrador' then raise exception 'FALLO get_contract'; end if;
  if r.out_content_hash <> v_hash then raise exception 'FALLO hash en get_contract'; end if;

  begin
    perform public.sign_contract(v_contract_id, 'Ana Pérez', v_sig, repeat('b', 64));
    raise exception 'FALLO: firma con contenido cambiado aceptada';
  exception when others then
    if sqlerrm <> 'contenido_cambiado' then raise; end if;
  end;
  begin
    perform public.sign_contract(v_contract_id, 'Ana Pérez', '<script>alert(1)</script>', v_hash);
    raise exception 'FALLO: firma no PNG aceptada';
  exception when others then
    if sqlerrm <> 'firma_invalida' then raise; end if;
  end;

  select * into r from public.sign_contract(v_contract_id, 'Ana Pérez', v_sig, v_hash);
  if r.out_contract_number <> 'ACU-2026-TEST' or r.out_signature_hash !~ '^[0-9a-f]{64}$' then raise exception 'FALLO firma'; end if;
  if (select status from public.web_contracts where id = v_contract_id) <> 'firmado' then raise exception 'FALLO estado firmado'; end if;

  begin
    perform public.sign_contract(v_contract_id, 'Ana Pérez', v_sig, v_hash);
    raise exception 'FALLO: segunda firma aceptada';
  exception when others then
    if sqlerrm <> 'ya_firmado' then raise; end if;
  end;
end $$;

select 'ok' as resultado;
