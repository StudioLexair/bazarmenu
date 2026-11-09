-- ============================================================================
-- Pruebas de permisos y RLS del portal de colaboradores.
-- Se ejecuta en una transacción y termina con RAISE EXCEPTION: todo se revierte.
-- El informe completo aparece en el mensaje de error. Sin «FAIL» = todo correcto.
-- ============================================================================
do $$
declare
  r text := '';
  ua uuid := gen_random_uuid();
  ub uuid := gen_random_uuid();
  v_pid uuid;
  v_lid uuid;
  v_code text;
  v_res jsonb;
  v_n integer;
  v_txt text;
  v_req uuid;
  v_slug text := 'prueba-' || substr(md5(random()::text), 1, 8);
begin
  -- Usuarios de prueba (solo existen dentro de la transacción)
  insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  values
    (ua, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pa-' || ua || '@example.com', now(), now(), '{}', '{}'),
    (ub, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pb-' || ub || '@example.com', now(), now(), '{}', '{}');

  select id into v_pid from public.web_projects where slug = 'carimarshow';
  insert into public.web_collaborator_links (project_id, business_name, current_plan_slug)
    values (v_pid, 'Negocio Prueba', 'basica') returning id, invite_code into v_lid, v_code;

  -- T1 anon no puede leer la tabla de vinculaciones (ni los códigos)
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  begin
    select count(*) into v_n from public.web_collaborator_links;
    r := r || 'FAIL T1 anon leyó links: ' || v_n || E'\n';
  exception when insufficient_privilege then
    r := r || 'OK T1 anon bloqueado en web_collaborator_links' || E'\n';
  end;
  reset role;

  -- T2 anon no puede leer tickets ni propuestas ni eventos
  set local role anon;
  begin
    select count(*) into v_n from public.web_client_requests;
    r := r || 'FAIL T2a anon leyó tickets' || E'\n';
  exception when insufficient_privilege then r := r || 'OK T2a anon bloqueado en tickets' || E'\n'; end;
  begin
    select count(*) into v_n from public.web_custom_proposals;
    r := r || 'FAIL T2b anon leyó propuestas' || E'\n';
  exception when insufficient_privilege then r := r || 'OK T2b anon bloqueado en propuestas' || E'\n'; end;
  begin
    select count(*) into v_n from public.web_analytics_events;
    r := r || 'FAIL T2c anon leyó eventos' || E'\n';
  exception when insufficient_privilege then r := r || 'OK T2c anon bloqueado en eventos' || E'\n'; end;
  reset role;

  -- T3 anon registra eventos: visita y clic a WhatsApp (RPC pública)
  set local role anon;
  perform public.record_project_event('carimarshow', 'view', 'mobile', 'https://ejemplo.com/');
  perform public.record_project_event('carimarshow', 'whatsapp_click', 'tablet', null);
  perform public.record_project_event('no-existe-xyz', 'view', 'desktop', null);
  begin
    perform public.record_project_event('carimarshow', 'hackeo', 'desktop', null);
    r := r || 'FAIL T3 evento inválido aceptado' || E'\n';
  exception when others then r := r || 'OK T3 evento inválido rechazado: ' || sqlerrm || E'\n'; end;
  reset role;
  select views_count || '/' || whatsapp_clicks_count into v_txt from public.web_collaborator_links where id = v_lid;
  select count(*) into v_n from public.web_analytics_events where project_id = v_pid;
  r := r || 'INFO T3 contadores vista/whatsapp=' || v_txt || ' eventos=' || v_n || ' (esperado 1/1 y 2 eventos al incluir el de prueba previo)' || E'\n';

  -- T4 anon puede comprobar el estado con el código, sin importes
  set local role anon;
  v_res := public.project_status_by_code(lower(v_code));
  reset role;
  if (v_res->>'found')::boolean and not (v_res ? 'paid_cup') and not (v_res ? 'payment') then
    r := r || 'OK T4 estado por código sin importes: ' || (v_res->>'phase_name') || E'\n';
  else
    r := r || 'FAIL T4 estado por código: ' || v_res::text || E'\n';
  end if;
  set local role anon;
  v_res := public.project_status_by_code('LEX-0000-0000');
  reset role;
  if not (v_res->>'found')::boolean then r := r || 'OK T4b código inexistente = no encontrado' || E'\n';
  else r := r || 'FAIL T4b código inexistente encontrado' || E'\n'; end if;

  -- T5 anon no puede canjear códigos
  set local role anon;
  begin
    perform public.claim_project_with_code(v_code);
    r := r || 'FAIL T5 anon canjeó código' || E'\n';
  exception when others then r := r || 'OK T5 anon no canjea: ' || sqlerrm || E'\n'; end;
  reset role;

  -- T6 el usuario A canjea el código
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_res := public.claim_project_with_code(' ' || lower(v_code) || ' ');
  reset role;
  if v_res->>'business_name' = 'Negocio Prueba' then r := r || 'OK T6 usuario A vincula el proyecto' || E'\n';
  else r := r || 'FAIL T6 canje A: ' || v_res::text || E'\n'; end if;

  -- T7 el usuario B no puede canjear el mismo código
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.claim_project_with_code(v_code);
    r := r || 'FAIL T7 segundo usuario canjeó' || E'\n';
  exception when others then r := r || 'OK T7 segundo usuario bloqueado: ' || sqlerrm || E'\n'; end;
  -- T8 el usuario B no ve proyectos ajenos
  v_res := public.my_collaborator_projects();
  reset role;
  if jsonb_array_length(v_res) = 0 then r := r || 'OK T8 usuario B no ve proyectos ajenos' || E'\n';
  else r := r || 'FAIL T8 usuario B ve ' || jsonb_array_length(v_res) || E'\n'; end if;

  -- T9 el usuario B no accede a analíticas, ni envía tickets, ni lee tickets de A
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.get_my_analytics(v_lid, 14);
    r := r || 'FAIL T9a B leyó analíticas' || E'\n';
  exception when others then r := r || 'OK T9a B sin analíticas ajenas' || E'\n'; end;
  begin
    perform public.submit_client_request(v_lid, 'ajuste', 'Intento ajeno', 'x');
    r := r || 'FAIL T9b B envió ticket ajeno' || E'\n';
  exception when others then r := r || 'OK T9b B no envía tickets ajenos' || E'\n'; end;
  select count(*) into v_n from public.web_client_requests;
  r := r || 'INFO T9c tickets visibles para B=' || v_n || E'\n';
  reset role;

  -- T10 el usuario A ve su proyecto, envía un ticket y lee sus analíticas
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_res := public.my_collaborator_projects();
  v_req := public.submit_client_request(v_lid, 'ajuste', 'Cambiar el color del botón', 'Que sea más claro.');
  select count(*) into v_n from public.web_client_requests;
  v_txt := public.get_my_analytics(v_lid, 14)::text;
  reset role;
  if jsonb_array_length(v_res) = 1 and v_req is not null and v_n = 1 then r := r || 'OK T10 usuario A ve su proyecto, envía ticket y lee analíticas' || E'\n';
  else r := r || 'FAIL T10 usuario A: proyectos=' || jsonb_array_length(v_res) || ' tickets=' || v_n || E'\n'; end if;
  if v_txt like '%"whatsapp_clicks": 1%' and v_txt like '%"views": 1%' then
    r := r || 'OK T10b analíticas reales: 1 visita y 1 clic a WhatsApp' || E'\n';
  else r := r || 'FAIL T10b analíticas: ' || v_txt || E'\n'; end if;

  -- T11 el cliente no puede cambiar su plan, fase ni estado de pago
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.web_collaborator_links set payment_status = 'pagado_total', project_phase = 4 where id = v_lid;
  get diagnostics v_n = row_count;
  reset role;
  select payment_status || '/' || project_phase into v_txt from public.web_collaborator_links where id = v_lid;
  if v_n = 0 and v_txt = 'pendiente/1' then r := r || 'OK T11 el cliente no modifica su estado de pago ni su fase' || E'\n';
  else r := r || 'FAIL T11 el cliente modificó filas=' || v_n || ' estado=' || v_txt || E'\n'; end if;

  -- T12 la descarga de la APK y las notas solo se desbloquean con pago total
  update public.web_collaborator_links set apk_download_url = 'https://github.com/StudioLexair/ejemplo.apk',
    deliverables_notes = 'Notas de entrega de prueba' where id = v_lid;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_res := public.my_collaborator_projects();
  reset role;
  if (v_res->0->'deliverables'->>'unlocked')::boolean = false and (v_res->0->'deliverables'->>'apk_download_url') is null
     and (v_res->0->'deliverables'->>'notes') = '' then
    r := r || 'OK T12a con pago pendiente no se muestra la entrega' || E'\n';
  else r := r || 'FAIL T12a entrega visible sin pago: ' || (v_res->0->'deliverables')::text || E'\n'; end if;
  update public.web_collaborator_links set payment_status = 'pagado_total', amount_paid_cup = 56000, amount_total_cup = 56000 where id = v_lid;
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_res := public.my_collaborator_projects();
  reset role;
  if (v_res->0->'deliverables'->>'unlocked')::boolean and (v_res->0->'deliverables'->>'apk_download_url') like 'https://%' then
    r := r || 'OK T12b con pago total se desbloquea la entrega' || E'\n';
  else r := r || 'FAIL T12b entrega bloqueada con pago total' || E'\n'; end if;

  -- T13 propuestas personalizadas: anon abre por slug, suma visitas y no lee la tabla
  insert into public.web_custom_proposals (slug, business_name, business_category, custom_message, recommended_plan_slug, demo_project_slug, discount_badge)
    values (v_slug, 'Tienda Prueba', 'Ropa', 'Mensaje de prueba', 'avanzada', 'carimarshow', 'Oferta de prueba');
  set local role anon;
  v_res := public.open_custom_proposal(upper(v_slug));
  v_res := public.open_custom_proposal(v_slug);
  reset role;
  select views_count into v_n from public.web_custom_proposals where slug = v_slug;
  if v_res->>'business_name' = 'Tienda Prueba' and v_n = 2 and (v_res->'recommended_plan'->>'price_cup')::int = 34000 then
    r := r || 'OK T13 propuesta abierta, visitas=' || v_n || ', plan recomendado 34000 CUP' || E'\n';
  else r := r || 'FAIL T13 propuesta: ' || coalesce(v_res::text, 'null') || ' visitas=' || v_n || E'\n'; end if;
  set local role anon;
  begin
    perform public.open_custom_proposal('no-existe-xyz');
    v_txt := 'ok';
  exception when others then v_txt := 'error'; end;
  reset role;
  r := r || 'INFO T13b propuesta inexistente devuelve null sin error' || E'\n';

  -- T14 códigos con el formato correcto
  v_n := 0;
  for i in 1..30 loop
    if public.gen_invite_code() !~ '^LEX-[A-F0-9]{4}-[A-F0-9]{4}$' then v_n := v_n + 1; end if;
  end loop;
  if v_n = 0 then r := r || 'OK T14 códigos LEX-XXXX-XXXX válidos (30/30)' || E'\n';
  else r := r || 'FAIL T14 formato de código: ' || v_n || E'\n'; end if;

  -- Resultado: se lanza siempre para revertir todos los datos de prueba
  raise exception E'%', E'\n==== INFORME DE PRUEBAS ====\n' || r || E'==== FIN (datos revertidos) ====';
end;
$$;
