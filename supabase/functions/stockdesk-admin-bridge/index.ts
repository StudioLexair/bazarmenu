// Puente administrativo aislado entre /admin de Studio Lexair y la base de datos propia de StockDesk
// (bfuywgwaabzigghhonyq · stockdesk-licencias). Solo accesible con JWT válido de perfil ADMIN.
// Nunca fusiona tablas de StockDesk en Studio Lexair y jamás expone la clave secreta al navegador.
import { createClient } from 'npm:@supabase/supabase-js@2';

const STUDIO_URL = Deno.env.get('SUPABASE_URL') ?? '';
const STUDIO_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const STOCKDESK_URL = Deno.env.get('STOCKDESK_SUPABASE_URL') ?? '';
const STOCKDESK_SERVICE_KEY = Deno.env.get('STOCKDESK_SUPABASE_SERVICE_KEY') ?? '';

const studioAdmin = createClient(STUDIO_URL, STUDIO_SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const stockdeskDb =
  STOCKDESK_URL && STOCKDESK_SERVICE_KEY
    ? createClient(STOCKDESK_URL, STOCKDESK_SERVICE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

const ALLOWED_ORIGINS = new Set(['https://studiolexair.ddns.net', 'https://studiolexair.pages.dev']);
const PREVIEW_ORIGIN_RE = /^https:\/\/[a-z0-9-]+\.studiolexair\.pages\.dev$/;
const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function isAllowedOrigin(origin: string | null): origin is string {
  return Boolean(
    origin && (ALLOWED_ORIGINS.has(origin) || PREVIEW_ORIGIN_RE.test(origin) || LOCAL_ORIGIN_RE.test(origin)),
  );
}

function corsHeaders(origin: string | null): Record<string, string> {
  const allow = isAllowedOrigin(origin) ? origin : 'https://studiolexair.ddns.net';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  };
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...corsHeaders(origin),
    },
  });
}

async function verifyAdmin(
  req: Request,
): Promise<{ ok: true; email: string } | { ok: false; status: number; msg: string }> {
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return { ok: false, status: 401, msg: 'Falta token de sesión.' };
  const { data: userData, error: userErr } = await studioAdmin.auth.getUser(token);
  if (userErr || !userData.user) return { ok: false, status: 401, msg: 'Sesión inválida o vencida.' };
  const { data: prof, error: profErr } = await studioAdmin
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (profErr || prof?.role !== 'ADMIN') {
    return { ok: false, status: 403, msg: 'Acceso restringido a administradores.' };
  }
  return { ok: true, email: userData.user.email ?? '' };
}

async function logStockDeskEvent(tipo: string, detalle: Record<string, unknown>) {
  if (!stockdeskDb) return;
  try {
    await stockdeskDb.from('eventos').insert({ tipo, detalle });
  } catch {
    /* auditoría opcional */
  }
}

async function loadOverview() {
  if (!stockdeskDb) throw new Error('Credenciales de la base separada de StockDesk no configuradas.');

  const [cat, usd, desc, ped, lic, disp, evs, snaps, pDevs, pToks, pLogs] = await Promise.all([
    stockdeskDb.from('catalogo_stockdesk').select('*').order('orden', { ascending: true }).order('code', { ascending: true }),
    stockdeskDb.from('planes').select('*').order('precio_usd', { ascending: true }),
    stockdeskDb.from('descuentos_eventos').select('*').order('prioridad', { ascending: true }).order('creado_en', { ascending: false }),
    stockdeskDb.from('pedidos').select('*').order('creado_en', { ascending: false }).limit(120),
    stockdeskDb.from('licencias').select('*').order('emitida_en', { ascending: false }).limit(120),
    stockdeskDb.from('dispositivos').select('*').order('creado_en', { ascending: false }).limit(120),
    stockdeskDb.from('eventos').select('*').order('creado_en', { ascending: false }).limit(80),
    stockdeskDb.from('pos_snapshots').select('user_id, business_name, app_version, last_actor_device, updated_at, data_json').order('updated_at', { ascending: false }).limit(60),
    stockdeskDb.from('pos_devices').select('*').order('last_seen_at', { ascending: false }).limit(120),
    stockdeskDb.from('pos_machine_tokens').select('id, owner_user_id, machine_label, platform_hint, status, activated_device_id, expires_at, activated_at, created_at').order('created_at', { ascending: false }).limit(120),
    stockdeskDb.from('pos_sync_logs').select('*').order('created_at', { ascending: false }).limit(80),
  ]);

  if (cat.error) throw new Error(`catalogo_stockdesk: ${cat.error.message}`);

  const snapshotSummaries = (snaps.data ?? []).map((s) => {
    const dj = (s.data_json && typeof s.data_json === 'object' ? s.data_json : {}) as Record<string, unknown>;
    const products = Array.isArray(dj.stockdesk_products) ? dj.stockdesk_products.length : 0;
    const sales = Array.isArray(dj.stockdesk_sales) ? dj.stockdesk_sales.length : 0;
    const kardex = Array.isArray(dj.stockdesk_kardex) ? dj.stockdesk_kardex.length : 0;
    const customers = Array.isArray(dj.stockdesk_customers) ? dj.stockdesk_customers.length : 0;
    const suppliers = Array.isArray(dj.stockdesk_suppliers) ? dj.stockdesk_suppliers.length : 0;
    return {
      user_id: s.user_id,
      business_name: s.business_name,
      app_version: s.app_version,
      last_actor_device: s.last_actor_device,
      updated_at: s.updated_at,
      counts: { products, sales, kardex, customers, suppliers },
      bytesApprox: JSON.stringify(dj).length,
    };
  });

  const dbHost = (() => {
    try {
      return new URL(STOCKDESK_URL).hostname;
    } catch {
      return 'bfuywgwaabzigghhonyq.supabase.co';
    }
  })();

  return {
    ok: true,
    isolated: true,
    generatedAt: new Date().toISOString(),
    database: {
      ref: dbHost.split('.')[0] || 'bfuywgwaabzigghhonyq',
      host: dbHost,
      name: 'stockdesk-licencias',
      studioLexairHost: (() => {
        try {
          return new URL(STUDIO_URL).hostname;
        } catch {
          return 'ywrspyrplgwxkwdboaiz.supabase.co';
        }
      })(),
    },
    catalogo: cat.data ?? [],
    planesUsd: usd.data ?? [],
    descuentos: desc.data ?? [],
    pedidos: ped.data ?? [],
    licencias: lic.data ?? [],
    dispositivos: disp.data ?? [],
    eventos: evs.data ?? [],
    pos: {
      snapshots: snapshotSummaries,
      devices: pDevs.data ?? [],
      tokens: pToks.data ?? [],
      logs: pLogs.data ?? [],
    },
  };
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });

  const auth = await verifyAdmin(req);
  if (!auth.ok) return json({ error: auth.msg }, auth.status, origin);
  if (!stockdeskDb) {
    return json({ error: 'Faltan secretos STOCKDESK_SUPABASE_URL o STOCKDESK_SUPABASE_SERVICE_KEY.' }, 500, origin);
  }

  try {
    if (req.method === 'GET') {
      const url = new URL(req.url);
      const snapshotUid = url.searchParams.get('snapshot_user_id');
      if (snapshotUid) {
        const { data, error } = await stockdeskDb
          .from('pos_snapshots')
          .select('*')
          .eq('user_id', snapshotUid)
          .maybeSingle();
        if (error || !data) return json({ error: 'Snapshot no encontrado en DB de StockDesk.' }, 404, origin);
        return json({ ok: true, isolated: true, snapshot: data }, 200, origin);
      }
      return json(await loadOverview(), 200, origin);
    }

    if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, origin);

    let body: Record<string, unknown> = {};
    try {
      const txt = await req.text();
      if (txt) body = JSON.parse(txt) as Record<string, unknown>;
    } catch {
      return json({ error: 'JSON inválido' }, 400, origin);
    }

    const action = String(body.action || 'overview').trim();

    if (action === 'overview') {
      return json(await loadOverview(), 200, origin);
    }

    if (action === 'update_cup_plan') {
      const code = String(body.code || '').trim();
      if (!code) return json({ error: 'Falta code del plan.' }, 400, origin);
      const precio = Math.round(Number(body.precio_cup));
      const monedaBase = body.moneda_base === 'USD' ? 'USD' : 'CUP';
      const precioUsdRaw = body.precio_usd === null || body.precio_usd === '' || body.precio_usd === undefined ? null : Number(body.precio_usd);
      const precioUsd = precioUsdRaw !== null && Number.isFinite(precioUsdRaw) && precioUsdRaw >= 0 ? Math.round(precioUsdRaw * 100) / 100 : null;
      const precioAnteriorRaw = body.precio_anterior_cup === null || body.precio_anterior_cup === '' || body.precio_anterior_cup === undefined ? null : Number(body.precio_anterior_cup);
      const precioAnteriorCup = precioAnteriorRaw !== null && Number.isFinite(precioAnteriorRaw) && precioAnteriorRaw > 0 ? Math.round(precioAnteriorRaw) : null;
      const descuentoBasePct = Math.max(0, Math.min(95, Math.round(Number(body.descuento_base_pct ?? 0)) || 0));
      const incluyeBdPrivada = body.incluye_bd_privada !== false;
      const usuarios = Math.round(Number(body.usuarios_por_equipo));
      const dispositivos = Math.round(Number(body.dispositivos_por_licencia));
      const orden = Math.round(Number(body.orden ?? 10));
      const estado = body.estado === 'disponible' ? 'disponible' : 'en_preparacion';
      const nombre = String(body.nombre ?? '').trim().slice(0, 60);
      const subtitulo = String(body.subtitulo ?? '').trim().slice(0, 220);
      const badge = body.badge ? String(body.badge).trim().slice(0, 40) : null;
      const destacado = Boolean(body.destacado);
      const updatesIncluidas = body.actualizaciones_vitalicias_incluidas !== false;
      const beneficios = Array.isArray(body.beneficios)
        ? body.beneficios.map((b) => String(b).trim()).filter(Boolean).slice(0, 6)
        : [];

      if (monedaBase === 'USD' && (precioUsd === null || precioUsd <= 0)) {
        return json({ error: 'precio_usd debe ser mayor a 0 para planes con base USD.' }, 400, origin);
      }
      if (!Number.isFinite(precio) || precio <= 0) return json({ error: 'precio_cup debe ser mayor a 0.' }, 400, origin);
      if (!Number.isFinite(usuarios) || usuarios <= 0) return json({ error: 'usuarios_por_equipo debe ser >= 1.' }, 400, origin);
      if (!Number.isFinite(dispositivos) || dispositivos <= 0) return json({ error: 'dispositivos_por_licencia debe ser >= 1.' }, 400, origin);

      const { data, error } = await stockdeskDb
        .from('catalogo_stockdesk')
        .update({
          ...(nombre ? { nombre } : {}),
          moneda_base: monedaBase,
          precio_cup: precio,
          precio_usd: precioUsd,
          precio_anterior_cup: precioAnteriorCup,
          descuento_base_pct: descuentoBasePct,
          incluye_bd_privada: incluyeBdPrivada,
          usuarios_por_equipo: usuarios,
          dispositivos_por_licencia: dispositivos,
          actualizaciones_vitalicias_incluidas: updatesIncluidas,
          estado,
          subtitulo,
          badge,
          destacado,
          beneficios,
          orden: Number.isFinite(orden) ? orden : 10,
          updated_at: new Date().toISOString(),
        })
        .eq('code', code)
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400, origin);
      await logStockDeskEvent('admin_plan_cup_actualizado', {
        actor: auth.email,
        code,
        moneda_base: monedaBase,
        precio_usd: precioUsd,
        precio_cup: precio,
        estado,
      });
      return json({ ok: true, plan: data, overview: await loadOverview() }, 200, origin);
    }

    if (action === 'batch_catalog_state') {
      const estado = body.estado === 'disponible' ? 'disponible' : 'en_preparacion';
      const { error } = await stockdeskDb
        .from('catalogo_stockdesk')
        .update({ estado, updated_at: new Date().toISOString() })
        .neq('code', '');
      if (error) return json({ error: error.message }, 400, origin);
      await logStockDeskEvent('admin_catalogo_estado_lote', { actor: auth.email, estado });
      return json({ ok: true, overview: await loadOverview() }, 200, origin);
    }

    if (action === 'update_usd_plan') {
      const code = String(body.code || '').trim();
      if (!code) return json({ error: 'Falta code del plan USD.' }, 400, origin);
      const precioUsd = Number(body.precio_usd);
      const cupos = Math.round(Number(body.cupos_dispositivos));
      const dias = body.dias_licencia === null || body.dias_licencia === '' ? null : Math.round(Number(body.dias_licencia));
      const activo = body.activo !== false;
      const nombre = String(body.nombre ?? '').trim().slice(0, 60);
      if (!Number.isFinite(precioUsd) || precioUsd < 0) return json({ error: 'precio_usd inválido.' }, 400, origin);

      const { data, error } = await stockdeskDb
        .from('planes')
        .update({
          ...(nombre ? { nombre } : {}),
          precio_usd: precioUsd,
          cupos_dispositivos: Number.isFinite(cupos) ? cupos : 1,
          dias_licencia: dias,
          activo,
        })
        .eq('code', code)
        .select('*')
        .single();
      if (error) return json({ error: error.message }, 400, origin);
      await logStockDeskEvent('admin_plan_usd_actualizado', { actor: auth.email, code, precio_usd: precioUsd, activo });
      return json({ ok: true, plan: data, overview: await loadOverview() }, 200, origin);
    }

    if (action === 'save_discount_event') {
      const id = body.id ? String(body.id).trim() : null;
      const titulo = String(body.titulo ?? '').trim().slice(0, 90);
      if (titulo.length < 2) return json({ error: 'El título del evento es obligatorio.' }, 400, origin);

      const rawSlug = String(body.slug ?? titulo)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);
      const slug = id && body.slug ? rawSlug : `${rawSlug || 'promo'}-${Math.random().toString(36).slice(2, 6)}`;

      const tipo = body.tipo_descuento === 'monto_cup' ? 'monto_cup' : 'porcentaje';
      const valor = Number(body.valor_descuento);
      if (!Number.isFinite(valor) || valor <= 0) return json({ error: 'El valor del descuento debe ser mayor a 0.' }, 400, origin);
      if (tipo === 'porcentaje' && valor > 95) return json({ error: 'El porcentaje máximo permitido es 95%.' }, 400, origin);

      const tema = ['naranja', 'esmeralda', 'dorado', 'oscuro', 'carmesi'].includes(String(body.banner_tema))
        ? String(body.banner_tema)
        : 'naranja';

      const familias = Array.isArray(body.aplica_familias) && body.aplica_familias.length > 0
        ? body.aplica_familias.map((f) => String(f)).filter((f) => ['esencial', 'profesional', 'negocio'].includes(f))
        : ['esencial', 'profesional', 'negocio'];
      const ALL_MODALITIES = ['mensual', 'trimestral', 'semestral', 'anual', 'vitalicia'];
      const modalidades = Array.isArray(body.aplica_modalidades) && body.aplica_modalidades.length > 0
        ? body.aplica_modalidades.map((m) => String(m)).filter((m) => ALL_MODALITIES.includes(m))
        : ALL_MODALITIES;
      const planCodes = Array.isArray(body.aplica_plan_codes)
        ? body.aplica_plan_codes.map((c) => String(c).trim()).filter(Boolean)
        : [];
      const cupon = body.codigo_cupon ? String(body.codigo_cupon).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24) : null;
      const limiteUsos = body.limite_usos !== null && body.limite_usos !== '' && Number(body.limite_usos) > 0
        ? Math.round(Number(body.limite_usos))
        : null;

      const payload = {
        ...(id ? {} : { slug }),
        titulo,
        subtitulo: String(body.subtitulo ?? '').trim().slice(0, 200),
        badge_texto: String(body.badge_texto ?? 'OFERTA').trim().slice(0, 32) || 'OFERTA',
        banner_tema: tema,
        tipo_descuento: tipo,
        valor_descuento: valor,
        aplica_familias: familias,
        aplica_modalidades: modalidades,
        aplica_plan_codes: planCodes,
        codigo_cupon: cupon || null,
        starts_at: body.starts_at ? String(body.starts_at) : null,
        ends_at: body.ends_at ? String(body.ends_at) : null,
        activo: body.activo !== false,
        prioridad: Math.round(Number(body.prioridad ?? 100)) || 100,
        mostrar_contador: body.mostrar_contador !== false,
        limite_usos: limiteUsos,
        actualizado_en: new Date().toISOString(),
      };

      const res = id
        ? await stockdeskDb.from('descuentos_eventos').update(payload).eq('id', id).select('*').single()
        : await stockdeskDb.from('descuentos_eventos').insert(payload).select('*').single();

      if (res.error) return json({ error: res.error.message }, 400, origin);
      await logStockDeskEvent(id ? 'admin_descuento_actualizado' : 'admin_descuento_creado', {
        actor: auth.email,
        titulo,
        tipo,
        valor,
        cupon: cupon || null,
      });
      return json({ ok: true, evento: res.data, overview: await loadOverview() }, 200, origin);
    }

    if (action === 'toggle_discount_event') {
      const id = String(body.id || '').trim();
      const activo = Boolean(body.activo);
      const { error } = await stockdeskDb
        .from('descuentos_eventos')
        .update({ activo, actualizado_en: new Date().toISOString() })
        .eq('id', id);
      if (error) return json({ error: error.message }, 400, origin);
      return json({ ok: true, overview: await loadOverview() }, 200, origin);
    }

    if (action === 'delete_discount_event') {
      const id = String(body.id || '').trim();
      const { error } = await stockdeskDb.from('descuentos_eventos').delete().eq('id', id);
      if (error) return json({ error: error.message }, 400, origin);
      await logStockDeskEvent('admin_descuento_eliminado', { actor: auth.email, id });
      return json({ ok: true, overview: await loadOverview() }, 200, origin);
    }

    if (action === 'emit_license') {
      const planCode = String(body.plan_code || 'profesional-v').trim();
      const pedidoId = body.pedido_id ? String(body.pedido_id).trim() : null;
      const cupos = body.cupos !== undefined && body.cupos !== null && body.cupos !== '' ? Math.round(Number(body.cupos)) : null;

      const { data, error } = await stockdeskDb.rpc('emitir_licencia', {
        p_plan: planCode,
        p_pedido: pedidoId,
        p_cupos: cupos,
      });
      if (error) return json({ error: error.message }, 400, origin);
      await logStockDeskEvent('admin_licencia_emitida_web', { actor: auth.email, planCode, pedidoId, codigo: data });
      return json({ ok: true, codigo: data, overview: await loadOverview() }, 200, origin);
    }

    if (action === 'update_order_status') {
      const id = String(body.id || '').trim();
      const estado = String(body.estado || '').trim();
      if (!['pendiente', 'pagado', 'cancelado', 'reembolsado'].includes(estado)) {
        return json({ error: 'Estado de pedido no permitido.' }, 400, origin);
      }
      const { error } = await stockdeskDb.from('pedidos').update({ estado }).eq('id', id);
      if (error) return json({ error: error.message }, 400, origin);
      await logStockDeskEvent('admin_pedido_estado', { actor: auth.email, id, estado });
      return json({ ok: true, overview: await loadOverview() }, 200, origin);
    }

    if (action === 'update_license_status') {
      const id = String(body.id || '').trim();
      const estado = String(body.estado || '').trim();
      if (!['emitida', 'activada', 'revocada', 'expirada'].includes(estado)) {
        return json({ error: 'Estado de licencia inválido.' }, 400, origin);
      }
      const { error } = await stockdeskDb.from('licencias').update({ estado }).eq('id', id);
      if (error) return json({ error: error.message }, 400, origin);
      await logStockDeskEvent('admin_licencia_estado', { actor: auth.email, id, estado });
      return json({ ok: true, overview: await loadOverview() }, 200, origin);
    }

    if (action === 'toggle_native_device') {
      const id = String(body.id || '').trim();
      const estado = String(body.estado || '').trim();
      if (!['aprobado', 'revocado', 'pendiente', 'rechazado'].includes(estado)) {
        return json({ error: 'Estado de dispositivo inválido.' }, 400, origin);
      }
      const { error } = await stockdeskDb.from('dispositivos').update({ estado }).eq('id', id);
      if (error) return json({ error: error.message }, 400, origin);
      return json({ ok: true, overview: await loadOverview() }, 200, origin);
    }

    if (action === 'inspect_pos_snapshot') {
      const uid = String(body.user_id || '').trim();
      if (!uid) return json({ error: 'Falta user_id.' }, 400, origin);
      const { data, error } = await stockdeskDb.from('pos_snapshots').select('*').eq('user_id', uid).maybeSingle();
      if (error || !data) return json({ error: 'Snapshot POS no encontrado.' }, 404, origin);
      return json({ ok: true, isolated: true, snapshot: data }, 200, origin);
    }

    if (action === 'import_app_payload') {
      const kind = String(body.kind || 'pos_snapshot').trim();
      const payload = body.payload as Record<string, unknown> | undefined;
      if (!payload || typeof payload !== 'object') {
        return json({ error: 'Carga JSON vacía o inválida.' }, 400, origin);
      }

      if (kind === 'pos_snapshot') {
        const targetUid = String(body.user_id || payload.user_id || '').trim();
        if (!targetUid) return json({ error: 'Indica el user_id dueño del negocio para cargar el respaldo POS.' }, 400, origin);
        const dataJson =
          payload.data_json && typeof payload.data_json === 'object'
            ? (payload.data_json as Record<string, unknown>)
            : payload;
        const bizName = String(body.business_name || payload.business_name || 'Negocio Importado').trim().slice(0, 120);

        const { error } = await stockdeskDb.from('pos_snapshots').upsert({
          user_id: targetUid,
          business_name: bizName,
          app_version: String(payload.app_version || '2026.4.1'),
          data_json: dataJson,
          last_actor_device: `Admin Import (${auth.email})`,
          updated_at: new Date().toISOString(),
        });
        if (error) return json({ error: error.message }, 400, origin);
        await logStockDeskEvent('admin_import_pos_snapshot', { actor: auth.email, user_id: targetUid, bizName });
        return json({ ok: true, message: `Snapshot de «${bizName}» cargado en StockDesk DB (aislado).`, overview: await loadOverview() }, 200, origin);
      }

      if (kind === 'external_order') {
        const plan = String(payload.plan_code || 'profesional-v').trim();
        const nombre = String(payload.nombre || '').trim().slice(0, 120);
        const contacto = String(payload.contacto || '').trim().slice(0, 160);
        if (nombre.length < 2 || contacto.length < 5) {
          return json({ error: 'El pedido importado requiere nombre y contacto válidos.' }, 400, origin);
        }
        const { data, error } = await stockdeskDb
          .from('pedidos')
          .insert({
            plan_code: plan,
            nombre,
            negocio: payload.negocio ? String(payload.negocio).slice(0, 120) : null,
            contacto,
            pais: String(payload.pais || 'Cuba').slice(0, 60),
            metodo_pago: ['transfermovil', 'enzona', 'usdt', 'otro'].includes(String(payload.metodo_pago))
              ? String(payload.metodo_pago)
              : 'transfermovil',
            referencia: payload.referencia ? String(payload.referencia).slice(0, 200) : null,
            monto_cup: payload.monto_cup ? Number(payload.monto_cup) : null,
            estado: 'pendiente',
            origen: 'admin-import',
          })
          .select('*')
          .single();
        if (error) return json({ error: error.message }, 400, origin);
        await logStockDeskEvent('admin_import_pedido', { actor: auth.email, pedido_id: data.id });
        return json({ ok: true, message: 'Pedido cargado directamente en StockDesk DB.', overview: await loadOverview() }, 200, origin);
      }

      return json({ error: `Tipo de importación desconocido: ${kind}` }, 400, origin);
    }

    return json({ error: `Acción no soportada: ${action}` }, 400, origin);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Error en puente StockDesk.' }, 500, origin);
  }
});
