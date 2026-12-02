import { getSupabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase';
import {
  BAZ_ACTION_COSTS,
  BAZAR_STORE_STYLES,
  type BazarAgentConfig,
  type BazarBusiness,
  type BazarPaidAction,
  type BazarPaidChanges,
  type BazarProduct,
  type BazarStoreStyle,
} from './bazar';
import { bazarPath } from './bazarHost';

export interface AgentDraftProduct {
  title: string;
  price_cup: number;
  bazar_category: string;
  description: string;
  is_featured: boolean;
}

export interface AgentPriceChange {
  id: string;
  title: string;
  oldPrice: number;
  newPrice: number;
}

export interface AgentStockReport {
  outOfStock: BazarProduct[];
  lowStock: BazarProduct[];
  unlimited: number;
  hidden: number;
}

export interface AgentPlan {
  id: string;
  actionKind: 'style' | 'catalog' | 'prices' | 'audit' | 'promo' | 'stock' | 'guide';
  costBaz: number;
  title: string;
  reply: string;
  targetStyle?: BazarStoreStyle;
  draftProducts?: AgentDraftProduct[];
  priceChanges?: AgentPriceChange[];
  businessPatch?: Partial<BazarBusiness>;
  promoCopy?: {
    marquee: string;
    whatsappStatus: string;
    telegramMessage: string;
  };
  stockReport?: AgentStockReport;
  suggestions: string[];
}

function normalizeTxt(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function detectRequestedStyle(raw: string): BazarStoreStyle | undefined {
  const n = normalizeTxt(raw);
  if (/\bshein\b/.test(n)) return 'shein';
  if (/\btemu\b/.test(n)) return 'temu';
  if (/\bamazon\b/.test(n)) return 'amazon';
  if (/\b(boutique|minimal|elegante|editorial)\b/.test(n)) return 'boutique';
  if (/\b(clasic[oa]|normal|estandar|bazar)\b/.test(n) && /\b(estilo|diseno|formato|modo|vista)\b/.test(n)) return 'clasico';
  return undefined;
}

function inferCategoryFromTitle(title: string, fallback: string): string {
  const n = normalizeTxt(title);
  if (/(pizza|hamburguesa|combo|refresco|jugo|cerveza|cafe|helado|cake|dulce|pan|empanada)/.test(n)) {
    return 'Cafetería y Comida rápida';
  }
  if (/(blusa|vestido|jean|pantalon|camisa|tenis|zapato|ropa|short|falda|pulover|licra)/.test(n)) {
    return 'Ropa y Moda';
  }
  if (/(crema|perfume|labial|shampoo|maquillaje|jabon|aceite corporal)/.test(n)) {
    return 'Belleza y Cosmética';
  }
  if (/(telefono|audifono|cargador|cable|funda|laptop|teclado|mouse|bocina|tv)/.test(n)) {
    return 'Electrónica y Accesorios';
  }
  if (/(detergente|cloro|escoba|fregadero|lampara|sabana|almohada|vaso|plato)/.test(n)) {
    return 'Hogar y Decoración';
  }
  return fallback || 'Tienda general';
}

function buildProductDescription(title: string, price: number): string {
  const clean = title.trim();
  const tier = price >= 5000 ? 'Calidad seleccionada' : 'Excelente relación calidad-precio';
  return `${clean} disponible para entrega rápida o recogida en tienda. ${tier}, listo para pedir por WhatsApp.`;
}

export function parseCatalogTextList(rawText: string, defaultCategory: string): AgentDraftProduct[] {
  // Soporta líneas separadas por salto de línea, ";" o "," siempre que contengan nombre + precio
  const stripped = rawText
    .replace(/\b(crea|agrega|anade|publica|pon|haz|estilo|diseno|shein|temu|amazon|boutique|clasico|productos?|lista|catalogo|tienda|con|estos?)\b/gi, (m, _g, offset) => {
      return offset < 48 ? ' ' : m;
    });

  const chunks = stripped
    .split(/\n|;|,(?=\s*[^\d])/)
    .map((c) => c.replace(/^[\d.)\-*•]+\s*/, '').trim())
    .filter((c) => c.length >= 3);

  const items: AgentDraftProduct[] = [];
  for (const chunk of chunks) {
    const match = chunk.match(/(.+?)[\s:\-–—=]+\$?\s*(\d{1,3}(?:[.,]\d{3})+|\d+(?:\.\d{1,2})?)\s*(?:cup|usd|mlc|pesos|\$)?$/i);
    if (!match) continue;
    const rawTitle = match[1].replace(/^[:\s\-–—$]+|[:\-–—$]+$/g, '').trim();
    const rawNum = match[2].replace(/\.(?=\d{3}\b)/g, '').replace(/,/g, '');
    const price = Math.round(Number(rawNum) * 100) / 100;
    if (!rawTitle || rawTitle.length < 2 || !Number.isFinite(price) || price <= 0) continue;

    items.push({
      title: rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1),
      price_cup: price,
      bazar_category: inferCategoryFromTitle(rawTitle, defaultCategory),
      description: buildProductDescription(rawTitle, price),
      is_featured: items.length < 3,
    });
  }

  return items.slice(0, 25);
}

export function buildAgentPlan(
  prompt: string,
  biz: BazarBusiness,
  products: BazarProduct[],
): AgentPlan {
  const text = prompt.trim();
  const norm = normalizeTxt(text);
  const styleWanted = detectRequestedStyle(text);
  const defaultCat = biz.categories?.[0] || 'Tienda general';
  const parsedProducts = parseCatalogTextList(text, defaultCat);
  const id = `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  // 1. Petición de diseño + catálogo o catálogo desde lista pegada
  if (parsedProducts.length > 0) {
    const styleInfo = styleWanted ? BAZAR_STORE_STYLES.find((s) => s.id === styleWanted) : undefined;
    const totalCost = styleWanted ? BAZ_ACTION_COSTS.agent_catalog_style : BAZ_ACTION_COSTS.agent_catalog;
    return {
      id,
      actionKind: 'catalog',
      costBaz: totalCost,
      title: styleInfo
        ? `Crear ${parsedProducts.length} productos y aplicar ${styleInfo.label}`
        : `Crear ${parsedProducts.length} productos desde tu texto`,
      reply: styleInfo
        ? `Detecté ${parsedProducts.length} productos con precios y creé sus descripciones y categorías con diseño ${styleInfo.label} (${styleInfo.tagline}).`
        : `Detecté ${parsedProducts.length} productos listos con descripción comercial y categoría sugerida. Puedes también pedir un diseño (Shein, Temu, Amazon o Boutique) cuando quieras:`,
      targetStyle: styleWanted,
      draftProducts: parsedProducts,
      suggestions: [
        'Cambiar tienda a estilo Shein',
        'Cambiar tienda a estilo Temu',
        'Generar promo para WhatsApp',
      ],
    };
  }

  // 2. Cambio de estilo visual de la tienda (Shein / Temu / Amazon / Boutique / Clásico)
  if (styleWanted) {
    const styleInfo = BAZAR_STORE_STYLES.find((s) => s.id === styleWanted)!;
    return {
      id,
      actionKind: 'style',
      costBaz: BAZ_ACTION_COSTS.agent_style,
      title: `Transformar vitrina a ${styleInfo.label}`,
      reply: `¡Listo! Rediseñé ${bazarPath(`/${biz.slug}`)} con el formato ${styleInfo.label}: ${styleInfo.tagline}. Tus productos y enlaces siguen intactos, solo cambió la vitrina para tus clientes.`,
      targetStyle: styleWanted,
      suggestions: [
        'Agrega productos pegando lista con precios',
        'Auditar y mejorar textos del negocio',
        'Crear banner promocional',
      ],
    };
  }

  // 3. Asistente de precios en lote (% subida/descuento o monto fijo)
  const pctMatch = norm.match(/(sube|aumenta|incrementa|baja|descuento|rebaja|reduce).*?(\d+(?:\.\d+)?)\s*%/);
  const flatMatch = !pctMatch && norm.match(/(sube|aumenta|baja|rebaja|resta)\s+(\d+(?:\.\d+)?)\s*(cup)?/);
  if (pctMatch || flatMatch || /\b(precio|precios|descuento|rebaja|tasa)\b/.test(norm)) {
    if (!pctMatch && !flatMatch) {
      return {
        id,
        actionKind: 'guide',
        costBaz: 0,
        title: 'Asistente de precios en lote',
        reply: 'Dime exactamente qué ajuste quieres hacer y lo aplicaré al instante en tu catálogo. Ejemplos:\n• "Sube 10% todos los productos"\n• "Aplica 15% de descuento a Destacados"\n• "Baja 200 CUP a todo"',
        suggestions: [
          'Sube 10% todos los productos',
          'Aplica 15% de descuento a Destacados',
          'Baja 200 CUP a todo',
        ],
      };
    }

    const onlyFeatured = /destacad|portada/.test(norm);
    const catFilter = biz.categories.find((c) => norm.includes(normalizeTxt(c)));
    const targets = products.filter((p) => {
      if (onlyFeatured && !p.is_featured) return false;
      if (catFilter && normalizeTxt(p.bazar_category) !== normalizeTxt(catFilter) && !normalizeTxt(p.title).includes(normalizeTxt(catFilter))) {
        return false;
      }
      return Number(p.price_cup) > 0;
    });

    const signWord = pctMatch ? pctMatch[1] : flatMatch ? flatMatch[1] : '';
    const isDecrease = /(baja|descuento|rebaja|reduce|resta)/.test(signWord);
    const changes: AgentPriceChange[] = targets.map((p) => {
      const oldP = Number(p.price_cup);
      let nextP = oldP;
      if (pctMatch) {
        const pct = Number(pctMatch[2]) / 100;
        nextP = isDecrease ? oldP * (1 - pct) : oldP * (1 + pct);
      } else if (flatMatch) {
        const amt = Number(flatMatch[2]);
        nextP = isDecrease ? oldP - amt : oldP + amt;
      }
      return {
        id: p.id,
        title: p.title,
        oldPrice: oldP,
        newPrice: Math.max(1, Math.round(nextP)),
      };
    });

    return {
      id,
      actionKind: 'prices',
      costBaz: BAZ_ACTION_COSTS.agent_prices,
      title: `Ajuste de precios en ${changes.length} producto(s)`,
      reply: changes.length > 0
        ? `Ajusté los precios de ${changes.length} producto(s). Aquí tienes el detalle anterior y nuevo aplicado:`
        : 'No encontré productos activos que coincidan con ese filtro para modificar el precio.',
      priceChanges: changes,
      suggestions: [
        'Generar promo anunciando los nuevos precios',
        'Revisar stock e inventario',
        'Cambiar vitrina a estilo Temu',
      ],
    };
  }

  // 4. Revisión inteligente de inventario y stock
  if (/\b(stock|inventario|agotad|existencia|cantidad)\b/.test(norm)) {
    const outOfStock = products.filter((p) => p.stock_qty !== null && p.stock_qty <= 0);
    const lowStock = products.filter((p) => p.stock_qty !== null && p.stock_qty > 0 && p.stock_qty <= 3);
    const unlimited = products.filter((p) => p.stock_qty === null).length;
    const hidden = products.filter((p) => !p.active).length;

    return {
      id,
      actionKind: 'stock',
      costBaz: BAZ_ACTION_COSTS.agent_stock,
      title: 'Diagnóstico inteligente de inventario',
      reply: `Analicé tus ${products.length} productos: ${outOfStock.length} agotado(s), ${lowStock.length} con stock crítico (≤ 3 uds), ${unlimited} ilimitado(s) y ${hidden} oculto(s). Puedes ocultar los agotados con 1 clic para evitar pedidos cancelados:`,
      stockReport: { outOfStock, lowStock, unlimited, hidden },
      suggestions: [
        'Crear promo para productos con más stock',
        'Auditar textos del negocio',
        'Cambiar estilo de vitrina',
      ],
    };
  }

  // 5. Generador de promos, cintillo y copys WhatsApp/Telegram
  if (/\b(promo|promocion|anuncio|banner|cintillo|whatsapp|estado|telegram|publicidad|copy)\b/.test(norm)) {
    const topNames = products.filter((p) => p.active).slice(0, 3).map((p) => p.title);
    const sampleList = topNames.length > 0 ? topNames.join(', ') : 'nuestro catálogo actualizado';
    const storePath = bazarPath(`/${biz.slug}`);
    const origin =
      typeof window !== 'undefined' && window.location.origin && !/localhost|127\.0\.0\.1/.test(window.location.origin)
        ? window.location.origin
        : 'https://bazarmenu.pages.dev';
    const url = `${origin}${storePath}`;
    const deliveryTag = biz.delivery_enabled ? 'con entrega a domicilio' : 'listos para recoger';

    return {
      id,
      actionKind: 'promo',
      costBaz: BAZ_ACTION_COSTS.agent_promo,
      title: 'Campaña y cintillo promocional listo',
      reply: 'Redacté un cintillo superior para tu tienda y dos mensajes listos para compartir hoy en WhatsApp y Telegram:',
      promoCopy: {
        marquee: `¡Nuevas ofertas en ${biz.name}! Pide hoy ${sampleList} ${deliveryTag}.`,
        whatsappStatus: `🔥 *${biz.name}* · Catálogo actualizado!\nDescubre ${sampleList} y haz tu pedido en segundos.\n📲 Mira precios y stock aquí:\n${url}`,
        telegramMessage: `🛍️ ${biz.name} (${biz.province})\nYa puedes ver ${sampleList} con conversión de moneda en vivo.\n👉 ${url}`,
      },
      suggestions: [
        'Auditar y mejorar perfil del negocio',
        'Revisar inventario y stock',
        'Cambiar tienda a estilo Temu',
      ],
    };
  }

  // 6. Auditoría y mejora automática del negocio
  if (/\b(audita|auditoria|mejora|optimiza|perfil|descripcion|ficha|revisa)\b/.test(norm)) {
    const needsDesc = !biz.description || biz.description.trim().length < 30;
    const needsSpec = !biz.specialty_badge || biz.specialty_badge.trim().length < 4;
    const needsMarquee = !biz.marquee_text || biz.marquee_text.trim().length < 6;
    const catTxt = biz.categories?.[0] || 'productos seleccionados';
    const patch: Partial<BazarBusiness> = {};

    if (needsDesc) {
      patch.description = `En ${biz.name} encuentras ${catTxt.toLowerCase()} en ${biz.municipality || biz.province} con precios actualizados en múltiples monedas, atención directa por WhatsApp y ${biz.delivery_enabled ? 'servicio a domicilio rápido' : 'recogida ágil en tienda'}.`;
    }
    if (needsSpec) {
      patch.specialty_badge = biz.delivery_enabled ? 'Envíos rápidos · Atención directa' : 'Calidad verificada · Stock real';
    }
    if (needsMarquee) {
      patch.marquee_text = `Bienvenido a ${biz.name} · Haz tu pedido directo por WhatsApp sin comisiones.`;
    }

    const improvedCount = Object.keys(patch).length;
    return {
      id,
      actionKind: 'audit',
      costBaz: BAZ_ACTION_COSTS.agent_audit,
      title: improvedCount > 0 ? `Optimización automática (${improvedCount} mejoras)` : 'Ficha optimizada al 100%',
      reply: improvedCount > 0
        ? `Revisé tu ficha y apliqué ${improvedCount} mejora(s) automática(s) para convertir más visitas en pedidos:`
        : '¡Tu ficha ya está muy completa! Tiene buena descripción, especialidad visible y cintillo activo.',
      businessPatch: patch,
      suggestions: [
        'Cambiar vitrina a estilo Amazon',
        'Pegar lista rápida de productos',
        'Generar mensaje para WhatsApp',
      ],
    };
  }

  // 7. Respuesta amigable conversacional guiando al usuario (0 BAZ)
  return {
    id,
    actionKind: 'guide',
    costBaz: 0,
    title: 'Asistente Bazar listo para ayudarte',
    reply:
      `Puedo diseñar tu tienda y ejecutar cambios por ti usando BAZ. Prueba escribirme cualquiera de estas instrucciones:\n` +
      `• "Estilo Shein con: Blusa satinada 3200, Jeans wide leg 6800, Tenis blancos 5500"\n` +
      `• "Cambia el diseño a estilo Temu" (o Amazon / Boutique / Clásico)\n` +
      `• "Sube 10% a todos los productos"\n` +
      `• "Audita y mejora los textos de mi negocio"\n` +
      `• "Crea una promo para WhatsApp" o "Revisa mi stock"`,
    suggestions: [
      'Estilo Shein con: Camisa lino 2800, Pantalón chino 4500',
      'Cambiar tienda a estilo Temu',
      'Auditar y mejorar perfil del negocio',
    ],
  };
}

export interface AgentExecution {
  action: BazarPaidAction;
  changes: BazarPaidChanges;
}

function expectedBusiness(biz: BazarBusiness, keys: (keyof BazarBusiness)[]): Partial<BazarBusiness> {
  const expect: Record<string, unknown> = {};
  for (const key of keys) if (biz[key] !== undefined) expect[key] = biz[key];
  return expect as Partial<BazarBusiness>;
}

/**
 * Exact database change a plan would make, as one paid operation. `null` = nothing to apply (no charge).
 * `expect` values let the server reject a proposal whose data changed after it was shown.
 */
export function agentPlanExecution(plan: AgentPlan, biz: BazarBusiness): AgentExecution | null {
  switch (plan.actionKind) {
    case 'catalog': {
      if (!plan.draftProducts?.length) return null;
      const products = plan.draftProducts.map((item) => ({
        set: {
          title: item.title,
          price_cup: item.price_cup,
          bazar_category: item.bazar_category,
          description: item.description,
          is_featured: item.is_featured,
          active: true,
        },
      }));
      return plan.targetStyle
        ? { action: 'agent_catalog_style', changes: { products, business: { store_style: plan.targetStyle } } }
        : { action: 'agent_catalog', changes: { products } };
    }
    case 'style':
      if (!plan.targetStyle) return null;
      return { action: 'agent_style', changes: { business: { store_style: plan.targetStyle }, business_expect: expectedBusiness(biz, ['store_style']) } };
    case 'prices': {
      const changed = (plan.priceChanges ?? []).filter((ch) => ch.newPrice !== ch.oldPrice);
      if (!changed.length) return null;
      return {
        action: 'agent_prices',
        changes: { products: changed.map((ch) => ({ id: ch.id, set: { price_cup: ch.newPrice }, expect: { price_cup: ch.oldPrice } })) },
      };
    }
    case 'audit': {
      const patch = plan.businessPatch ?? {};
      const keys = Object.keys(patch) as (keyof BazarBusiness)[];
      if (!keys.length) return null;
      return { action: 'agent_audit', changes: { business: patch, business_expect: expectedBusiness(biz, keys) } };
    }
    case 'promo':
      if (!plan.promoCopy?.marquee) return null;
      return { action: 'agent_promo', changes: { business: { marquee_text: plan.promoCopy.marquee }, business_expect: expectedBusiness(biz, ['marquee_text']) } };
    case 'stock': {
      const visible = (plan.stockReport?.outOfStock ?? []).filter((p) => p.active);
      if (!visible.length) return null;
      return { action: 'agent_stock', changes: { products: visible.map((p) => ({ id: p.id, set: { active: false }, expect: { active: true } })) } };
    }
    default:
      return null;
  }
}

export async function enhanceTextWithUserApi(
  instruction: string,
  config: BazarAgentConfig | undefined,
  businessId?: string,
): Promise<string | null> {
  const key = config?.api_key?.trim();
  const endpoint = config?.api_endpoint?.trim();
  if (!key || !endpoint) return null;

  try {
    const sb = getSupabase();
    const session = await sb?.auth.getSession();
    const token = session?.data.session?.access_token;
    if (!token || !businessId) return null;
    const res = await fetch(`${SUPABASE_URL}/functions/v1/bazar-merchant?action=agent_enhance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${token}` },
      body: JSON.stringify({ business_id: businessId, instruction, config }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return json.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}
