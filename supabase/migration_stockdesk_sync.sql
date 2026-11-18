-- Sincronización automática Madre <-> Hijos (cajas / equipos Token SDK) para StockDesk Online.
-- Opera sobre public.web_stockdesk_snapshots validando titular activo o máquina vinculada en web_stockdesk_devices.

CREATE OR REPLACE FUNCTION public.stockdesk_resolve_sync_actor(
  p_token text DEFAULT NULL,
  p_fingerprint text DEFAULT NULL
)
RETURNS TABLE(owner_uid uuid, role_scope text, device_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_token, '')));
  v_fp text := left(btrim(coalesce(p_fingerprint, '')), 128);
  v_dev record;
BEGIN
  IF v_uid IS NOT NULL AND public.stockdesk_owner_is_active(v_uid) THEN
    owner_uid := v_uid;
    role_scope := 'owner';
    device_name := 'Máquina Madre';
    RETURN NEXT;
    RETURN;
  END IF;

  IF v_uid IS NOT NULL THEN
    SELECT d.owner_user_id, d.device_name
      INTO v_dev
      FROM public.web_stockdesk_devices d
      WHERE d.operator_user_id = v_uid
        AND d.active = true
        AND public.stockdesk_owner_is_active(d.owner_user_id)
      ORDER BY d.last_seen_at DESC
      LIMIT 1;
    IF FOUND THEN
      owner_uid := v_dev.owner_user_id;
      role_scope := 'machine';
      device_name := coalesce(nullif(v_dev.device_name, ''), 'Equipo vinculado');
      RETURN NEXT;
      RETURN;
    END IF;
  END IF;

  IF v_code <> '' AND v_fp <> '' THEN
    SELECT d.owner_user_id, d.device_name
      INTO v_dev
      FROM public.web_stockdesk_devices d
      WHERE d.token_used = v_code
        AND d.device_fingerprint = v_fp
        AND d.active = true
        AND public.stockdesk_owner_is_active(d.owner_user_id)
      LIMIT 1;
    IF FOUND THEN
      owner_uid := v_dev.owner_user_id;
      role_scope := 'machine';
      device_name := coalesce(nullif(v_dev.device_name, ''), 'Caja SDK');
      RETURN NEXT;
      RETURN;
    END IF;
  END IF;

  RETURN;
END;
$$;

REVOKE ALL ON FUNCTION public.stockdesk_resolve_sync_actor(text, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.stockdesk_sync_pull(
  p_token text DEFAULT NULL,
  p_fingerprint text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor record;
  v_snap public.web_stockdesk_snapshots;
BEGIN
  SELECT * INTO v_actor
  FROM public.stockdesk_resolve_sync_actor(p_token, p_fingerprint)
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Equipo o sesión sin autorización activa para sincronizar.';
  END IF;

  SELECT * INTO v_snap
  FROM public.web_stockdesk_snapshots s
  WHERE s.user_id = v_actor.owner_uid
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', true,
      'empty', true,
      'role_scope', v_actor.role_scope,
      'owner_user_id', v_actor.owner_uid,
      'device_name', v_actor.device_name,
      'updated_at', null,
      'data_json', null
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'empty', false,
    'role_scope', v_actor.role_scope,
    'owner_user_id', v_actor.owner_uid,
    'device_name', v_actor.device_name,
    'business_name', v_snap.business_name,
    'updated_at', v_snap.updated_at,
    'data_json', v_snap.data_json
  );
END;
$$;

REVOKE ALL ON FUNCTION public.stockdesk_sync_pull(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.stockdesk_sync_pull(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.stockdesk_sync_push(
  p_business_name text,
  p_data_json jsonb,
  p_token text DEFAULT NULL,
  p_fingerprint text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor record;
  v_existing public.web_stockdesk_snapshots;
  v_merged jsonb := coalesce(p_data_json, '{}'::jsonb);
  v_incoming_sales jsonb;
  v_existing_sales jsonb;
  v_missing_sales jsonb;
  v_existing_tx jsonb;
  v_incoming_tx jsonb;
  v_missing_tx jsonb;
  v_biz text := left(coalesce(nullif(btrim(p_business_name), ''), 'Mi Negocio'), 120);
  v_now timestamptz := now();
BEGIN
  SELECT * INTO v_actor
  FROM public.stockdesk_resolve_sync_actor(p_token, p_fingerprint)
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Equipo o sesión sin autorización activa.';
  END IF;
  IF v_actor.role_scope <> 'owner' THEN
    RAISE EXCEPTION 'Solo la máquina madre o titular puede publicar el catálogo maestro completo.';
  END IF;

  SELECT * INTO v_existing
  FROM public.web_stockdesk_snapshots s
  WHERE s.user_id = v_actor.owner_uid
  FOR UPDATE;

  IF FOUND AND v_existing.data_json IS NOT NULL THEN
    -- Conservar ventas registradas recientemente por cajas hijas (con sync_uid) que la madre aún no había descargado
    v_incoming_sales := coalesce(v_merged->'stockdesk_sales', '[]'::jsonb);
    v_existing_sales := coalesce(v_existing.data_json->'stockdesk_sales', '[]'::jsonb);

    SELECT coalesce(jsonb_agg(es), '[]'::jsonb)
      INTO v_missing_sales
      FROM jsonb_array_elements(v_existing_sales) AS es
      WHERE nullif(es->>'sync_uid', '') IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(v_incoming_sales) AS ins
          WHERE ins->>'sync_uid' = es->>'sync_uid'
        );

    IF jsonb_array_length(v_missing_sales) > 0 THEN
      v_merged := jsonb_set(v_merged, '{stockdesk_sales}', v_incoming_sales || v_missing_sales, true);

      v_incoming_tx := coalesce(v_merged->'stockdesk_transactions', '[]'::jsonb);
      v_existing_tx := coalesce(v_existing.data_json->'stockdesk_transactions', '[]'::jsonb);
      SELECT coalesce(jsonb_agg(et), '[]'::jsonb)
        INTO v_missing_tx
        FROM jsonb_array_elements(v_existing_tx) AS et
        WHERE nullif(et->>'sync_uid', '') IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(v_incoming_tx) AS itx
            WHERE itx->>'sync_uid' = et->>'sync_uid'
          );
      IF jsonb_array_length(v_missing_tx) > 0 THEN
        v_merged := jsonb_set(v_merged, '{stockdesk_transactions}', v_incoming_tx || v_missing_tx, true);
      END IF;
    END IF;
  END IF;

  INSERT INTO public.web_stockdesk_snapshots (
    user_id, business_name, app_version, data_json, updated_at
  ) VALUES (
    v_actor.owner_uid, v_biz, '2026.4.1', v_merged, v_now
  )
  ON CONFLICT (user_id) DO UPDATE SET
    business_name = EXCLUDED.business_name,
    app_version = EXCLUDED.app_version,
    data_json = EXCLUDED.data_json,
    updated_at = v_now;

  RETURN jsonb_build_object(
    'ok', true,
    'business_name', v_biz,
    'updated_at', v_now,
    'data_json', v_merged
  );
END;
$$;

REVOKE ALL ON FUNCTION public.stockdesk_sync_push(text, jsonb, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.stockdesk_sync_push(text, jsonb, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.stockdesk_sync_child_sale(
  p_token text DEFAULT NULL,
  p_fingerprint text DEFAULT NULL,
  p_sale jsonb DEFAULT '{}'::jsonb,
  p_items jsonb DEFAULT '[]'::jsonb,
  p_tx jsonb DEFAULT NULL,
  p_kardex jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor record;
  v_snap public.web_stockdesk_snapshots;
  v_data jsonb;
  v_sales jsonb;
  v_products jsonb;
  v_txs jsonb;
  v_kardex jsonb;
  v_sync_uid text := nullif(btrim(coalesce(p_sale->>'sync_uid', '')), '');
  v_next_sale_id bigint;
  v_sale_clean jsonb;
  v_now timestamptz := now();
BEGIN
  SELECT * INTO v_actor
  FROM public.stockdesk_resolve_sync_actor(p_token, p_fingerprint)
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Caja o sesión sin autorización activa para enviar ventas.';
  END IF;

  SELECT * INTO v_snap
  FROM public.web_stockdesk_snapshots s
  WHERE s.user_id = v_actor.owner_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.web_stockdesk_snapshots (user_id, business_name, app_version, data_json, updated_at)
    VALUES (v_actor.owner_uid, 'Mi Negocio', '2026.4.1', '{}'::jsonb, v_now)
    RETURNING * INTO v_snap;
  END IF;

  v_data := coalesce(v_snap.data_json, '{}'::jsonb);
  v_sales := coalesce(v_data->'stockdesk_sales', '[]'::jsonb);

  IF v_sync_uid IS NOT NULL AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_sales) AS s
    WHERE s->>'sync_uid' = v_sync_uid
  ) THEN
    RETURN jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'updated_at', v_snap.updated_at,
      'data_json', v_data
    );
  END IF;

  SELECT coalesce(max((s->>'id')::bigint), 0) + 1
    INTO v_next_sale_id
    FROM jsonb_array_elements(v_sales) AS s
    WHERE (s->>'id') ~ '^\d+$';

  v_sale_clean := coalesce(p_sale, '{}'::jsonb) || jsonb_build_object(
    'id', v_next_sale_id,
    'syncedFromDevice', v_actor.device_name,
    'syncedAt', v_now
  );
  v_data := jsonb_set(v_data, '{stockdesk_sales}', v_sales || jsonb_build_array(v_sale_clean), true);

  IF p_tx IS NOT NULL AND jsonb_typeof(p_tx) = 'object' THEN
    v_txs := coalesce(v_data->'stockdesk_transactions', '[]'::jsonb);
    v_data := jsonb_set(v_data, '{stockdesk_transactions}', v_txs || jsonb_build_array(p_tx), true);
  END IF;

  IF p_kardex IS NOT NULL AND jsonb_typeof(p_kardex) = 'array' AND jsonb_array_length(p_kardex) > 0 THEN
    v_kardex := coalesce(v_data->'stockdesk_kardex', '[]'::jsonb);
    v_data := jsonb_set(v_data, '{stockdesk_kardex}', v_kardex || p_kardex, true);
  END IF;

  IF p_items IS NOT NULL AND jsonb_typeof(p_items) = 'array' AND jsonb_array_length(p_items) > 0 THEN
    v_products := coalesce(v_data->'stockdesk_products', '[]'::jsonb);
    SELECT coalesce(jsonb_agg(
      CASE
        WHEN EXISTS (
          SELECT 1 FROM jsonb_array_elements(p_items) AS it
          WHERE (it->>'productId')::text = (p->>'id')::text
        ) THEN jsonb_set(
          p,
          '{stock}',
          to_jsonb(greatest(0, coalesce((p->>'stock')::numeric, 0) - coalesce((
            SELECT sum(coalesce((it->>'quantity')::numeric, 0))
            FROM jsonb_array_elements(p_items) AS it
            WHERE (it->>'productId')::text = (p->>'id')::text
          ), 0))),
          true
        )
        ELSE p
      END
    ), '[]'::jsonb)
      INTO v_products
      FROM jsonb_array_elements(v_products) AS p;
    v_data := jsonb_set(v_data, '{stockdesk_products}', v_products, true);
  END IF;

  UPDATE public.web_stockdesk_snapshots
  SET data_json = v_data,
      updated_at = v_now
  WHERE user_id = v_actor.owner_uid;

  RETURN jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'updated_at', v_now,
    'data_json', v_data
  );
END;
$$;

REVOKE ALL ON FUNCTION public.stockdesk_sync_child_sale(text, text, jsonb, jsonb, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.stockdesk_sync_child_sale(text, text, jsonb, jsonb, jsonb, jsonb) TO anon, authenticated;
