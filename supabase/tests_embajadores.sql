-- Pruebas de embajadores (migration_embajadores.sql + migration_embajadores_v2.sql).
-- Ejecutar dentro de BEGIN ... ROLLBACK. Cada aserción lanza excepción si falla.
-- Si todo pasa, la última línea devuelve 'ok'.
do $$
declare
  v_me text := current_user;
  v_emb uuid := gen_random_uuid();
  v_admin uuid := gen_random_uuid();
  v_visitor1 uuid := gen_random_uuid();
  v_visitor2 uuid := gen_random_uuid();
  v_visitor3 uuid := gen_random_uuid();
  r record;
  v_code text;
  v_n integer;
  v_lead_id uuid;
  v_plain text;
  v_failed boolean;
  v_err text;
  v_ref_id uuid;
begin
  -- Usuarios temporales: embajador (no admin) y administrador.
  insert into auth.users (id, aud, role, email, created_at, updated_at)
  values (v_emb, 'authenticated', 'authenticated', 'emb-prueba@example.invalid', now(), now()),
         (v_admin, 'authenticated', 'authenticated', 'admin-prueba@example.invalid', now(), now());
  insert into public.profiles (id, role) values (v_admin, 'ADMIN')
  on conflict (id) do update set role = 'ADMIN';
  insert into public.profiles (id, role) values (v_emb, 'CLIENT')
  on conflict (id) do update set role = 'CLIENT';

  -- Sesión del embajador.
  perform set_config('request.jwt.claims', json_build_object('sub', v_emb, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_emb::text, true);
  if public.is_admin() then raise exception 'el embajador de prueba no debe ser admin'; end if;

  -- Alta con tarjeta de 16 dígitos (con espacios): se guarda normalizada.
  select * into r from public.register_ambassador('Ana Embajadora', '+53 5267 8747', 'Ana Pérez', '9225 1234 5678 9012');
  v_code := r.code;
  if v_code !~ '^EMB-[A-HJ-NP-Z2-9]{6}$' then raise exception 'código de alta incorrecto'; end if;

  -- La tarjeta completa está cifrada en Vault: en la tabla no aparece en claro.
  if exists (select 1 from vault.secrets s where s.secret like '%9225123456789012%') then
    raise exception 'la tarjeta aparece en claro en vault.secrets';
  end if;
  select d.decrypted_secret into v_plain
    from vault.decrypted_secrets d
    join public.web_ambassadors a on a.card_secret = d.id
   where a.code = v_code;
  if v_plain <> '9225123456789012' then raise exception 'la tarjeta cifrada no se descifra correctamente'; end if;

  -- La tabla solo guarda los últimos 4 en claro.
  if (select card_last4 from public.web_ambassadors where code = v_code) <> '9012' then
    raise exception 'card_last4 incorrecto';
  end if;

  -- Lo que ve el embajador: últimos 4, nunca la tarjeta completa.
  select * into r from public.my_ambassador();
  if r.last4 <> '9012' or r.holder <> 'Ana Pérez' or r.phone <> '+53 5267 8747' then
    raise exception 'datos del embajador incorrectos';
  end if;
  if position('9225123456789012' in row_to_json(r)::text) > 0 or position('9225 1234 5678 9012' in row_to_json(r)::text) > 0 then
    raise exception 'my_ambassador expone la tarjeta completa';
  end if;

  -- Tarjeta no válida al actualizar.
  v_failed := false;
  begin perform public.update_ambassador_payout('+53 5267 8747', 'Ana Pérez', '1234'); exception when others then v_failed := true; end;
  if not v_failed then raise exception 'tarjeta de 4 dígitos aceptada'; end if;
  v_failed := false;
  begin perform public.update_ambassador_payout('+53 5267 8747', 'Ana Pérez', '9225 1234 5678 901a'); exception when others then v_failed := true; end;
  if not v_failed then raise exception 'tarjeta con letras aceptada'; end if;

  -- El embajador no puede copiar la tarjeta completa (solo el administrador).
  v_failed := false;
  begin perform public.admin_card_number_for_transfer((select id from public.web_ambassadors where code = v_code)); exception when insufficient_privilege then v_failed := true; end;
  if not v_failed then raise exception 'el embajador pudo copiar la tarjeta'; end if;

  -- Visitas: enlace de anónimos, huella del IP (sin IP en claro).
  perform set_config('role', 'anon', true);
  if not public.record_ambassador_visit(v_code, v_visitor1, 'Mozilla/5.0 prueba') then raise exception 'visita 1 no registrada'; end if;
  if not public.record_ambassador_visit(lower(v_code), v_visitor1, 'Mozilla/5.0 prueba') then raise exception 'visita 2 no registrada'; end if;
  if not public.record_ambassador_visit(v_code, v_visitor2, null) then raise exception 'visita 3 no registrada'; end if;
  if public.record_ambassador_visit('EMB-ZZZZZZ', v_visitor3, null) then raise exception 'visita de código inexistente aceptada'; end if;
  perform set_config('request.headers', '{"x-forwarded-for":"190.6.1.2, 10.0.0.1"}', true);
  if not public.record_ambassador_visit(v_code, v_visitor3, 'UA con IP') then raise exception 'visita con IP no registrada'; end if;
  perform set_config('role', v_me, true);
  perform set_config('request.headers', '', true);

  select * into r from public.web_ambassador_visits where visitor_id = v_visitor3 limit 1;
  if r.ip_hash !~ '^[0-9a-f]{64}$' then raise exception 'huella de IP no generada'; end if;
  if position('190.6.1.2' in coalesce(r.ip_hash, '')) > 0 then raise exception 'IP en claro'; end if;
  if (select count(*) from public.web_ambassador_visits where ip_hash is not null and ip_hash like '%190.6.1.2%') > 0 then
    raise exception 'IP en claro en visitas';
  end if;

  -- Visitas que ve el embajador: contadores, sin datos personales.
  select * into r from public.my_ambassador();
  if r.visits <> 4 or r.visitors <> 3 then raise exception 'contadores de visitas incorrectos (%, %)', r.visits, r.visitors; end if;

  -- Un prospecto con código crea un referido en la etapa 1.
  perform set_config('role', 'anon', true);
  v_lead_id := gen_random_uuid();
  insert into public.web_leads (id, name, source, message, ambassador_code, visitor_id)
  values (v_lead_id, 'Prospecto Uno', 'contacto', 'Quiero una web para mi negocio', v_code, v_visitor1);
  perform set_config('role', v_me, true);
  select * into r from public.web_referrals where lead_id = v_lead_id;
  if r.stage <> 1 or r.client_name <> 'Prospecto Uno' or r.note <> 'Llegó por tu enlace' then
    raise exception 'referido automático incorrecto';
  end if;

  -- Un prospecto sin código, pero de un navegador que visitó el enlace, queda atribuido.
  perform set_config('role', 'anon', true);
  v_lead_id := gen_random_uuid();
  insert into public.web_leads (id, name, source, message, visitor_id)
  values (v_lead_id, 'Prospecto Dos', 'plan', 'Me interesa el plan avanzado', v_visitor2);
  perform set_config('role', v_me, true);
  if (select ambassador_code from public.web_leads where id = v_lead_id) <> v_code then
    raise exception 'atribución por navegador no aplicada';
  end if;
  if not exists (select 1 from public.web_referrals where lead_id = v_lead_id and ambassador_id = (select id from public.web_ambassadors where code = v_code)) then
    raise exception 'no se creó el referido del prospecto atribuido';
  end if;

  -- Un prospecto de un navegador sin visitas no queda atribuido.
  perform set_config('role', 'anon', true);
  v_lead_id := gen_random_uuid();
  insert into public.web_leads (id, name, source, message, visitor_id)
  values (v_lead_id, 'Prospecto Tres', 'contacto', 'Hola, quisiera información', gen_random_uuid());
  perform set_config('role', v_me, true);
  if (select ambassador_code from public.web_leads where id = v_lead_id) is not null then
    raise exception 'prospecto sin visitas atribuido por error';
  end if;
  if exists (select 1 from public.web_referrals where lead_id = v_lead_id) then
    raise exception 'referido creado sin embajador';
  end if;

  -- Un nombre de una letra no impide guardar el prospecto: el referido usa «Prospecto web».
  perform set_config('role', 'anon', true);
  v_lead_id := gen_random_uuid();
  insert into public.web_leads (id, name, source, message, ambassador_code)
  values (v_lead_id, 'A', 'contacto', 'Prueba de nombre corto', v_code);
  perform set_config('role', v_me, true);
  if (select client_name from public.web_referrals where lead_id = v_lead_id) <> 'Prospecto web' then
    raise exception 'nombre corto no tratado';
  end if;

  -- Pago: el administrador marca la etapa 4 de un referido. Antes no hay tarjeta que copiar.
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  v_failed := false; v_err := null;
  begin perform public.admin_card_number_for_transfer((select id from public.web_ambassadors where code = v_code));
  exception when others then v_failed := true; v_err := sqlerrm; end;
  if not v_failed or v_err not like '%sin_pago_pendiente%' then raise exception 'se copió la tarjeta sin pago pendiente (%)', v_err; end if;

  update public.web_referrals set stage = 4 where lead_id = v_lead_id;
  if (select commission_cup from public.web_referrals where lead_id = v_lead_id) <> public.ambassador_tier(1) then
    raise exception 'comisión del pago no aprobada';
  end if;

  -- Con comisión aprobada pendiente, el administrador copia el número completo y queda registrado.
  v_plain := public.admin_card_number_for_transfer((select id from public.web_ambassadors where code = v_code));
  if v_plain <> '9225123456789012' then raise exception 'número de tarjeta copiado incorrecto'; end if;
  select count(*) into v_n from public.web_payout_access_log where ambassador_id = (select id from public.web_ambassadors where code = v_code) and admin_id = v_admin;
  if v_n <> 1 then raise exception 'copia de tarjeta no registrada'; end if;

  -- Datos de cobro para el administrador: últimos 4, sin número completo.
  select * into r from public.ambassador_payout_for_admin((select id from public.web_ambassadors where code = v_code));
  if r.last4 <> '9012' then raise exception 'últimos 4 para el administrador incorrectos'; end if;
  if position('9225123456789012' in row_to_json(r)::text) > 0 then raise exception 'datos de cobro exponen la tarjeta completa'; end if;

  -- Tras transferir (etapa 5) ya no hay nada pendiente: no se copia de nuevo.
  update public.web_referrals set stage = 5 where lead_id = v_lead_id;
  v_failed := false; v_err := null;
  begin perform public.admin_card_number_for_transfer((select id from public.web_ambassadors where code = v_code));
  exception when others then v_failed := true; v_err := sqlerrm; end;
  if not v_failed or v_err not like '%sin_pago_pendiente%' then raise exception 'se copió la tarjeta tras transferir (%)', v_err; end if;

  -- Vuelve a la sesión del embajador. Actualizar la tarjeta sí funciona y solo cambia los últimos 4.
  perform set_config('request.jwt.claim.sub', v_emb::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_emb, 'role', 'authenticated')::text, true);
  if not public.update_ambassador_payout('+53 5267 8747', 'Ana Pérez', '5555 6666 7777 1111') then raise exception 'actualización no aplicada'; end if;
  select decrypted_secret into v_plain from vault.decrypted_secrets d join public.web_ambassadors a on a.card_secret = d.id where a.code = v_code;
  if v_plain <> '5555666677771111' then raise exception 'tarjeta no actualizada en Vault'; end if;
  if (select card_last4 from public.web_ambassadors where code = v_code) <> '1111' then raise exception 'últimos 4 no actualizados'; end if;

  -- Anónimos: sin lectura de visitas, registros ni datos de cobro.
  perform set_config('role', 'anon', true);
  v_failed := false;
  begin perform count(*) from public.web_ambassador_visits; exception when insufficient_privilege then v_failed := true; end;
  if not v_failed then raise exception 'anon puede leer visitas'; end if;
  perform set_config('role', v_me, true);

  if has_function_privilege('anon', 'public.admin_card_number_for_transfer(uuid)', 'execute') then
    raise exception 'anon puede copiar tarjetas';
  end if;
  if has_function_privilege('anon', 'public.register_ambassador(text,text,text,text)', 'execute') then
    raise exception 'anon puede registrar embajadores';
  end if;
  if not has_function_privilege('anon', 'public.record_ambassador_visit(text,uuid,text)', 'execute') then
    raise exception 'anon debe poder registrar visitas';
  end if;
end
$$;
select 'ok' as resultado;
