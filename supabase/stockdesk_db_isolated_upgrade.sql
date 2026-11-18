-- Migración EXCLUSIVA para la base de datos separada de StockDesk:
-- Proyecto Supabase destino: bfuywgwaabzigghhonyq («stockdesk-licencias», us-east-1).
-- IMPORTANTE: NO ejecutar en Studio Lexair (ywrspyrplgwxkwdboaiz). Mantiene 100% aislados
-- planes, eventos de descuento, pedidos, licencias y sincronización POS de StockDesk.

-- 1. Enriquecer catalogo_stockdesk (planes CUP visibles en /stockdesk y /stockdesk/app/)
ALTER TABLE public.catalogo_stockdesk
  ADD COLUMN IF NOT EXISTS subtitulo text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS badge text,
  ADD COLUMN IF NOT EXISTS destacado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS beneficios jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS orden integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

UPDATE public.catalogo_stockdesk
SET
  subtitulo = CASE familia
    WHEN 'esencial' THEN 'Ideal para ordenar catálogo, ventas diarias y caja.'
    WHEN 'profesional' THEN 'Para equipos con varios cajeros y control en vivo.'
    WHEN 'negocio' THEN 'Operación multi-sucursal con alto volumen y almacenes.'
    ELSE subtitulo
  END,
  badge = CASE WHEN familia = 'profesional' AND badge IS NULL THEN 'Más popular' ELSE badge END,
  destacado = CASE WHEN familia = 'profesional' THEN true ELSE destacado END,
  orden = CASE code
    WHEN 'esencial-m-cup-1' THEN 1
    WHEN 'profesional-m-cup-1' THEN 2
    WHEN 'negocio-m-cup-1' THEN 3
    WHEN 'esencial-v-cup-1' THEN 4
    WHEN 'profesional-v-cup-1' THEN 5
    WHEN 'negocio-v-cup-1' THEN 6
    ELSE orden
  END,
  beneficios = CASE
    WHEN jsonb_array_length(beneficios) > 0 THEN beneficios
    WHEN familia = 'esencial' THEN '["1 Máquina Madre + 1 Caja conectada", "Hasta 2 usuarios por equipo", "Inventario, ventas diarias y kardex"]'::jsonb
    WHEN familia = 'profesional' THEN '["1 Máquina Madre + 5 Cajas conectadas", "Hasta 10 usuarios por equipo", "Sincronización automática y reportes avanzados"]'::jsonb
    ELSE '["1 Máquina Madre + 10 Cajas conectadas", "Hasta 50 usuarios por equipo", "Multi-sucursal, almacenes y respaldo nube"]'::jsonb
  END
WHERE subtitulo = '';

-- 2. Tabla de eventos de descuento y cupones promocionales de StockDesk
CREATE TABLE IF NOT EXISTS public.descuentos_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  titulo text NOT NULL,
  subtitulo text NOT NULL DEFAULT '',
  badge_texto text NOT NULL DEFAULT 'OFERTA',
  banner_tema text NOT NULL DEFAULT 'naranja'
    CHECK (banner_tema IN ('naranja', 'esmeralda', 'dorado', 'oscuro', 'carmesi')),
  tipo_descuento text NOT NULL DEFAULT 'porcentaje'
    CHECK (tipo_descuento IN ('porcentaje', 'monto_cup')),
  valor_descuento numeric NOT NULL CHECK (valor_descuento > 0),
  aplica_familias text[] NOT NULL DEFAULT ARRAY['esencial', 'profesional', 'negocio']::text[],
  aplica_modalidades text[] NOT NULL DEFAULT ARRAY['mensual', 'vitalicia']::text[],
  aplica_plan_codes text[] NOT NULL DEFAULT ARRAY[]::text[],
  codigo_cupon text,
  starts_at timestamptz,
  ends_at timestamptz,
  activo boolean NOT NULL DEFAULT true,
  prioridad integer NOT NULL DEFAULT 100,
  mostrar_contador boolean NOT NULL DEFAULT true,
  limite_usos integer,
  usos_actuales integer NOT NULL DEFAULT 0,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_descuentos_eventos_activo
  ON public.descuentos_eventos (activo, prioridad, creado_en DESC);

ALTER TABLE public.descuentos_eventos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS descuentos_publicos_select ON public.descuentos_eventos;
CREATE POLICY descuentos_publicos_select
  ON public.descuentos_eventos
  FOR SELECT
  TO anon, authenticated
  USING (
    activo = true
    AND (codigo_cupon IS NULL OR btrim(codigo_cupon) = '')
    AND (starts_at IS NULL OR starts_at <= now())
    AND (ends_at IS NULL OR ends_at > now())
    AND (limite_usos IS NULL OR usos_actuales < limite_usos)
  );

-- 3. Columnas de seguimiento de descuento en pedidos + permitir pedidos cuando el plan esté 'disponible'
ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS descuento_evento_id uuid REFERENCES public.descuentos_eventos(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS codigo_cupon text,
  ADD COLUMN IF NOT EXISTS descuento_cup numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS origen text NOT NULL DEFAULT 'web';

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
    WHEN 'v' THEN 'vitalicia'
    WHEN 'm' THEN 'mensual'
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

-- 4. RPC pública catalogo_con_descuentos(p_cupon): calcula precios finales y eventos activos en servidor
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

      -- Si hay cupón válido y coincide, priorizar el mayor ahorro aplicable para el cliente
      IF NOT v_has_best OR v_candidate_price < v_best_price THEN
        v_best_price := v_candidate_price;
        v_best_ev := v_ev;
        v_has_best := true;
      END IF;
    END LOOP;

    v_ahorro := greatest(0, v_base - v_best_price);
    v_pct := CASE WHEN v_base > 0 AND v_ahorro > 0 THEN greatest(1, round((v_ahorro * 100.0) / v_base)::integer) ELSE 0 END;

    v_planes := v_planes || jsonb_build_array(jsonb_build_object(
      'code', v_row.code,
      'version', v_row.version,
      'familia', v_row.familia,
      'nombre', v_row.nombre,
      'modalidad', v_row.modalidad,
      'moneda', v_row.moneda,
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

REVOKE ALL ON FUNCTION public.catalogo_con_descuentos(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.catalogo_con_descuentos(text) TO anon, authenticated;

-- 5. RPC pública crear_pedido_con_descuento(p jsonb): registra pedidos desde /stockdesk cuando el plan está 'disponible'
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
  v_precio_final numeric;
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

  v_planes_code := v_cat.familia || '-' || CASE WHEN v_cat.modalidad = 'vitalicia' THEN 'v' ELSE 'm' END;
  v_calc := public.catalogo_con_descuentos(v_cupon);

  SELECT elem INTO v_item
  FROM jsonb_array_elements(v_calc->'planes') AS elem
  WHERE elem->>'code' = v_plan_code
  LIMIT 1;

  v_precio_final := coalesce((v_item->>'precio_final_cup')::numeric, v_cat.precio_cup);
  v_ahorro := coalesce((v_item->>'ahorro_cup')::numeric, 0);
  IF v_item->'evento_aplicado'->>'id' IS NOT NULL THEN
    v_ev_id := (v_item->'evento_aplicado'->>'id')::uuid;
  END IF;

  INSERT INTO public.pedidos (
    plan_code, nombre, negocio, contacto, pais, sector, interes,
    metodo_pago, referencia, monto_cup, descuento_cup,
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
    'descuento_cup', v_ahorro
  );
END;
$$;

REVOKE ALL ON FUNCTION public.crear_pedido_con_descuento(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crear_pedido_con_descuento(jsonb) TO anon, authenticated;

-- 6. Tablas de Sincronización POS Nube (Madre <-> Cajas, Tokens SDK, Snapshots y Logs)
--    100% alojadas en la base de datos propia de StockDesk (bfuywgwaabzigghhonyq).
CREATE TABLE IF NOT EXISTS public.pos_accounts_cache (
  owner_user_id uuid PRIMARY KEY,
  email text NOT NULL DEFAULT '',
  business_name text NOT NULL DEFAULT 'Mi Negocio',
  plan_slug text NOT NULL DEFAULT 'sistema',
  stockdesk_plan text NOT NULL DEFAULT 'esencial',
  max_devices integer NOT NULL DEFAULT 2,
  is_admin boolean NOT NULL DEFAULT false,
  is_trial boolean NOT NULL DEFAULT false,
  expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pos_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  operator_user_id uuid,
  device_fingerprint text NOT NULL,
  device_name text NOT NULL DEFAULT 'Equipo Web',
  platform text NOT NULL DEFAULT 'web',
  token_used text,
  parent_device_id uuid REFERENCES public.pos_devices(id) ON DELETE SET NULL,
  rope_label text,
  active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_user_id, device_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_pos_devices_owner ON public.pos_devices (owner_user_id, active);
CREATE INDEX IF NOT EXISTS idx_pos_devices_token_fp ON public.pos_devices (token_used, device_fingerprint);

CREATE TABLE IF NOT EXISTS public.pos_machine_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  token_code text NOT NULL UNIQUE,
  machine_label text NOT NULL DEFAULT 'Equipo adicional',
  platform_hint text NOT NULL DEFAULT 'any',
  signature_digest text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'activated', 'revoked')),
  activated_device_id uuid REFERENCES public.pos_devices(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  activated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pos_tokens_owner ON public.pos_machine_tokens (owner_user_id, status);

CREATE TABLE IF NOT EXISTS public.pos_snapshots (
  user_id uuid PRIMARY KEY,
  business_name text NOT NULL DEFAULT 'Mi Negocio',
  app_version text NOT NULL DEFAULT '2026.4.1',
  data_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_actor_device text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pos_sync_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_user_id uuid NOT NULL,
  actor_scope text NOT NULL,
  device_name text NOT NULL DEFAULT 'Equipo',
  action text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pos_sync_logs_owner ON public.pos_sync_logs (owner_user_id, created_at DESC);

ALTER TABLE public.pos_accounts_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_machine_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_sync_logs ENABLE ROW LEVEL SECURITY;
