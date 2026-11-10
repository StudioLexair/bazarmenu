-- Pruebas de supabase/migration_embajadores.sql. Ejecutar dentro de BEGIN ... ROLLBACK.
-- Cada aserción lanza excepción si falla. Si todo pasa, la última línea devuelve 'ok'.
do $$
declare
  v_uid uuid := gen_random_uuid();
  r record;
  v_ref_1 uuid;
  v_ref_2 uuid;
  v_ref_3 uuid;
  v_rows integer;
  failed boolean;
  v_n integer;
  v_me text := current_user;
begin
  -- Embajador de prueba: usuario temporal sin rol de administrador.
  insert into auth.users (id, aud, role, email, created_at, updated_at)
  values (v_uid, 'authenticated', 'authenticated', 'embajador-prueba@example.invalid', now(), now());
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_uid::text, true);
  if public.is_admin() is distinct from false then raise exception 'el usuario de prueba no debe ser admin'; end if;

  -- Rangos: límites exactos.
  if public.ambassador_tier(0) <> 3000 or public.ambassador_tier(2) <> 3000 then raise exception 'rango 1 incorrecto'; end if;
  if public.ambassador_tier(3) <> 3500 or public.ambassador_tier(5) <> 3500 then raise exception 'rango 2 incorrecto'; end if;
  if public.ambassador_tier(6) <> 4000 or public.ambassador_tier(9) <> 4000 then raise exception 'rango 3 incorrecto'; end if;
  if public.ambassador_tier(10) <> 4500 or public.ambassador_tier(14) <> 4500 then raise exception 'rango 4 incorrecto'; end if;
  if public.ambassador_tier(15) <> 5000 or public.ambassador_tier(40) <> 5000 then raise exception 'rango 5 incorrecto'; end if;
  if public.ambassador_rank(2) <> 1 or public.ambassador_rank(3) <> 2 or public.ambassador_rank(15) <> 5 then
    raise exception 'número de rango incorrecto';
  end if;

  -- Alta y datos de pago cifrados.
  select * into r from public.register_ambassador('Ana Embajadora', '+53 5267 8747', 'Ana Pérez', '9012');
  if r.code !~ '^EMB-[A-HJ-NP-Z2-9]{6}$' or r.status <> 'activo' then raise exception 'alta incorrecta'; end if;

  failed := false;
  begin perform public.register_ambassador('Otra', '+53 5000 0000', 'Otra Persona', '1111'); exception when others then failed := true; end;
  if not failed then raise exception 'alta duplicada aceptada'; end if;

  select * into r from public.my_ambassador();
  if r.phone <> '+53 5267 8747' or r.last4 <> '9012' or r.holder <> 'Ana Pérez' then
    raise exception 'datos de pago no se descifran para el dueño';
  end if;

  -- Validaciones.
  failed := false;
  begin perform public.update_ambassador_payout('12', 'Ana Pérez', '9012'); exception when others then failed := true; end;
  if not failed then raise exception 'teléfono corto aceptado'; end if;
  failed := false;
  begin perform public.update_ambassador_payout('+53 5267 8747', 'Ana 123', '9012'); exception when others then failed := true; end;
  if not failed then raise exception 'titular con dígitos aceptado'; end if;
  failed := false;
  begin perform public.update_ambassador_payout('+53 5267 8747', 'Ana Pérez', '12a4'); exception when others then failed := true; end;
  if not failed then raise exception 'últimos 4 no numéricos aceptados'; end if;

  -- Clientes referidos (siempre entran en etapa 1).
  v_ref_1 := public.add_referral('Cliente Uno', 'Cafetería Uno', 'Pidió web con bot');
  v_ref_2 := public.add_referral('Cliente Dos', null, null);
  v_ref_3 := public.add_referral('Cliente Tres', 'Tienda Tres', null);
  if (select stage from public.web_referrals where id = v_ref_1) <> 1 then raise exception 'etapa inicial incorrecta'; end if;

  -- Comisión solo al aprobar el pago: 1.º y 2.º cliente 3.000; 3.º cliente 3.500.
  update public.web_referrals set stage = 4 where id = v_ref_1;
  if (select commission_cup from public.web_referrals where id = v_ref_1) <> 3000 then raise exception 'comisión 1 incorrecta'; end if;
  update public.web_referrals set stage = 4 where id = v_ref_2;
  if (select commission_cup from public.web_referrals where id = v_ref_2) <> 3000 then raise exception 'comisión 2 incorrecta'; end if;
  update public.web_referrals set stage = 4 where id = v_ref_3;
  if (select commission_cup from public.web_referrals where id = v_ref_3) <> 3500 then raise exception 'comisión 3 incorrecta'; end if;
  if (select paid_at from public.web_referrals where id = v_ref_3) is null then raise exception 'paid_at no registrado'; end if;

  -- Retroceder la etapa limpia la comisión; volver a pagar la recalcula con los pagados actuales.
  update public.web_referrals set stage = 2 where id = v_ref_3;
  if (select commission_cup from public.web_referrals where id = v_ref_3) is not null then raise exception 'comisión no se limpió'; end if;
  update public.web_referrals set stage = 4 where id = v_ref_3;
  if (select commission_cup from public.web_referrals where id = v_ref_3) <> 3500 then raise exception 'comisión recalculada incorrecta'; end if;

  -- Transferencia enviada (etapa 5) registra la fecha.
  update public.web_referrals set stage = 5 where id = v_ref_1;
  if (select transfer_sent_at from public.web_referrals where id = v_ref_1) is null then raise exception 'transferencia sin fecha'; end if;

  -- El embajador no puede cambiar etapas (RLS sin política de escritura para él).
  perform set_config('role', 'authenticated', true);
  update public.web_referrals set stage = 1 where id = v_ref_2;
  get diagnostics v_rows = row_count;
  perform set_config('role', v_me, true);
  if v_rows <> 0 then raise exception 'el embajador pudo cambiar una etapa'; end if;
  if (select stage from public.web_referrals where id = v_ref_2) <> 4 then raise exception 'etapa modificada por el embajador'; end if;

  -- Un código anónimo no puede registrar embajadores ni leer datos de pago.
  if has_function_privilege('anon', 'public.register_ambassador(text,text,text,text)', 'execute') then
    raise exception 'anon puede registrar embajadores';
  end if;
  if has_function_privilege('anon', 'public.ambassador_payout_for_admin(uuid)', 'execute') then
    raise exception 'anon puede ver datos de pago';
  end if;
  if not has_function_privilege('anon', 'public.ambassador_exists(text)', 'execute') then
    raise exception 'anon debe poder comprobar un código';
  end if;

  -- Un prospecto con código de embajador se guarda (como anon, con la clave pública).
  perform set_config('role', 'anon', true);
  insert into public.web_leads (name, source, message, ambassador_code)
  values ('Prueba Vínculo', 'contacto', 'Prueba de vínculo con embajador', r.code);
  perform set_config('role', v_me, true);
  if (select count(*) from public.web_leads where ambassador_code = r.code) <> 1 then raise exception 'prospecto con código no guardado'; end if;

  -- Código inexistente en un prospecto: la base lo rechaza.
  failed := false;
  begin
    insert into public.web_leads (name, source, message, ambassador_code)
    values ('Prueba Código', 'contacto', 'Código inexistente', 'EMB-ZZZZZZ');
  exception when foreign_key_violation then failed := true; when check_violation then failed := true; end;
  if not failed then raise exception 'código inexistente aceptado en prospectos'; end if;

  -- Consulta de código: verdadero para el alta real, falso para uno inventado.
  if not public.ambassador_exists(r.code) or public.ambassador_exists('EMB-ZZZZZZ') then raise exception 'comprobación de código incorrecta'; end if;

  -- Recuento de prospectos del embajador.
  select * into r from public.my_ambassador();
  if r.referrals <> 3 or r.leads <> 1 then raise exception 'recuentos incorrectos (%, %)', r.referrals, r.leads; end if;
end
$$;
select 'ok' as resultado;
