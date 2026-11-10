// Función telegram-agent: dos bots, un planificador y el moderador del grupo.
//  - @StudioLexairAgent_Bot (?bot=agente, por defecto): centro de mando, atención pública y moderación del grupo.
//  - @StudioLexair_Bot (?bot=pedidos): tarjetas de alerta con botones (pedidos, cotizaciones, prospectos).
//  - ?op=notify y ?op=tick: llamadas internas desde triggers y pg_cron, protegidas por x-internal-secret.
// Cada webhook se valida con su secreto de cabecera. Los tokens viven en los secretos de la función y en Vault.

const TG = Deno.env.get('TELEGRAM_AGENT_TOKEN') ?? '';
const WH_SECRET = Deno.env.get('TELEGRAM_WEBHOOK_SECRET') ?? '';
const ORDER_TG = Deno.env.get('TELEGRAM_ORDER_TOKEN') ?? '';
const ORDER_WH_SECRET = Deno.env.get('TELEGRAM_ORDER_WEBHOOK_SECRET') ?? '';
const INTERNAL_SECRET = Deno.env.get('TELEGRAM_INTERNAL_SECRET') ?? '';
const GROUP_ID = Number(Deno.env.get('TELEGRAM_GROUP_ID') ?? '0');
const ADMIN_CHAT = Number(Deno.env.get('TELEGRAM_ADMIN_CHAT_ID') ?? '0');
const ALERT_CHATS = (Deno.env.get('TELEGRAM_ALERT_CHAT_IDS') ?? String(ADMIN_CHAT))
  .split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n !== 0);
const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const SITE = 'https://studiolexair.ddns.net';
const FLOOD_WINDOW_MS = 5_000;
const FLOOD_MAX = 3;            // más de 3 mensajes en 5 s -> restricción
const LINK_WARN_LIMIT = 3;      // avisos en 24 h antes de restringir 24 h
const ALLOWED_LINKS = [
  'studiolexair.ddns.net', 'studiolexair-web.vercel.app', 't.me/studiolxair', 'telegram.me/studiolxair',
  'wa.me/', 'lexiai-web-studio.vercel.app', 'stockdesk-lexair.vercel.app', 'stockdesk-app-lexair.vercel.app',
  'forgeapk.vercel.app', 'getcataloga.vercel.app', 'carimarshow.vercel.app', 'github.com/studiolexair',
];
const BAD_WORDS = ['puta', 'puto', 'putas', 'putos', 'mierda', 'pendejo', 'pendeja', 'pendejos', 'pendejas',
  'cabron', 'cabrona', 'cabrones', 'idiota', 'idiotas', 'imbecil', 'imbeciles', 'estupido', 'estupida',
  'maldito', 'maldita', 'carajo', 'gilipollas', 'zorra', 'capullo', 'hdp', 'mrd'];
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

/** Folio real de cotización: COT-AAAA-XXXXXX (sin 0, O, 1, I, L). */
export function isFolio(s: string): boolean {
  return /^COT-[0-9]{4}-[A-HJ-NP-Z2-9]{6}$/.test(s);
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

type TgResp = { ok: boolean; result?: any; description?: string };

async function tgWith(token: string, method: string, body: Record<string, unknown>): Promise<TgResp> {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return r.json().catch(() => ({ ok: false }));
}

/** Llamadas con @StudioLexairAgent_Bot (centro de mando y grupo). */
function tg(method: string, body: Record<string, unknown>): Promise<TgResp> {
  return tgWith(TG, method, body);
}

/** Llamadas con @StudioLexair_Bot (tarjetas de pedidos y alertas). */
function tgOrder(method: string, body: Record<string, unknown>): Promise<TgResp> {
  return tgWith(ORDER_TG, method, body);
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
  [{ text: '🤝 Embajadores', callback_data: 'adm:embajadores' }, { text: '📢 Gestor del Grupo', callback_data: 'adm:canal' }],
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
  if (!isFolio(f)) return send(chatId, 'El folio tiene el formato COT-AAAA-XXXXXX. Revísalo e inténtalo de nuevo.');
  const rows: Array<{ plan_name: string; total_cup: number; expires_at: string }> =
    await db(`web_quotes?folio=eq.${f}&select=plan_name,total_cup,expires_at`);
  await clearState(chatId);
  if (!rows.length) return send(chatId, 'No encontré esa cotización.', PUBLIC_MENU);
  const q = rows[0];
  return send(chatId, `<b>Cotización ${f}</b>\n${esc(q.plan_name)} · ${fmtCup(q.total_cup)}\n${countdown(q.expires_at)}`, PUBLIC_MENU);
}

// ---------- enrutamiento ----------
// ---------- enrutamiento ----------

async function handleCallback(cb: any) {
  const chatId: number = cb.message?.chat?.id;
  const data: string = cb.data ?? '';
  const isAdminAction = data.startsWith('adm:') || data.startsWith('tasa:') || data.startsWith('precio:');  // solo administrador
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
    if (action === 'canal') return groupHelp(chatId);
  }
  if (scope === 'tasa') {
    if (action === 'set') return setRate(chatId, Number(arg));
    if (action === 'custom') { await setState(chatId, 'tasa_custom'); return send(chatId, `Escribe el valor en CUP (entre ${RATE_MIN} y ${RATE_MAX}).`); }
  }
  if (scope === 'precio' && action === 'pick') return pickPlanPrice(chatId, arg);
  if (scope === 'pub') {
    if (action === 'lex') { await setState(chatId, 'pub_lex'); return send(chatId, 'Escribe tu código de proyecto (LEX-XXXX-XXXX).'); }
    if (action === 'cot') { await setState(chatId, 'pub_cot'); return send(chatId, 'Escribe el folio de tu cotización (COT-AAAA-XXXXXX).'); }
    if (action === 'planes') return plansList(chatId);
    if (action === 'menu') return publicHelp(chatId);
  }
  return null;
}

async function handleMessage(msg: any) {
  if (msg.chat?.type !== 'private') return; // los grupos los modera moderateGroupMessage()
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
    if (cmd === '/publicar_proyecto') return publishProject(chatId, args);
    if (cmd === '/programar') return scheduleAnnouncement(chatId, args.join(' '));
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

// ---------- grupo: ayuda, publicación y programados ----------

function groupHelp(chatId: number) {
  return send(chatId,
    '<b>Gestor del grupo · @StudioLxair</b>\n' +
    '/publicar_proyecto slug: publica un proyecto del portafolio con imagen y botón «Probar en vivo».\n' +
    '/programar minutos | texto | caducidad: anuncio programado. La caducidad (en minutos) es opcional y borra el mensaje después.\n\n' +
    'Moderación automática: malas palabras, enlaces no autorizados y más de 3 mensajes en 5 segundos.',
    [[{ text: 'Volver al menú', callback_data: 'adm:help' }]]);
}

function safeUrl(u: unknown): string | null {
  return typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u) ? u : null;
}

function projectCaption(p: any): string {
  const tags = (Array.isArray(p.tags) ? p.tags : []).slice(0, 6)
    .map((t: unknown) => '#' + String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, ''))
    .filter((t: string) => t.length > 1).join(' ');
  const title = esc(String(p.title ?? '').slice(0, 120));
  const category = p.category ? esc(String(p.category).slice(0, 60)) : '';
  const desc = esc(String(p.description ?? '').slice(0, 500));
  return [`<b>${title}</b>`, category, desc, tags ? esc(tags) : ''].filter(Boolean).join('\n').slice(0, 1000);
}

async function fetchPublishableProject(slug: string): Promise<any | null> {
  const rows: any[] = await db(`web_projects?slug=eq.${encodeURIComponent(slug)}&active=eq.true` +
    '&select=slug,title,description,category,tags,image_url,project_url,listed_in_directory,directory_consent_at');
  const p = rows?.[0] ?? null;
  if (!p || !p.listed_in_directory || !p.directory_consent_at) return null;
  return p;
}

async function publishProject(chatId: number, args: string[]) {
  const slug = (args[0] ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!slug) return send(chatId, 'Uso: <code>/publicar_proyecto slug-del-proyecto</code>');
  const p = await fetchPublishableProject(slug);
  if (!p) return send(chatId, `No puedo publicar <code>${esc(slug)}</code>: revisa que esté activo, que figure en el directorio y que tenga consentimiento del cliente.`);
  await db('web_bot_jobs', { method: 'POST', prefer: 'return=minimal', body: { kind: 'proyecto', payload: { slug }, send_at: new Date().toISOString() } });
  await audit(chatId, 'publicar_proyecto', slug);
  return send(chatId, `Publicación de <b>${esc(String(p.title).slice(0, 120))}</b> en cola. Sale en menos de un minuto.`, [[{ text: 'Volver al menú', callback_data: 'adm:help' }]]);
}

/** Envía el proyecto al grupo con imagen, categoría, hashtags y botón «Probar en vivo». Devuelve message_id. */
async function publishProjectNow(slug: string): Promise<number | null> {
  const p = await fetchPublishableProject(slug);
  if (!p) throw new Error('proyecto no publicable');
  const button: Kb = [[{ text: 'Probar en vivo', url: safeUrl(p.project_url) ?? `${SITE}/portafolio` }]];
  const caption = projectCaption(p);
  const img = safeUrl(p.image_url);
  const r = img
    ? await tg('sendPhoto', { chat_id: GROUP_ID, photo: img, caption, parse_mode: 'HTML', reply_markup: { inline_keyboard: button } })
    : await tg('sendMessage', { chat_id: GROUP_ID, text: caption, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: { inline_keyboard: button } });
  if (!r.ok) throw new Error(r.description ?? 'publish');
  return r.result?.message_id ?? null;
}

async function scheduleAnnouncement(chatId: number, raw: string) {
  const parts = raw.split('|').map((s) => s.trim());
  const mins = /^\d{1,5}$/.test(parts[0] ?? '') ? Number(parts[0]) : NaN;
  const body = parts[1] ?? '';
  const expire = parts[2] ? (/^\d{1,5}$/.test(parts[2]) ? Number(parts[2]) : NaN) : null;
  const ok = Number.isInteger(mins) && mins >= 0 && mins <= 10080 && body.length >= 1 && body.length <= 1000 &&
    (expire === null || (Number.isInteger(expire) && expire >= 1 && expire <= 10080));
  if (!ok) {
    return send(chatId, 'Uso: <code>/programar minutos | texto | caducidad</code>\nEjemplo: <code>/programar 30 | Hoy 20:00 hablamos de webs para negocios | 180</code>\nLa caducidad es opcional y va en minutos. El texto se publica tal cual.');
  }
  const sendAt = new Date(Date.now() + mins * 60_000);
  const deleteAt = expire === null ? null : new Date(sendAt.getTime() + expire * 60_000).toISOString();
  await db('web_bot_jobs', { method: 'POST', prefer: 'return=minimal', body: { kind: 'anuncio', body, send_at: sendAt.toISOString(), delete_at: deleteAt } });
  await audit(chatId, 'programar', `${mins} min${expire === null ? '' : ` caduca ${expire} min`}`);
  return send(chatId,
    `Anuncio programado para dentro de ${mins} min${expire === null ? '' : `, y se borra ${expire} min después de publicarse`}.`,
    [[{ text: 'Volver al menú', callback_data: 'adm:help' }]]);
}

// ---------- tarjetas de alerta (@StudioLexair_Bot) ----------

type Card = { text: string; kb: Kb };

function waUrl(phone: unknown): string | null {
  const digits = String(phone ?? '').replace(/\D/g, '');
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}

function buttonRows(...rows: Array<Array<Btn | null>>): Kb {
  return rows.map((r) => r.filter((b): b is Btn => b !== null)).filter((r) => r.length > 0);
}

function countdownLine(expires: unknown): string {
  return expires ? countdown(String(expires)) : '';
}

async function buildOrderCard(id: string): Promise<Card | null> {
  const rows: any[] = await db(`web_orders?id=eq.${id}&select=order_number,client_name,client_phone,municipality,zone,reference,items,fee_cup,total_cup,status`);
  const o = rows?.[0];
  if (!o) return null;
  const items: any[] = Array.isArray(o.items) ? o.items : [];
  const lines = items.slice(0, 12)
    .map((it) => `• ${esc(String(it?.name ?? it?.label ?? it?.title ?? 'Artículo').slice(0, 80))} x${Number(it?.qty ?? it?.quantity ?? 1)}`)
    .join('\n');
  const text = [
    `<b>Nuevo pedido ${esc(String(o.order_number))}</b>`,
    `Cliente: ${esc(String(o.client_name ?? ''))} · ${esc(String(o.client_phone ?? ''))}`,
    `Zona: ${esc([o.municipality, o.zone].filter(Boolean).join(' · ') || 'sin indicar')}`,
    o.reference ? `Referencia: ${esc(String(o.reference).slice(0, 200))}` : '',
    lines,
    `Total: ${fmtCup(Number(o.total_cup ?? 0))} (envío ${fmtCup(Number(o.fee_cup ?? 0))})`,
    `Estado: ${esc(String(o.status))}`,
  ].filter(Boolean).join('\n');
  const wa = waUrl(o.client_phone);
  return {
    text,
    kb: buttonRows(
      [wa ? { text: 'WhatsApp al cliente', url: wa } : null],
      [{ text: 'Confirmar', callback_data: `o:c:${id}` }, { text: 'Descartar', callback_data: `o:x:${id}` }],
    ),
  };
}

async function buildQuoteCard(id: string): Promise<Card | null> {
  const rows: any[] = await db(`web_quotes?id=eq.${id}&select=folio,client_name,client_phone,plan_name,payment_mode,cycle,total_cup,first_payment_cup,periodic_cup,referred_by_slug,expires_at`);
  const q = rows?.[0];
  if (!q) return null;
  const mode = q.payment_mode === 'cuotas' ? `Cuotas (${q.cycle ?? 'periodo'})` : 'Pago único';
  const text = [
    `<b>Nueva cotización ${esc(String(q.folio))}</b>`,
    `Cliente: ${esc(String(q.client_name ?? ''))} · ${esc(String(q.client_phone ?? ''))}`,
    `${esc(String(q.plan_name ?? ''))} · ${mode}`,
    `Total: ${fmtCup(Number(q.total_cup ?? 0))}`,
    q.first_payment_cup != null ? `Pago inicial: ${fmtCup(Number(q.first_payment_cup))}` : '',
    q.periodic_cup != null ? `Cuota periódica: ${fmtCup(Number(q.periodic_cup))}` : '',
    q.referred_by_slug ? `Referido por: ${esc(String(q.referred_by_slug))}` : '',
    countdownLine(q.expires_at) ? esc(countdownLine(q.expires_at)) : '',
  ].filter(Boolean).join('\n');
  const wa = waUrl(q.client_phone);
  return {
    text,
    kb: buttonRows(
      [wa ? { text: 'WhatsApp al cliente', url: wa } : null],
      [{ text: 'Ver cotización', callback_data: `q:v:${id}` }, { text: 'Descartar', callback_data: `q:x:${id}` }],
    ),
  };
}

async function buildLeadCard(id: string): Promise<Card | null> {
  const rows: any[] = await db(`web_leads?id=eq.${id}&select=name,phone,email,business,source,plan_code,modules,message,ambassador_code,referred_by_slug`);
  const l = rows?.[0];
  if (!l) return null;
  const modules = Array.isArray(l.modules) ? l.modules.join(', ') : '';
  const text = [
    '<b>Nuevo prospecto</b>',
    `Nombre: ${esc(String(l.name ?? 'sin nombre'))} · ${esc(String(l.phone ?? 'sin teléfono'))}`,
    l.email ? `Correo: ${esc(String(l.email))}` : '',
    l.business ? `Negocio: ${esc(String(l.business))}` : '',
    `Origen: ${esc(String(l.source ?? 'web'))}${l.plan_code ? ` · Plan: ${esc(String(l.plan_code))}` : ''}`,
    modules ? `Módulos: ${esc(modules)}` : '',
    l.message ? `Mensaje: ${esc(String(l.message).slice(0, 300))}` : '',
    l.ambassador_code ? `Embajador: ${esc(String(l.ambassador_code))}` : '',
    l.referred_by_slug ? `Referido por: ${esc(String(l.referred_by_slug))}` : '',
  ].filter(Boolean).join('\n');
  const wa = waUrl(l.phone);
  return {
    text,
    kb: buttonRows(
      [wa ? { text: 'WhatsApp al cliente', url: wa } : null],
      [{ text: 'Descartar', callback_data: `l:x:${id}` }],
    ),
  };
}

/** Envía la tarjeta a los destinos de alerta (administración). Llamada desde los disparadores. */
async function notifyCard(kind: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const card = kind === 'pedido' ? await buildOrderCard(id)
    : kind === 'cotizacion' ? await buildQuoteCard(id)
    : kind === 'prospecto' ? await buildLeadCard(id)
    : null;
  if (!card) return;
  for (const chat of ALERT_CHATS) {
    await tgOrder('sendMessage', {
      chat_id: chat,
      text: card.text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      reply_markup: { inline_keyboard: card.kb },
    });
  }
}

async function handleOrderCallback(cb: any) {
  const answerOrder = (text: string) => tgOrder('answerCallbackQuery', { callback_query_id: cb.id, text });
  if (!ALERT_CHATS.includes(Number(cb.from?.id))) return answerOrder('No autorizado.');
  const chatId: number = cb.message?.chat?.id;
  const msgId: number | undefined = cb.message?.message_id;
  const m = String(cb.data ?? '').match(/^([olq]):([cxv]):([0-9a-f-]{36})$/i);
  if (!m) return answerOrder('Acción no válida.');
  const [, kind, act, id] = m;
  const removeButtons = () => (msgId
    ? tgOrder('editMessageReplyMarkup', { chat_id: chatId, message_id: msgId, reply_markup: { inline_keyboard: [] } })
    : null);
  if (kind === 'o' && act === 'c') {
    await db(`web_orders?id=eq.${id}&status=eq.nuevo`, { method: 'PATCH', prefer: 'return=minimal', body: { status: 'confirmado' } });
    await removeButtons();
    return answerOrder('Pedido confirmado.');
  }
  if (kind === 'o' && act === 'x') {
    await db(`web_orders?id=eq.${id}&status=in.(nuevo,confirmado)`, { method: 'PATCH', prefer: 'return=minimal', body: { status: 'cancelado' } });
    await removeButtons();
    return answerOrder('Pedido descartado.');
  }
  if (kind === 'q' && act === 'v') {
    await answerOrder('Cotización');
    const card = await buildQuoteCard(id);
    if (!card) return tgOrder('sendMessage', { chat_id: chatId, text: 'Esa cotización ya no existe.' });
    return tgOrder('sendMessage', { chat_id: chatId, text: card.text, parse_mode: 'HTML', reply_markup: { inline_keyboard: card.kb } });
  }
  if (act === 'x') {
    await removeButtons();
    return answerOrder('Descartado.');
  }
  return answerOrder('Acción no válida.');
}

// ---------- planificador (pg_cron cada minuto) ----------

async function markJob(id: number, status: 'enviado' | 'error', messageId: number | null = null, deleted = false) {
  const body: Record<string, unknown> = { status };
  if (messageId !== null) body.message_id = messageId;
  if (deleted) body.message_deleted = true;
  await db(`web_bot_jobs?id=eq.${id}`, { method: 'PATCH', prefer: 'return=minimal', body });
}

async function tick() {
  const now = new Date().toISOString();
  const due: any[] = await db(`web_bot_jobs?status=eq.pendiente&send_at=lte.${now}&select=id,kind,body,payload,message_id&order=send_at.asc&limit=20`);
  for (const job of due) {
    try {
      if (job.kind === 'anuncio') {
        const r = await tg('sendMessage', { chat_id: GROUP_ID, text: job.body, disable_web_page_preview: true });
        if (!r.ok) throw new Error(r.description ?? 'anuncio');
        await markJob(job.id, 'enviado', r.result?.message_id ?? null);
      } else if (job.kind === 'proyecto') {
        const msgId = await publishProjectNow(String(job.payload?.slug ?? ''));
        await markJob(job.id, 'enviado', msgId);
      } else if (job.kind === 'borrar') {
        await tg('deleteMessage', { chat_id: GROUP_ID, message_id: job.message_id });
        await markJob(job.id, 'enviado', null, true);
      }
    } catch (e) {
      console.error('tick job', job.id, (e as Error).message);
      await markJob(job.id, 'error').catch(() => undefined);
    }
  }
  // Borrado de anuncios temporales.
  const expired: any[] = await db(`web_bot_jobs?kind=eq.anuncio&message_deleted=eq.false&message_id=not.is.null&delete_at=lte.${now}&select=id,message_id&limit=50`);
  for (const e of expired) {
    await tg('deleteMessage', { chat_id: GROUP_ID, message_id: e.message_id });
    await db(`web_bot_jobs?id=eq.${e.id}`, { method: 'PATCH', prefer: 'return=minimal', body: { message_deleted: true } });
  }
  // Limpieza de eventos de moderación de más de una hora.
  await db(`web_group_events?created_at=lt.${new Date(Date.now() - 3_600_000).toISOString()}`, { method: 'DELETE', prefer: 'return=minimal' });
}

// ---------- moderación del grupo ----------

const groupStaffCache = new Map<number, boolean>();

async function isGroupStaff(userId: number): Promise<boolean> {
  if (userId === ADMIN_CHAT) return true;
  const cached = groupStaffCache.get(userId);
  if (cached !== undefined) return cached;
  const r = await tg('getChatMember', { chat_id: GROUP_ID, user_id: userId });
  const st = r.result?.status;
  const staff = st === 'administrator' || st === 'creator';
  groupStaffCache.set(userId, staff);
  return staff;
}

/** Normaliza para el filtro: minúsculas, sin acentos, leetspeak básico y letras repetidas colapsadas. */
export function normalizeForFilter(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[@4]/g, 'a').replace(/3/g, 'e').replace(/[1!]/g, 'i').replace(/0/g, 'o').replace(/[5$]/g, 's')
    .replace(/(.)\1{2,}/g, '$1')
    .replace(/[^a-z ]+/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

export function hasBadWord(text: string): boolean {
  const tokens = normalizeForFilter(text).split(' ');
  return tokens.some((t) => BAD_WORDS.includes(t));
}

function isAllowedLink(u: string): boolean {
  const norm = u.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '');
  return ALLOWED_LINKS.some((a) =>
    norm === a || norm.startsWith(`${a}/`) || norm.startsWith(`${a}?`) || (a.endsWith('/') && norm.startsWith(a)));
}

/** Enlaces del mensaje que no están en la lista permitida. */
export function forbiddenLinks(text: string, entities: any[] = []): string[] {
  const re = /(https?:\/\/[^\s<>()]+|www\.[^\s<>()]+|t\.me\/[^\s<>()]+|(?<![@\w.-])[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|cu|io|app|me|xyz|info|ru|tk|ml|ga|cf|gq|top|site|online|shop|store|link|click)(?:\/[^\s<>()]*)?)/gi;
  const found: string[] = [];
  for (const m of text.matchAll(re)) found.push(m[0]);
  for (const e of entities) if (e?.type === 'text_link' && typeof e.url === 'string') found.push(e.url);
  return found.filter((u) => !isAllowedLink(u));
}

const REASON_TEXT: Record<string, string> = {
  flood: 'enviar mensajes demasiado rápido',
  ofensa: 'lenguaje no permitido',
  enlace: 'un enlace no autorizado',
  reenvios: 'reenvíos repetidos',
};

async function punish(m: any, reason: string) {
  const uid = Number(m.from.id);
  await tg('deleteMessage', { chat_id: GROUP_ID, message_id: m.message_id });
  await db('web_bot_audit', { method: 'POST', prefer: 'return=minimal', body: { chat_id: uid, action: 'aviso_grupo', detail: reason } });
  const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const warns: any[] = await db(`web_bot_audit?chat_id=eq.${uid}&action=eq.aviso_grupo&created_at=gte.${since}&select=id`);
  const n = warns.length;
  const restrictSeconds = n >= LINK_WARN_LIMIT ? 86_400 : reason === 'flood' ? 600 : 0;
  if (restrictSeconds) {
    await tg('restrictChatMember', {
      chat_id: GROUP_ID,
      user_id: uid,
      permissions: { can_send_messages: false },
      until_date: Math.floor(Date.now() / 1000) + restrictSeconds,
    });
  }
  const name = esc(String(m.from.first_name ?? 'Miembro').slice(0, 40));
  const extra = restrictSeconds === 86_400 ? ' Quedas restringido 24 horas.' : restrictSeconds ? ' Quedas en pausa 10 minutos.' : '';
  const warn = await tg('sendMessage', {
    chat_id: GROUP_ID,
    text: `<a href="tg://user?id=${uid}">${name}</a>: se eliminó tu mensaje por ${REASON_TEXT[reason]}.${extra} Aviso ${n} de ${LINK_WARN_LIMIT}.`,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  });
  if (warn.ok && warn.result?.message_id) {
    // El aviso se borra solo a los 30 segundos para no ensuciar el grupo.
    await db('web_bot_jobs', { method: 'POST', prefer: 'return=minimal', body: {
      kind: 'borrar', message_id: warn.result.message_id, send_at: new Date(Date.now() + 30_000).toISOString(),
    } });
  }
}

async function moderateGroupMessage(m: any) {
  if (!m.from || m.from.is_bot) return;
  const uid = Number(m.from.id);
  if (await isGroupStaff(uid)) return;
  const isFwd = Boolean(m.forward_date || m.forward_origin);
  await db('web_group_events', { method: 'POST', prefer: 'return=minimal', body: { user_id: uid, kind: isFwd ? 'fwd' : 'msg' } });
  const text = String(m.text ?? m.caption ?? '');
  if (!isFwd) {
    const since = new Date(Date.now() - FLOOD_WINDOW_MS).toISOString();
    const recent: any[] = await db(`web_group_events?user_id=eq.${uid}&kind=eq.msg&created_at=gte.${since}&select=id`);
    if (recent.length > FLOOD_MAX) return punish(m, 'flood');
  } else {
    const since = new Date(Date.now() - 5 * 60_000).toISOString();
    const fwds: any[] = await db(`web_group_events?user_id=eq.${uid}&kind=eq.fwd&created_at=gte.${since}&select=id`);
    if (fwds.length > FLOOD_MAX) return punish(m, 'reenvios');
  }
  if (text && hasBadWord(text)) return punish(m, 'ofensa');
  if (text || (m.entities ?? m.caption_entities)) {
    if (forbiddenLinks(text, [...(m.entities ?? []), ...(m.caption_entities ?? [])]).length) return punish(m, 'enlace');
  }
}

// ---------- entrada HTTP ----------

function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const url = new URL(req.url);

  // Llamadas internas: triggers de base de datos y pg_cron.
  const op = url.searchParams.get('op');
  if (op) {
    if (!INTERNAL_SECRET || !safeEqual(req.headers.get('x-internal-secret') ?? '', INTERNAL_SECRET)) {
      return new Response('forbidden', { status: 403 });
    }
    try {
      if (op === 'tick') await tick();
      else if (op === 'notify') {
        const b = await req.json();
        await notifyCard(String(b.kind ?? ''), String(b.id ?? ''));
      } else return new Response('unknown op', { status: 400 });
    } catch (e) {
      console.error('telegram-agent op', op, (e as Error).message);
    }
    return new Response('ok', { status: 200 });
  }

  // Webhooks de Telegram: cada bot tiene su propio secreto de cabecera.
  const bot = url.searchParams.get('bot') === 'pedidos' ? 'pedidos' : 'agente';
  const expected = bot === 'pedidos' ? ORDER_WH_SECRET : WH_SECRET;
  const sent = req.headers.get('x-telegram-bot-api-secret-token') ?? '';
  if (!safeEqual(sent, expected)) return new Response('forbidden', { status: 403 });
  let update: any;
  try { update = await req.json(); } catch { return new Response('bad request', { status: 400 }); }
  try {
    if (bot === 'pedidos') {
      if (update.callback_query) await handleOrderCallback(update.callback_query);
    } else if (update.callback_query) {
      await handleCallback(update.callback_query);
    } else if (update.message) {
      const m = update.message;
      if (m.chat?.id === GROUP_ID && m.chat?.type !== 'private') await moderateGroupMessage(m);
      else await handleMessage(m);
    }
  } catch (e) {
    console.error('telegram-agent', (e as Error).message);
  }
  // Siempre 200 tras validar el secreto: evita reintentos en cascada de Telegram.
  return new Response('ok', { status: 200 });
});
