// Bot @StudioLexairAgent_Bot: centro de mando (administrador) y atención pública.
// Recibe updates por webhook. Cada petición se valida con el secreto de cabecera que Telegram envía
// (X-Telegram-Bot-Api-Secret-Token). Los secretos viven en los secretos de la función, nunca en el repositorio.
// Los comandos administrativos solo responden al chat de TELEGRAM_ADMIN_CHAT_ID.

const TG = Deno.env.get('TELEGRAM_AGENT_TOKEN') ?? '';
const WH_SECRET = Deno.env.get('TELEGRAM_WEBHOOK_SECRET') ?? '';
const ADMIN_CHAT = Number(Deno.env.get('TELEGRAM_ADMIN_CHAT_ID') ?? '0');
const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const SITE = 'https://studiolexair.ddns.net';
const WA_LINK = 'https://wa.me/5352678747';
const RATE_MIN = 100;
const RATE_MAX = 5000;
const PRICE_MIN = 1000;
const PRICE_MAX = 200000;
const RATE_PRESETS = [320, 330, 340, 350];
const PLAN_BY_NUMBER: Record<string, string> = { '1': 'basica', '2': 'avanzada', '3': 'bots', '4': 'sistema' };
const PLAN_LABEL: Record<string, string> = { basica: 'Web Básica', avanzada: 'Web Avanzada', bots: 'Web con Bots', sistema: 'Web + Sistema y Base de Datos' };

// ---------- utilidades ----------

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function fmtCup(n: number): string {
  return `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} CUP`;
}

/** Un entero dentro de [min, max], o null. Acepta «330», «330 CUP», «1.250». */
export function parseIntIn(text: string, min: number, max: number): number | null {
  const clean = text.replace(/CUP/i, '').replace(/\./g, '').replace(/,/g, '').trim();
  if (!/^\d{1,9}$/.test(clean)) return null;
  const n = Number(clean);
  return n >= min && n <= max ? n : null;
}

export function isFolio(s: string): boolean {
  return /^COT-[A-Z0-9]{4}$/.test(s);
}

export function isLexCode(s: string): boolean {
  return /^LEX-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(s);
}

export function slugify(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'negocio';
}

function randomSuffix(n = 4): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

// ---------- Telegram ----------

type Btn = { text: string; callback_data?: string; url?: string };
type Kb = Btn[][];

async function tg(method: string, body: Record<string, unknown>): Promise<{ ok: boolean; result?: unknown; description?: string }> {
  const r = await fetch(`https://api.telegram.org/bot${TG}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return r.json().catch(() => ({ ok: false }));
}

function send(chatId: number, text: string, kb?: Kb) {
  return tg('sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: kb ? { inline_keyboard: kb } : undefined,
  });
}

function answer(callbackId: string, text = '') {
  return tg('answerCallbackQuery', { callback_query_id: callbackId, text, show_alert: false });
}

// ---------- base de datos (clave de servicio, solo en el servidor) ----------

async function db(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<any> {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, {
    method: init.method ?? 'GET',
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      'Content-Type': 'application/json',
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!r.ok) throw new Error(`db ${r.status} ${path.split('?')[0]}`);
  const txt = await r.text();
  return txt ? JSON.parse(txt) : null;
}

async function getState(chatId: number): Promise<{ action: string; payload: Record<string, unknown> } | null> {
  const rows = await db(`web_bot_state?chat_id=eq.${chatId}&expires_at=gt.${new Date().toISOString()}&select=action,payload`);
  return rows?.[0] ?? null;
}

async function setState(chatId: number, action: string, payload: Record<string, unknown> = {}) {
  await db('web_bot_state?on_conflict=chat_id', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: { chat_id: chatId, action, payload, expires_at: new Date(Date.now() + 10 * 60_000).toISOString(), updated_at: new Date().toISOString() },
  });
}

async function clearState(chatId: number) {
  await db(`web_bot_state?chat_id=eq.${chatId}`, { method: 'DELETE', prefer: 'return=minimal' });
}

async function audit(chatId: number, action: string, detail: string) {
  await db('web_bot_audit', { method: 'POST', prefer: 'return=minimal', body: { chat_id: chatId, action, detail: detail.slice(0, 300) } });
}

// ---------- menús ----------

const ADMIN_MENU: Kb = [
  [{ text: '📊 Resumen de Ventas', callback_data: 'adm:resumen' }, { text: '💵 Configurar Tasa', callback_data: 'adm:tasa' }],
  [{ text: '💰 Modificar Precios', callback_data: 'adm:precios' }, { text: '⚡ Crear Propuesta', callback_data: 'adm:propuesta' }],
  [{ text: '🤝 Embajadores', callback_data: 'adm:embajadores' }, { text: '📢 Gestor de Canal', callback_data: 'adm:canal' }],
];

const PUBLIC_MENU: Kb = [
  [{ text: '🔍 Estado de mi Proyecto LEX', callback_data: 'pub:lex' }],
  [{ text: '📋 Consultar Cotización COT', callback_data: 'pub:cot' }],
  [{ text: '💰 Planes y Cuotas', callback_data: 'pub:planes' }, { text: '📲 Contactar a Yolexis', url: WA_LINK }],
];

function adminHelp(chatId: number) {
  return send(chatId,
    '<b>Centro de mando · StudioLexair</b>\n' +
    'Elige una acción. También puedes escribir:\n' +
    '/tasa 330 · /precio · /fase LEX-XXXX-XXXX 2 60\n' +
    '/propuesta Nombre del negocio 2 · /resumen',
    ADMIN_MENU);
}

function publicHelp(chatId: number) {
  return send(chatId,
    '<b>Studio Lexair</b>\nDesarrollo de webs, catálogos y sistemas para tu negocio.\nElige una opción:',
    PUBLIC_MENU);
}

// ---------- acciones administrativas ----------

async function currentRate(): Promise<number | null> {
  const rows = await db('web_site_settings?key=eq.usd_reference_cup&select=value');
  const v = rows?.[0]?.value;
  return typeof v === 'number' ? v : null;
}

async function showTasa(chatId: number) {
  const rate = await currentRate();
  const kb: Kb = [
    RATE_PRESETS.map((n) => ({ text: fmtCup(n), callback_data: `tasa:set:${n}` })),
    [{ text: '✏️ Escribir Valor Personalizado', callback_data: 'tasa:custom' }],
    [{ text: 'Volver al menú', callback_data: 'adm:help' }],
  ];
  return send(chatId, `<b>Tasa de referencia</b>\nActual: 1 USD = ${rate ? fmtCup(rate) : 'sin definir'}\nToca un valor o escribe otro (entre ${RATE_MIN} y ${RATE_MAX}).`, kb);
}

async function setRate(chatId: number, n: number) {
  await db('web_site_settings?on_conflict=key', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: { key: 'usd_reference_cup', value: n, updated_at: new Date().toISOString() },
  });
  await clearState(chatId);
  await audit(chatId, 'tasa', String(n));
  return send(chatId, `Tasa actualizada: 1 USD = ${fmtCup(n)}. La web la muestra en vivo.`, [[{ text: 'Volver al menú', callback_data: 'adm:help' }]]);
}

async function showPlanPicker(chatId: number) {
  const plans: Array<{ code: string; name: string; price_cup: number }> = await db('web_plans?active=eq.true&order=position.asc&select=code,name,price_cup');
  const kb: Kb = plans.map((p) => [{ text: `${p.name} · ${fmtCup(p.price_cup)}`, callback_data: `precio:pick:${p.code}` }]);
  kb.push([{ text: 'Volver al menú', callback_data: 'adm:help' }]);
  return send(chatId, '<b>Modificar precio</b>\nElige el plan. Después escribe el nuevo precio en CUP.', kb);
}

async function pickPlanPrice(chatId: number, code: string) {
  if (!PLAN_LABEL[code]) return send(chatId, 'Plan no válido.');
  await setState(chatId, 'precio_valor', { code });
  return send(chatId, `Escribe el nuevo precio de <b>${esc(PLAN_LABEL[code])}</b> en CUP (entre ${fmtCup(PRICE_MIN)} y ${fmtCup(PRICE_MAX)}).`);
}

async function setPrice(chatId: number, code: string, n: number) {
  await db(`web_plans?code=eq.${encodeURIComponent(code)}`, {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: { price_cup: n, updated_at: new Date().toISOString() },
  });
  await clearState(chatId);
  await audit(chatId, 'precio', `${code}=${n}`);
  return send(chatId,
    `Precio de <b>${esc(PLAN_LABEL[code])}</b> guardado: ${fmtCup(n)}.\n` +
    '<i>Aviso: la web también usa las cifras de src/data/pricing.ts y de quote_terms(). Hay que alinearlas o el precio no coincidirá en todas partes.</i>',
    [[{ text: 'Volver al menú', callback_data: 'adm:help' }]]);
}

async function summary(chatId: number) {
  const start = new Date(); start.setUTCHours(0, 0, 0, 0);
  const orders: Array<{ total_cup: number; status: string }> = await db(`web_orders?created_at=gte.${start.toISOString()}&select=total_cup,status`);
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const quotes: Array<{ id: string }> = await db(`web_quotes?created_at=gte.${weekAgo}&select=id`);
  const total = orders.reduce((s, o) => s + (o.total_cup || 0), 0);
  return send(chatId,
    '<b>Resumen</b>\n' +
    `Pedidos hoy: ${orders.length} · Total: ${fmtCup(total)}\n` +
    `Cotizaciones últimos 7 días: ${quotes.length}`,
    [[{ text: 'Volver al menú', callback_data: 'adm:help' }]]);
}

async function setPhase(chatId: number, args: string[]) {
  const [code, phaseRaw, pctRaw] = args;
  const code2 = (code ?? '').toUpperCase();
  const phase = Number(phaseRaw), pct = Number(pctRaw);
  if (!isLexCode(code2) || !Number.isInteger(phase) || phase < 1 || phase > 4 || !Number.isInteger(pct) || pct < 0 || pct > 100) {
    return send(chatId, 'Uso: <code>/fase LEX-XXXX-XXXX 1-4 0-100</code>\nEjemplo: <code>/fase LEX-AB12-CD34 2 60</code>');
  }
  const rows: unknown[] = await db(`web_collaborator_links?invite_code=eq.${code2}&select=id`);
  if (!rows.length) return send(chatId, `No encuentro el proyecto ${esc(code2)}.`);
  await db(`web_collaborator_links?invite_code=eq.${code2}`, {
    method: 'PATCH', prefer: 'return=minimal',
    body: { project_phase: phase, progress_percent: pct, updated_at: new Date().toISOString() },
  });
  await audit(chatId, 'fase', `${code2} fase=${phase} progreso=${pct}`);
  return send(chatId, `Proyecto ${esc(code2)} actualizado: fase ${phase} de 4, progreso ${pct}%.`);
}

async function createProposal(chatId: number, args: string[]) {
  if (args.length < 2) return send(chatId, 'Uso: <code>/propuesta Nombre del negocio 1-4</code>');
  const last = args[args.length - 1];
  const planCode = PLAN_BY_NUMBER[last] ?? (PLAN_LABEL[last] ? last : null);
  if (!planCode) return send(chatId, 'El último dato debe ser el plan: 1, 2, 3 o 4.');
  const name = args.slice(0, -1).join(' ').slice(0, 80).trim();
  if (name.length < 2) return send(chatId, 'Escribe el nombre del negocio.');
  const slug = `${slugify(name)}-${randomSuffix()}`;
  await db('web_custom_proposals', {
    method: 'POST', prefer: 'return=minimal',
    body: { slug, business_name: name, business_category: 'General', custom_message: '', recommended_plan_slug: planCode },
  });
  await audit(chatId, 'propuesta', `${slug} plan=${planCode}`);
  const link = `${SITE}/para/${slug}`;
  const msg = `Hola, te preparé una propuesta para ${name}: ${link}`;
  return send(chatId,
    `<b>Propuesta creada</b>\n${esc(link)}\n\nTexto para WhatsApp:\n<code>${esc(msg)}</code>`,
    [[{ text: 'Abrir propuesta', url: link }], [{ text: 'Volver al menú', callback_data: 'adm:help' }]]);
}

async function embajadoresCount(chatId: number) {
  const rows: Array<{ status: string }> = await db('web_ambassadors?select=status');
  const by: Record<string, number> = {};
  for (const r of rows) by[r.status] = (by[r.status] ?? 0) + 1;
  const lines = Object.entries(by).map(([k, v]) => `${k}: ${v}`).join('\n') || 'Sin embajadores todavía.';
  return send(chatId, `<b>Embajadores</b>\n${esc(lines)}`, [[{ text: 'Volver al menú', callback_data: 'adm:help' }]]);
}

// ---------- atención pública ----------

async function plansList(chatId: number) {
  const plans: Array<{ name: string; price_cup: number }> = await db('web_plans?active=eq.true&order=position.asc&select=name,price_cup');
  const lines = plans.map((p) => `• ${esc(p.name)}: ${fmtCup(p.price_cup)}`).join('\n');
  return send(chatId, `<b>Planes</b>\n${lines}\n\nLa cuota de renovación depende del plan y del periodo. Yolexis te la confirma por WhatsApp.`, PUBLIC_MENU);
}

async function publicLex(chatId: number, code: string) {
  if (!isLexCode(code)) return send(chatId, 'El código tiene el formato LEX-XXXX-XXXX. Revísalo e inténtalo de nuevo.');
  const rows: Array<{ business_name: string; project_phase: number; progress_percent: number; payment_status: string }> =
    await db(`web_collaborator_links?invite_code=eq.${code}&select=business_name,project_phase,progress_percent,payment_status`);
  await clearState(chatId);
  if (!rows.length) return send(chatId, 'No encontré ese proyecto. Si el código es correcto, escribe a Yolexis por WhatsApp.', PUBLIC_MENU);
  const r = rows[0];
  return send(chatId, `<b>${esc(r.business_name)}</b>\nFase ${r.project_phase} de 4 · Progreso ${r.progress_percent}%`, PUBLIC_MENU);
}

function countdown(expires: string): string {
  const ms = new Date(expires).getTime() - Date.now();
  if (ms <= 0) return 'vencida';
  const h = Math.floor(ms / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000);
  return `vence en ${h} h ${String(m).padStart(2, '0')} min`;
}

async function publicCot(chatId: number, folio: string) {
  const f = folio.toUpperCase();
  if (!isFolio(f)) return send(chatId, 'El folio tiene el formato COT-XXXX. Revísalo e inténtalo de nuevo.');
  const rows: Array<{ plan_name: string; total_cup: number; expires_at: string }> =
    await db(`web_quotes?folio=eq.${f}&select=plan_name,total_cup,expires_at`);
  await clearState(chatId);
  if (!rows.length) return send(chatId, 'No encontré esa cotización.', PUBLIC_MENU);
  const q = rows[0];
  return send(chatId, `<b>Cotización ${f}</b>\n${esc(q.plan_name)} · ${fmtCup(q.total_cup)}\n${countdown(q.expires_at)}`, PUBLIC_MENU);
}

// ---------- enrutamiento ----------

async function handleCallback(cb: any) {
  const chatId: number = cb.message?.chat?.id;
  const data: string = cb.data ?? '';
  const isAdminAction = data.startsWith('adm:') || data.startsWith('tasa:') || data.startsWith('precio:');
  if (isAdminAction && chatId !== ADMIN_CHAT) {
    return answer(cb.id, 'Opción no disponible.');
  }
  await answer(cb.id);
  const [scope, action, arg] = data.split(':');
  if (scope === 'adm') {
    if (action === 'help') return adminHelp(chatId);
    if (action === 'resumen') return summary(chatId);
    if (action === 'tasa') return showTasa(chatId);
    if (action === 'precios') return showPlanPicker(chatId);
    if (action === 'propuesta') return send(chatId, 'Escribe: <code>/propuesta Nombre del negocio 2</code> (1 a 4 es el plan).');
    if (action === 'embajadores') return embajadoresCount(chatId);
    if (action === 'canal') return send(chatId, 'El publicador y la moderación del grupo se activan en la siguiente fase. Requiere que el bot sea administrador del grupo.', [[{ text: 'Volver al menú', callback_data: 'adm:help' }]]);
  }
  if (scope === 'tasa') {
    if (action === 'set') return setRate(chatId, Number(arg));
    if (action === 'custom') { await setState(chatId, 'tasa_custom'); return send(chatId, `Escribe el valor en CUP (entre ${RATE_MIN} y ${RATE_MAX}).`); }
  }
  if (scope === 'precio' && action === 'pick') return pickPlanPrice(chatId, arg);
  if (scope === 'pub') {
    if (action === 'lex') { await setState(chatId, 'pub_lex'); return send(chatId, 'Escribe tu código de proyecto (LEX-XXXX-XXXX).'); }
    if (action === 'cot') { await setState(chatId, 'pub_cot'); return send(chatId, 'Escribe el folio de tu cotización (COT-XXXX).'); }
    if (action === 'planes') return plansList(chatId);
    if (action === 'menu') return publicHelp(chatId);
  }
  return null;
}

async function handleMessage(msg: any) {
  if (msg.chat?.type !== 'private') return; // los grupos los gestiona el moderador (fase siguiente)
  const chatId: number = msg.chat.id;
  const text: string = (msg.text ?? '').trim();
  if (!text) return;
  const isAdmin = chatId === ADMIN_CHAT;

  if (text.startsWith('/')) {
    const [rawCmd, ...args] = text.split(/\s+/);
    const cmd = rawCmd.split('@')[0].toLowerCase();
    if (cmd === '/start' || cmd === '/help' || cmd === '/menu') {
      await clearState(chatId);
      return isAdmin ? adminHelp(chatId) : publicHelp(chatId);
    }
    if (!isAdmin) return publicHelp(chatId);
    if (cmd === '/tasa') {
      if (args.length) { const n = parseIntIn(args.join(' '), RATE_MIN, RATE_MAX); return n ? setRate(chatId, n) : send(chatId, `Usa un valor entre ${RATE_MIN} y ${RATE_MAX}.`); }
      return showTasa(chatId);
    }
    if (cmd === '/precio') return showPlanPicker(chatId);
    if (cmd === '/fase') return setPhase(chatId, args);
    if (cmd === '/propuesta') return createProposal(chatId, args);
    if (cmd === '/resumen') return summary(chatId);
    return adminHelp(chatId);
  }

  const state = await getState(chatId);
  if (isAdmin && state) {
    if (state.action === 'tasa_custom') {
      const n = parseIntIn(text, RATE_MIN, RATE_MAX);
      return n ? setRate(chatId, n) : send(chatId, `Escribe solo el número, entre ${RATE_MIN} y ${RATE_MAX}.`);
    }
    if (state.action === 'precio_valor') {
      const n = parseIntIn(text, PRICE_MIN, PRICE_MAX);
      const code = String(state.payload.code ?? '');
      return n ? setPrice(chatId, code, n) : send(chatId, `Escribe solo el número, entre ${fmtCup(PRICE_MIN)} y ${fmtCup(PRICE_MAX)}.`);
    }
  }
  if (state?.action === 'pub_lex') return publicLex(chatId, text.toUpperCase());
  if (state?.action === 'pub_cot') return publicCot(chatId, text);
  return isAdmin ? adminHelp(chatId) : publicHelp(chatId);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const sent = req.headers.get('x-telegram-bot-api-secret-token') ?? '';
  if (!WH_SECRET || sent.length !== WH_SECRET.length || sent !== WH_SECRET) {
    return new Response('forbidden', { status: 403 });
  }
  let update: any;
  try { update = await req.json(); } catch { return new Response('bad request', { status: 400 }); }
  try {
    if (update.callback_query) await handleCallback(update.callback_query);
    else if (update.message) await handleMessage(update.message);
  } catch (e) {
    console.error('telegram-agent', (e as Error).message);
  }
  // Siempre 200 tras validar el secreto: evita reintentos en cascada de Telegram.
  return new Response('ok', { status: 200 });
});
