-- Migración EXCLUSIVA para la base de datos separada de StockDesk:
-- Proyecto Supabase destino: bfuywgwaabzigghhonyq («stockdesk-licencias», us-east-1).
-- Renueva los planes comerciales de StockDesk:
--   - Pago único (Vitalicia): Esencial $105 USD, Profesional $145 USD, Negocio $185 USD
--   - Mensual (-50% todos): Esencial 3.750 CUP, Profesional 4.500 CUP, Negocio 5.500 CUP (mitad de 7.500 / 9.000 / 11.000)
--   - Trimestral (cada 3 meses, -10% vs 3x mensual): 10.125 / 12.150 / 14.850 CUP
--   - Semestral (cada 6 meses, -15% vs 6x mensual): 19.125 / 22.950 / 28.050 CUP
--   - Anual (al año, -20% vs 12x mensual): 36.000 / 43.200 / 52.800 CUP
--   - Todos incluyen configuración propia de base de datos privada aparte.

-- 1. Ampliar modalidades permitidas en catalogo_stockdesk y planes
ALTER TABLE public.catalogo_stockdesk
  DROP CONSTRAINT IF EXISTS catalogo_stockdesk_modalidad_check;

ALTER TABLE public.catalogo_stockdesk
  ADD CONSTRAINT catalogo_stockdesk_modalidad_check
  CHECK (modalidad = ANY (ARRAY['mensual'::text, 'trimestral'::text, 'semestral'::text, 'anual'::text, 'vitalicia'::text]));

ALTER TABLE public.planes
  DROP CONSTRAINT IF EXISTS planes_modalidad_check;

ALTER TABLE public.planes
  ADD CONSTRAINT planes_modalidad_check
  CHECK (modalidad = ANY (ARRAY['mensual'::text, 'trimestral'::text, 'semestral'::text, 'anual'::text, 'vitalicia'::text]));

-- 2. Columnas de moneda base, precio oficial USD, precio anterior y BD privada aparte
ALTER TABLE public.catalogo_stockdesk
  ADD COLUMN IF NOT EXISTS moneda_base text NOT NULL DEFAULT 'CUP',
  ADD COLUMN IF NOT EXISTS precio_usd numeric,
  ADD COLUMN IF NOT EXISTS precio_anterior_cup numeric,
  ADD COLUMN IF NOT EXISTS descuento_base_pct integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS incluye_bd_privada boolean NOT NULL DEFAULT true;

ALTER TABLE public.catalogo_stockdesk
  DROP CONSTRAINT IF EXISTS catalogo_stockdesk_moneda_base_check;

ALTER TABLE public.catalogo_stockdesk
  ADD CONSTRAINT catalogo_stockdesk_moneda_base_check
  CHECK (moneda_base = ANY (ARRAY['CUP'::text, 'USD'::text]));

ALTER TABLE public.descuentos_eventos
  ALTER COLUMN aplica_modalidades
  SET DEFAULT ARRAY['mensual'::text, 'trimestral'::text, 'semestral'::text, 'anual'::text, 'vitalicia'::text];

-- 3. Actualizar los 6 planes existentes (Mensual -50% y Pago único USD 105 / 145 / 185)
UPDATE public.catalogo_stockdesk
SET
  moneda_base = 'CUP',
  precio_usd = NULL,
  precio_cup = CASE familia WHEN 'esencial' THEN 3750 WHEN 'profesional' THEN 4500 ELSE 5500 END,
  precio_anterior_cup = CASE familia WHEN 'esencial' THEN 7500 WHEN 'profesional' THEN 9000 ELSE 11000 END,
  descuento_base_pct = 50,
  incluye_bd_privada = true,
  subtitulo = CASE familia
    WHEN 'esencial' THEN 'Ideal para ordenar catálogo, ventas diarias y caja con configuración propia de BD privada aparte.'
    WHEN 'profesional' THEN 'Para equipos con varios cajeros, control en vivo y configuración propia de BD privada aparte.'
    ELSE 'Operación multi-sucursal, almacenes y configuración propia de BD privada aparte.'
  END,
  beneficios = CASE familia
    WHEN 'esencial' THEN '["Configuración propia de BD privada aparte", "1 Máquina Madre + 1 Caja conectada", "Hasta 2 usuarios por equipo", "Inventario, ventas diarias y kardex"]'::jsonb
    WHEN 'profesional' THEN '["Configuración propia de BD privada aparte", "1 Máquina Madre + 5 Cajas conectadas", "Hasta 10 usuarios por equipo", "Sincronización automática y reportes avanzados"]'::jsonb
    ELSE '["Configuración propia de BD privada aparte", "1 Máquina Madre + 10 Cajas conectadas", "Hasta 50 usuarios por equipo", "Multi-sucursal, almacenes y respaldo nube"]'::jsonb
  END,
  orden = CASE familia WHEN 'esencial' THEN 1 WHEN 'profesional' THEN 2 ELSE 3 END,
  updated_at = now()
WHERE modalidad = 'mensual';

UPDATE public.catalogo_stockdesk
SET
  moneda_base = 'USD',
  precio_usd = CASE familia WHEN 'esencial' THEN 105 WHEN 'profesional' THEN 145 ELSE 185 END,
  precio_cup = CASE familia WHEN 'esencial' THEN 99750 WHEN 'profesional' THEN 137750 ELSE 175750 END,
  precio_anterior_cup = NULL,
  descuento_base_pct = 0,
  incluye_bd_privada = true,
  subtitulo = CASE familia
    WHEN 'esencial' THEN 'Pago único con configuración propia de BD privada aparte para tu negocio.'
    WHEN 'profesional' THEN 'Pago único para varios cajeros con configuración propia de BD privada aparte.'
    ELSE 'Pago único multi-sucursal con configuración propia de BD privada aparte.'
  END,
  beneficios = CASE familia
    WHEN 'esencial' THEN '["Configuración propia de BD privada aparte", "1 Máquina Madre + 1 Caja conectada", "Hasta 2 usuarios por equipo", "Inventario, ventas diarias y kardex"]'::jsonb
    WHEN 'profesional' THEN '["Configuración propia de BD privada aparte", "1 Máquina Madre + 5 Cajas conectadas", "Hasta 10 usuarios por equipo", "Sincronización automática y reportes avanzados"]'::jsonb
    ELSE '["Configuración propia de BD privada aparte", "1 Máquina Madre + 10 Cajas conectadas", "Hasta 50 usuarios por equipo", "Multi-sucursal, almacenes y respaldo nube"]'::jsonb
  END,
  orden = CASE familia WHEN 'esencial' THEN 13 WHEN 'profesional' THEN 14 ELSE 15 END,
  updated_at = now()
WHERE modalidad = 'vitalicia';

-- 4. Insertar o actualizar las 3 nuevas opciones recurrentes (Trimestral, Semestral, Anual)
INSERT INTO public.catalogo_stockdesk (
  code, version, familia, nombre, modalidad, moneda, moneda_base,
  precio_cup, precio_usd, precio_anterior_cup, descuento_base_pct,
  usuarios_por_equipo, dispositivos_por_licencia, actualizaciones_vitalicias_incluidas,
  incluye_bd_privada, estado, subtitulo, badge, destacado, beneficios, orden, updated_at
) VALUES
  -- Cada 3 meses (-10% vs 3x mensual)
  (
    'esencial-t-cup-1', '2026-10-21-cup-1', 'esencial', 'Esencial', 'trimestral', 'CUP', 'CUP',
    10125, NULL, 11250, 10, 2, 1, true, true, 'en_preparacion',
    'Renovación cada 3 meses con configuración propia de BD privada aparte.', NULL, false,
    '["Configuración propia de BD privada aparte", "1 Máquina Madre + 1 Caja conectada", "Hasta 2 usuarios por equipo", "Inventario, ventas diarias y kardex"]'::jsonb,
    4, now()
  ),
  (
    'profesional-t-cup-1', '2026-10-21-cup-1', 'profesional', 'Profesional', 'trimestral', 'CUP', 'CUP',
    12150, NULL, 13500, 10, 10, 5, true, true, 'en_preparacion',
    'Renovación cada 3 meses con configuración propia de BD privada aparte.', 'Más popular', true,
    '["Configuración propia de BD privada aparte", "1 Máquina Madre + 5 Cajas conectadas", "Hasta 10 usuarios por equipo", "Sincronización automática y reportes avanzados"]'::jsonb,
    5, now()
  ),
  (
    'negocio-t-cup-1', '2026-10-21-cup-1', 'negocio', 'Negocio', 'trimestral', 'CUP', 'CUP',
    14850, NULL, 16500, 10, 50, 10, true, true, 'en_preparacion',
    'Renovación cada 3 meses con configuración propia de BD privada aparte.', NULL, false,
    '["Configuración propia de BD privada aparte", "1 Máquina Madre + 10 Cajas conectadas", "Hasta 50 usuarios por equipo", "Multi-sucursal, almacenes y respaldo nube"]'::jsonb,
    6, now()
  ),
  -- Cada 6 meses (-15% vs 6x mensual)
  (
    'esencial-s-cup-1', '2026-10-21-cup-1', 'esencial', 'Esencial', 'semestral', 'CUP', 'CUP',
    19125, NULL, 22500, 15, 2, 1, true, true, 'en_preparacion',
    'Renovación cada 6 meses con configuración propia de BD privada aparte.', NULL, false,
    '["Configuración propia de BD privada aparte", "1 Máquina Madre + 1 Caja conectada", "Hasta 2 usuarios por equipo", "Inventario, ventas diarias y kardex"]'::jsonb,
    7, now()
  ),
  (
    'profesional-s-cup-1', '2026-10-21-cup-1', 'profesional', 'Profesional', 'semestral', 'CUP', 'CUP',
    22950, NULL, 27000, 15, 10, 5, true, true, 'en_preparacion',
    'Renovación cada 6 meses con configuración propia de BD privada aparte.', 'Más popular', true,
    '["Configuración propia de BD privada aparte", "1 Máquina Madre + 5 Cajas conectadas", "Hasta 10 usuarios por equipo", "Sincronización automática y reportes avanzados"]'::jsonb,
    8, now()
  ),
  (
    'negocio-s-cup-1', '2026-10-21-cup-1', 'negocio', 'Negocio', 'semestral', 'CUP', 'CUP',
    28050, NULL, 33000, 15, 50, 10, true, true, 'en_preparacion',
    'Renovación cada 6 meses con configuración propia de BD privada aparte.', NULL, false,
    '["Configuración propia de BD privada aparte", "1 Máquina Madre + 10 Cajas conectadas", "Hasta 50 usuarios por equipo", "Multi-sucursal, almacenes y respaldo nube"]'::jsonb,
    9, now()
  ),
  -- Anual (-20% vs 12x mensual)
  (
    'esencial-a-cup-1', '2026-10-21-cup-1', 'esencial', 'Esencial', 'anual', 'CUP', 'CUP',
    36000, NULL, 45000, 20, 2, 1, true, true, 'en_preparacion',
    'Renovación anual con configuración propia de BD privada aparte.', NULL, false,
    '["Configuración propia de BD privada aparte", "1 Máquina Madre + 1 Caja conectada", "Hasta 2 usuarios por equipo", "Inventario, ventas diarias y kardex"]'::jsonb,
    10, now()
  ),
  (
    'profesional-a-cup-1', '2026-10-21-cup-1', 'profesional', 'Profesional', 'anual', 'CUP', 'CUP',
    43200, NULL, 54000, 20, 10, 5, true, true, 'en_preparacion',
    'Renovación anual con configuración propia de BD privada aparte.', 'Más popular', true,
    '["Configuración propia de BD privada aparte", "1 Máquina Madre + 5 Cajas conectadas", "Hasta 10 usuarios por equipo", "Sincronización automática y reportes avanzados"]'::jsonb,
    11, now()
  ),
  (
    'negocio-a-cup-1', '2026-10-21-cup-1', 'negocio', 'Negocio', 'anual', 'CUP', 'CUP',
    52800, NULL, 66000, 20, 50, 10, true, true, 'en_preparacion',
    'Renovación anual con configuración propia de BD privada aparte.', NULL, false,
    '["Configuración propia de BD privada aparte", "1 Máquina Madre + 10 Cajas conectadas", "Hasta 50 usuarios por equipo", "Multi-sucursal, almacenes y respaldo nube"]'::jsonb,
    12, now()
  )
ON CONFLICT (code) DO UPDATE SET
  moneda_base = EXCLUDED.moneda_base,
  precio_cup = EXCLUDED.precio_cup,
  precio_usd = EXCLUDED.precio_usd,
  precio_anterior_cup = EXCLUDED.precio_anterior_cup,
  descuento_base_pct = EXCLUDED.descuento_base_pct,
  incluye_bd_privada = EXCLUDED.incluye_bd_privada,
  subtitulo = EXCLUDED.subtitulo,
  beneficios = EXCLUDED.beneficios,
  orden = EXCLUDED.orden,
  updated_at = now();

-- 5. Actualizar tabla planes (emisión .licencia y FK de pedidos)
UPDATE public.planes
SET precio_usd = CASE code
  WHEN 'esencial-m' THEN 3.95
  WHEN 'profesional-m' THEN 4.74
  WHEN 'negocio-m' THEN 5.79
  WHEN 'esencial-v' THEN 105.00
  WHEN 'profesional-v' THEN 145.00
  WHEN 'negocio-v' THEN 185.00
  ELSE precio_usd
END,
nombre = CASE code
  WHEN 'esencial-v' THEN 'Pago único Esencial · BD privada'
  WHEN 'profesional-v' THEN 'Pago único Profesional · BD privada'
  WHEN 'negocio-v' THEN 'Pago único Negocio · BD privada'
  ELSE nombre
END
WHERE code IN ('esencial-m', 'profesional-m', 'negocio-m', 'esencial-v', 'profesional-v', 'negocio-v');

INSERT INTO public.planes (code, nombre, modalidad, precio_usd, cupos_dispositivos, dias_licencia, activo) VALUES
  ('esencial-t', 'Trimestral Esencial (3 meses)', 'trimestral', 10.66, 2, 90, true),
  ('profesional-t', 'Trimestral Profesional (3 meses)', 'trimestral', 12.79, 5, 90, true),
  ('negocio-t', 'Trimestral Negocio (3 meses)', 'trimestral', 15.63, -1, 90, true),
  ('esencial-s', 'Semestral Esencial (6 meses)', 'semestral', 20.13, 2, 180, true),
  ('profesional-s', 'Semestral Profesional (6 meses)', 'semestral', 24.16, 5, 180, true),
  ('negocio-s', 'Semestral Negocio (6 meses)', 'semestral', 29.53, -1, 180, true),
  ('esencial-a', 'Anual Esencial (12 meses)', 'anual', 37.89, 2, 365, true),
  ('profesional-a', 'Anual Profesional (12 meses)', 'anual', 45.47, 5, 365, true),
  ('negocio-a', 'Anual Negocio (12 meses)', 'anual', 55.58, -1, 365, true)
ON CONFLICT (code) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  modalidad = EXCLUDED.modalidad,
  precio_usd = EXCLUDED.precio_usd,
  cupos_dispositivos = EXCLUDED.cupos_dispositivos,
  dias_licencia = EXCLUDED.dias_licencia,
  activo = EXCLUDED.activo;

-- 6. Actualizar trigger de pedidos, emitir_licencia/activar_licencia y RPCs de catálogo/pedidos
CREATE OR REPLACE FUNCTION public.stockdesk_cerrar_compra_legacy()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_fam text;
  v_mod text;
  v_estado text;
BEGIN
  IF current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  v_fam := split_part(coalesce(NEW.plan_code, ''), '-', 1);
  v_mod := CASE split_part(coalesce(NEW.plan_code, ''), '-', 2)
    WHEN 'm' THEN 'mensual'
    WHEN 't' THEN 'trimestral'
    WHEN 's' THEN 'semestral'
    WHEN 'a' THEN 'anual'
    WHEN 'v' THEN 'vitalicia'
    ELSE ''
  END;

  SELECT c.estado
    INTO v_estado
    FROM public.catalogo_stockdesk c
    WHERE c.familia = v_fam
      AND c.modalidad = v_mod
    ORDER BY c.orden ASC
    LIMIT 1;

  IF v_estado = 'disponible' THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'La compra directa para este plan aún está en preparación. Consulta por WhatsApp o habilita el plan como disponible en Admin.'
    USING ERRCODE = '55000';
END;
$function$;

CREATE OR REPLACE FUNCTION public.activar_licencia(p_codigo text, p_huella jsonb, p_nombre text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  v_lic public.licencias%rowtype;
  v_dev public.dispositivos%rowtype;
  v_plan public.planes%rowtype;
  v_usados int;
begin
  if p_huella is null or p_huella = '{}'::jsonb then
    raise exception 'huella de dispositivo vacía';
  end if;
  select * into v_lic from public.licencias where codigo = upper(trim(p_codigo)) for update;
  if not found then raise exception 'Código inválido. Revisa los guiones y prueba de nuevo.'; end if;
  if v_lic.estado = 'revocada' then raise exception 'Licencia revocada. Contacta al soporte.'; end if;
  if v_lic.estado = 'expirada' then raise exception 'Licencia expirada. Renueva para reactivar.'; end if;
  select * into v_plan from public.planes where code = v_lic.plan_code;

  if v_lic.estado = 'emitida' then
    select count(*) into v_usados from public.dispositivos where licencia_id = v_lic.id and estado = 'aprobado';
    if v_plan.cupos_dispositivos >= 0 and v_usados >= v_plan.cupos_dispositivos then
      raise exception 'Esta licencia ya agotó sus dispositivos disponibles.';
    end if;
    update public.licencias set estado='activada', activada_en=now(), pagada=true where id=v_lic.id;
    select * into v_lic from public.licencias where id=v_lic.id;
    insert into public.dispositivos (licencia_id, rol, nombre, huella, estado, aprobado_en)
    values (v_lic.id, 'madre', coalesce(p_nombre,'Equipo principal'), p_huella, 'aprobado', now())
    returning * into v_dev;
  else
    select * into v_dev from public.dispositivos
      where licencia_id = v_lic.id and rol='madre' and huella = p_huella and estado='aprobado';
    if not found then
      raise exception 'Esta licencia ya está activada en otro dispositivo. Usa «Heredar del dispositivo madre» o contacta al soporte.';
    end if;
    update public.dispositivos set ultimo_visto = now() where id = v_dev.id;
  end if;

  insert into public.eventos (licencia_id, dispositivo_id, tipo, detalle)
  values (v_lic.id, v_dev.id, 'activacion', jsonb_build_object('nombre', p_nombre, 'huella_ok', true));

  return jsonb_build_object(
    'codigo',   v_lic.codigo,
    'plan',     v_lic.plan_code,
    'planNombre', v_plan.nombre,
    'modalidad', v_plan.modalidad,
    'dispositivo', v_dev.id,
    'rol',      v_dev.rol,
    'cupos',    v_plan.cupos_dispositivos,
    'lease', jsonb_build_object(
      'emitido', now(),
      'expira', case v_plan.modalidad
                 when 'mensual' then now() + interval '37 days'
                 when 'trimestral' then now() + interval '97 days'
                 when 'semestral' then now() + interval '187 days'
                 when 'anual' then now() + interval '372 days'
                 else now() + interval '365 days'
               end
    )
  );
end $function$;

CREATE OR REPLACE FUNCTION public.catalogo_con_descuentos(p_cupon text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now timestamptz := now();
  v_cupon text := nullif(upper(btrim(coalesce(p_cupon, ''))), '');
  v_cupon_ev public.descuentos_eventos%ROWTYPE;
  v_cupon_valido boolean := false;
  v_cupon_msg text := NULL;
  v_planes jsonb := '[]'::jsonb;
  v_planes_usd jsonb := '[]'::jsonb;
  v_eventos_activos jsonb := '[]'::jsonb;
  v_evento_destacado jsonb := NULL;
  v_row public.catalogo_stockdesk%ROWTYPE;
  v_ev public.descuentos_eventos%ROWTYPE;
  v_best_ev public.descuentos_eventos%ROWTYPE;
  v_has_best boolean;
  v_best_price numeric;
  v_candidate_price numeric;
  v_base numeric;
  v_ahorro numeric;
  v_pct integer;
  v_usd_base numeric;
  v_usd_final numeric;
BEGIN
  IF v_cupon IS NOT NULL THEN
    SELECT * INTO v_cupon_ev
    FROM public.descuentos_eventos d
    WHERE upper(btrim(coalesce(d.codigo_cupon, ''))) = v_cupon
    ORDER BY d.activo DESC, d.prioridad ASC
    LIMIT 1;

    IF NOT FOUND THEN
      v_cupon_msg := 'Código promocional no encontrado.';
    ELSIF NOT v_cupon_ev.activo THEN
      v_cupon_msg := 'Este cupón no está activo actualmente.';
    ELSIF v_cupon_ev.starts_at IS NOT NULL AND v_cupon_ev.starts_at > v_now THEN
      v_cupon_msg := 'Este cupón aún no inicia su vigencia.';
    ELSIF v_cupon_ev.ends_at IS NOT NULL AND v_cupon_ev.ends_at <= v_now THEN
      v_cupon_msg := 'Este cupón ya expiró.';
    ELSIF v_cupon_ev.limite_usos IS NOT NULL AND v_cupon_ev.usos_actuales >= v_cupon_ev.limite_usos THEN
      v_cupon_msg := 'Este cupón alcanzó su límite máximo de usos.';
    ELSE
      v_cupon_valido := true;
      v_cupon_msg := 'Cupón aplicado: ' || v_cupon_ev.titulo;
    END IF;
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'slug', d.slug,
    'titulo', d.titulo,
    'subtitulo', d.subtitulo,
    'badge_texto', d.badge_texto,
    'banner_tema', d.banner_tema,
    'tipo_descuento', d.tipo_descuento,
    'valor_descuento', d.valor_descuento,
    'aplica_familias', d.aplica_familias,
    'aplica_modalidades', d.aplica_modalidades,
    'aplica_plan_codes', d.aplica_plan_codes,
    'starts_at', d.starts_at,
    'ends_at', d.ends_at,
    'mostrar_contador', d.mostrar_contador,
    'prioridad', d.prioridad,
    'requiere_cupon', (d.codigo_cupon IS NOT NULL AND btrim(d.codigo_cupon) <> '')
  ) ORDER BY d.prioridad ASC, d.creado_en DESC), '[]'::jsonb)
  INTO v_eventos_activos
  FROM public.descuentos_eventos d
  WHERE d.activo = true
    AND (d.starts_at IS NULL OR d.starts_at <= v_now)
    AND (d.ends_at IS NULL OR d.ends_at > v_now)
    AND (d.limite_usos IS NULL OR d.usos_actuales < d.limite_usos)
    AND (
      (d.codigo_cupon IS NULL OR btrim(d.codigo_cupon) = '')
      OR (v_cupon_valido AND d.id = v_cupon_ev.id)
    );

  IF jsonb_array_length(v_eventos_activos) > 0 THEN
    v_evento_destacado := v_eventos_activos->0;
  END IF;

  FOR v_row IN
    SELECT * FROM public.catalogo_stockdesk ORDER BY orden ASC, code ASC
  LOOP
    v_base := round(v_row.precio_cup);
    v_best_price := v_base;
    v_has_best := false;

    FOR v_ev IN
      SELECT * FROM public.descuentos_eventos d
      WHERE d.activo = true
        AND (d.starts_at IS NULL OR d.starts_at <= v_now)
        AND (d.ends_at IS NULL OR d.ends_at > v_now)
        AND (d.limite_usos IS NULL OR d.usos_actuales < d.limite_usos)
        AND (
          (d.codigo_cupon IS NULL OR btrim(d.codigo_cupon) = '')
          OR (v_cupon_valido AND d.id = v_cupon_ev.id)
        )
        AND (
          (coalesce(array_length(d.aplica_plan_codes, 1), 0) > 0 AND v_row.code = ANY(d.aplica_plan_codes))
          OR (
            coalesce(array_length(d.aplica_plan_codes, 1), 0) = 0
            AND v_row.familia = ANY(d.aplica_familias)
            AND v_row.modalidad = ANY(d.aplica_modalidades)
          )
        )
      ORDER BY d.prioridad ASC, d.creado_en DESC
    LOOP
      IF v_ev.tipo_descuento = 'porcentaje' THEN
        v_candidate_price := greatest(0, round(v_base * (100 - least(95, v_ev.valor_descuento)) / 100.0));
      ELSE
        v_candidate_price := greatest(0, round(v_base - v_ev.valor_descuento));
      END IF;

      IF NOT v_has_best OR v_candidate_price < v_best_price THEN
        v_best_price := v_candidate_price;
        v_best_ev := v_ev;
        v_has_best := true;
      END IF;
    END LOOP;

    v_ahorro := greatest(0, v_base - v_best_price);
    v_pct := CASE WHEN v_base > 0 AND v_ahorro > 0 THEN greatest(1, round((v_ahorro * 100.0) / v_base)::integer) ELSE 0 END;

    v_usd_base := v_row.precio_usd;
    IF v_usd_base IS NOT NULL AND v_base > 0 AND v_ahorro > 0 THEN
      IF v_best_ev.tipo_descuento = 'porcentaje' THEN
        v_usd_final := greatest(0, round((v_usd_base * (100 - least(95, v_best_ev.valor_descuento)) / 100.0)::numeric, 2));
      ELSE
        v_usd_final := greatest(0, round((v_usd_base * (v_best_price / v_base))::numeric, 2));
      END IF;
    ELSE
      v_usd_final := v_usd_base;
    END IF;

    v_planes := v_planes || jsonb_build_array(jsonb_build_object(
      'code', v_row.code,
      'version', v_row.version,
      'familia', v_row.familia,
      'nombre', v_row.nombre,
      'modalidad', v_row.modalidad,
      'moneda', v_row.moneda,
      'moneda_base', v_row.moneda_base,
      'precio_usd', v_usd_base,
      'precio_usd_final', v_usd_final,
      'precio_anterior_cup', v_row.precio_anterior_cup,
      'descuento_base_pct', v_row.descuento_base_pct,
      'incluye_bd_privada', v_row.incluye_bd_privada,
      'precio_base_cup', v_base,
      'precio_final_cup', v_best_price,
      'ahorro_cup', v_ahorro,
      'descuento_pct', v_pct,
      'usuarios_por_equipo', v_row.usuarios_por_equipo,
      'dispositivos_por_licencia', v_row.dispositivos_por_licencia,
      'actualizaciones_vitalicias_incluidas', v_row.actualizaciones_vitalicias_incluidas,
      'estado', v_row.estado,
      'subtitulo', v_row.subtitulo,
      'badge', v_row.badge,
      'destacado', v_row.destacado,
      'beneficios', v_row.beneficios,
      'orden', v_row.orden,
      'evento_aplicado', CASE WHEN v_has_best AND v_ahorro > 0 THEN jsonb_build_object(
        'id', v_best_ev.id,
        'titulo', v_best_ev.titulo,
        'badge_texto', v_best_ev.badge_texto,
        'banner_tema', v_best_ev.banner_tema,
        'tipo_descuento', v_best_ev.tipo_descuento,
        'valor_descuento', v_best_ev.valor_descuento,
        'ends_at', v_best_ev.ends_at,
        'mostrar_contador', v_best_ev.mostrar_contador,
        'es_cupon', (v_best_ev.codigo_cupon IS NOT NULL AND btrim(v_best_ev.codigo_cupon) <> '')
      ) ELSE NULL END
    ));
  END LOOP;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'code', p.code,
    'nombre', p.nombre,
    'modalidad', p.modalidad,
    'precio_usd', p.precio_usd,
    'cupos_dispositivos', p.cupos_dispositivos,
    'dias_licencia', p.dias_licencia,
    'activo', p.activo
  ) ORDER BY p.precio_usd ASC), '[]'::jsonb)
  INTO v_planes_usd
  FROM public.planes p
  WHERE p.activo = true;

  RETURN jsonb_build_object(
    'ok', true,
    'db', 'stockdesk-licencias',
    'generated_at', v_now,
    'cupon', jsonb_build_object(
      'codigo', v_cupon,
      'valido', v_cupon_valido,
      'mensaje', v_cupon_msg,
      'evento_id', CASE WHEN v_cupon_valido THEN v_cupon_ev.id ELSE NULL END
    ),
    'evento_destacado', v_evento_destacado,
    'eventos_activos', v_eventos_activos,
    'planes', v_planes,
    'planes_usd', v_planes_usd
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.crear_pedido_con_descuento(p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_plan_code text := btrim(coalesce(p->>'plan_code', 'profesional-v-cup-1'));
  v_cat public.catalogo_stockdesk%ROWTYPE;
  v_planes_code text;
  v_cupon text := nullif(upper(btrim(coalesce(p->>'cupon', ''))), '');
  v_calc jsonb;
  v_item jsonb;
  v_tasa numeric := coalesce(nullif((p->>'tasa_usd_cup')::numeric, 0), 950);
  v_precio_final numeric;
  v_monto_usd numeric;
  v_ahorro numeric := 0;
  v_ev_id uuid := NULL;
  v_pedido_id uuid;
  v_nombre text := left(btrim(coalesce(p->>'nombre', '')), 120);
  v_contacto text := left(btrim(coalesce(p->>'contacto', '')), 160);
  v_negocio text := left(btrim(coalesce(p->>'negocio', '')), 120);
  v_metodo text := coalesce(nullif(lower(btrim(coalesce(p->>'metodo_pago', 'transfermovil'))), ''), 'transfermovil');
BEGIN
  IF char_length(v_nombre) < 2 OR char_length(v_contacto) < 5 THEN
    RAISE EXCEPTION 'Nombre y contacto (WhatsApp/correo) son obligatorios.';
  END IF;

  IF v_tasa < 100 OR v_tasa > 10000 THEN
    v_tasa := 950;
  END IF;

  IF v_metodo NOT IN ('transfermovil', 'enzona', 'usdt', 'otro') THEN
    v_metodo := 'otro';
  END IF;

  SELECT * INTO v_cat FROM public.catalogo_stockdesk WHERE code = v_plan_code LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Plan StockDesk no encontrado: %', v_plan_code;
  END IF;

  IF v_cat.estado <> 'disponible' THEN
    RAISE EXCEPTION 'Este plan aún está en preparación. Consulta por WhatsApp o habilítalo como disponible en /admin.';
  END IF;

  v_planes_code := v_cat.familia || '-' || CASE v_cat.modalidad
    WHEN 'mensual' THEN 'm'
    WHEN 'trimestral' THEN 't'
    WHEN 'semestral' THEN 's'
    WHEN 'anual' THEN 'a'
    ELSE 'v'
  END;

  v_calc := public.catalogo_con_descuentos(v_cupon);

  SELECT elem INTO v_item
  FROM jsonb_array_elements(v_calc->'planes') AS elem
  WHERE elem->>'code' = v_plan_code
  LIMIT 1;

  IF v_cat.moneda_base = 'USD' AND v_cat.precio_usd IS NOT NULL THEN
    v_monto_usd := coalesce((v_item->>'precio_usd_final')::numeric, v_cat.precio_usd);
    v_precio_final := round(v_monto_usd * v_tasa);
    v_ahorro := greatest(0, round((v_cat.precio_usd - v_monto_usd) * v_tasa));
  ELSE
    v_precio_final := coalesce((v_item->>'precio_final_cup')::numeric, v_cat.precio_cup);
    v_monto_usd := round((v_precio_final / v_tasa)::numeric, 2);
    v_ahorro := coalesce((v_item->>'ahorro_cup')::numeric, 0);
  END IF;

  IF v_item->'evento_aplicado'->>'id' IS NOT NULL THEN
    v_ev_id := (v_item->'evento_aplicado'->>'id')::uuid;
  END IF;

  INSERT INTO public.pedidos (
    plan_code, nombre, negocio, contacto, pais, sector, interes,
    metodo_pago, referencia, monto_usd, monto_cup, descuento_cup,
    descuento_evento_id, codigo_cupon, origen, estado
  ) VALUES (
    v_planes_code,
    v_nombre,
    nullif(v_negocio, ''),
    v_contacto,
    'Cuba',
    left(btrim(coalesce(p->>'sector', 'Comercio / POS')), 80),
    left(v_cat.nombre || ' · ' || initcap(v_cat.modalidad), 120),
    v_metodo,
    left(btrim(coalesce(p->>'referencia', '')), 200),
    v_monto_usd,
    v_precio_final,
    v_ahorro,
    v_ev_id,
    CASE WHEN (v_calc->'cupon'->>'valido')::boolean THEN v_cupon ELSE NULL END,
    'studiolexair-web',
    'pendiente'
  )
  RETURNING id INTO v_pedido_id;

  IF v_ev_id IS NOT NULL AND (v_calc->'cupon'->>'valido')::boolean THEN
    UPDATE public.descuentos_eventos
    SET usos_actuales = usos_actuales + 1, actualizado_en = now()
    WHERE id = v_ev_id;
  END IF;

  INSERT INTO public.eventos (tipo, detalle)
  VALUES (
    'pedido_web_recibido',
    jsonb_build_object(
      'pedido_id', v_pedido_id,
      'catalogo_code', v_plan_code,
      'plan_code', v_planes_code,
      'monto_cup', v_precio_final,
      'monto_usd', v_monto_usd,
      'tasa_usd_cup', v_tasa,
      'descuento_cup', v_ahorro,
      'cupon', v_cupon
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'pedido_id', v_pedido_id,
    'folio', 'PED-' || upper(left(replace(v_pedido_id::text, '-', ''), 8)),
    'plan_code', v_planes_code,
    'monto_cup', v_precio_final,
    'monto_usd', v_monto_usd,
    'descuento_cup', v_ahorro
  );
END;
$$;
