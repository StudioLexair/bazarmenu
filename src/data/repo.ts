// Repositorio de proyectos y planes. Lee de Supabase (tablas web_*) y, si la base
// no responde o está vacía, usa los datos de respaldo de abajo (los proyectos actuales del sitio).
import { getSupabase } from '../lib/supabase';
import { BRAND, whatsappLink } from '../content';
import { CYCLES, DEFAULT_OPTION, PLAN_PRICING, type PaymentOption } from './pricing';

export const PROJECT_CATEGORIES = [
  'Web Básica',
  'Catálogo Avanzado',
  'Web + Bot',
  'Sistema BD / PWA',
  'Herramienta Digital',
] as const;
export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number];

export type RepoProject = {
  id: string;
  slug: string;
  title: string;
  description: string;
  project_url: string;
  image_url: string | null;
  category: ProjectCategory;
  tags: string[];
  note: string | null;
  embeddable: boolean;
  featured: boolean;
  active: boolean;
  sort_order: number;
  /** Directorio verificado (opcionales: los respaldos no los tienen). */
  listed_in_directory?: boolean;
  directory_consent_at?: string | null;
  verified_at?: string | null;
};

export type PlanCode = 'basica' | 'avanzada' | 'bots' | 'sistema' | string;
export type RepoPlan = {
  code: PlanCode;
  position: number;
  name: string;
  subtitle: string;
  price_cup: number;
  price_usd?: number | null;
  discount_percent?: number;
  discount_cup?: number;
  discount_starts_at?: string | null;
  discount_ends_at?: string | null;
  discount_label?: string | null;
  badge: string | null;
  points: string[];
  active: boolean;
};

export function effectivePlanPriceCup(plan: RepoPlan, nowMs = Date.now()): {
  baseCup: number;
  finalCup: number;
  savingCup: number;
  discountPct: number;
  hasDiscount: boolean;
} {
  const baseCup = Math.max(0, Math.round(Number(plan.price_cup) || 0));
  const startOk = !plan.discount_starts_at || new Date(plan.discount_starts_at).getTime() <= nowMs;
  const endOk = !plan.discount_ends_at || new Date(plan.discount_ends_at).getTime() > nowMs;
  if (!startOk || !endOk) {
    return { baseCup, finalCup: baseCup, savingCup: 0, discountPct: 0, hasDiscount: false };
  }
  const pct = Math.max(0, Math.min(95, Number(plan.discount_percent || 0)));
  const flat = Math.max(0, Math.round(Number(plan.discount_cup || 0)));
  const pctOff = pct > 0 ? Math.round((baseCup * pct) / 100) : 0;
  const savingCup = Math.min(baseCup, Math.max(pctOff, flat));
  const finalCup = Math.max(0, baseCup - savingCup);
  const discountPct = baseCup > 0 && savingCup > 0 ? Math.round((savingCup / baseCup) * 100) : 0;
  return { baseCup, finalCup, savingCup, discountPct, hasDiscount: savingCup > 0 };
}

export const MODULES = [
  { id: 'pwa', label: 'PWA Instalable', icon: 'phone' },
  { id: 'inventario', label: 'Inventario y Ventas', icon: 'panel' },
  { id: 'roles', label: 'Multi-Usuarios y Roles', icon: 'shield' },
  { id: 'ia', label: 'IA Avanzada', icon: 'bolt' },
  { id: 'pagos', label: 'Pagos y Delivery', icon: 'pin' },
] as const;

// ---------- Respaldo (datos actuales del sitio) ----------
export const FALLBACK_PROJECTS: RepoProject[] = [
  {
    id: 'fb-avs', slug: 'avs', title: 'AVS · Segundo Espacio en Android',
    description: 'Aplicación para usar dos cuentas de tus apps favoritas en el mismo teléfono, separar trabajo y vida personal y proteger tus espacios privados con huella digital.',
    project_url: 'https://studiolexair.ddns.net/avs/', image_url: '/portfolio/avs-desktop.webp',
    category: 'Herramienta Digital', tags: ['Android', 'Dos cuentas', 'Privacidad', 'Gratis'],
    note: 'Página oficial de AVS por Studio Lexair, con descarga directa y gratuita para Android.', embeddable: true, featured: true, active: true, sort_order: 0,
  },
  {
    id: 'fb-stock-desk', slug: 'stockdesk', title: 'StockDesk',
    description: 'Inventario, ventas, kardex, reportes y control para tu negocio en Android ARM64, Windows x64 y web comercial.',
    project_url: 'https://studiolexair.ddns.net/stockdesk', image_url: '/portfolio/stockdesk-desktop.webp',
    category: 'Sistema BD / PWA', tags: ['Inventario', 'Ventas', 'Android', 'Windows'],
    note: 'Web comercial oficial de StockDesk integrada en Studio Lexair (/stockdesk). Cliente nativo conectado a StudioLexair Ads.', embeddable: true, featured: true, active: true, sort_order: 1,
  },
  {
    id: 'fb-carimarshow', slug: 'carimarshow', title: 'CarimarShow',
    description: 'Catálogo informativo de películas, series y personas para descubrir títulos y guardar tu lista. Disponible como aplicación web, Android y Windows.',
    project_url: 'https://carimarshow.vercel.app/', image_url: '/portfolio/carimarshow-desktop.webp',
    category: 'Catálogo Avanzado', tags: ['PWA', 'Catálogo', 'Android', 'Windows'],
    note: 'Presentado como referencia externa. La relación de autoría no está confirmada en este sitio.', embeddable: true, featured: true, active: true, sort_order: 2,
  },
  {
    id: 'fb-lexiai', slug: 'lexiai', title: 'LexiAI',
    description: 'Asistente de IA para Android que funciona en el teléfono: los modelos se ejecutan localmente, sin cuentas ni nube.',
    project_url: 'https://lexiai-web-studio.vercel.app/', image_url: '/portfolio/lexiai-desktop.webp',
    category: 'Web + Bot', tags: ['IA local', 'Android', 'Sin nube'],
    note: 'Página oficial del proyecto, con la descarga para Android.', embeddable: true, featured: true, active: true, sort_order: 3,
  },
  {
    id: 'fb-forgeapk', slug: 'forgeapk', title: 'ForgeAPK',
    description: 'Convierte proyectos Flutter, web, React o Vue en un APK o AAB de Android desde Windows, sin usar la línea de comandos.',
    project_url: 'https://forgeapk.vercel.app/', image_url: '/portfolio/forgeapk-desktop.webp',
    category: 'Herramienta Digital', tags: ['Windows', 'Android', 'Código abierto'],
    note: 'Página oficial del proyecto, con la descarga para Windows.', embeddable: false, featured: false, active: true, sort_order: 4,
  },
  {
    id: 'fb-cataloga', slug: 'cataloga', title: 'Cataloga',
    description: 'Catálogos digitales interactivos para mostrar tus productos, recibir pedidos por WhatsApp y ver cuántas personas los visitan.',
    project_url: 'https://getcataloga.vercel.app/', image_url: '/portfolio/cataloga-desktop.webp',
    category: 'Catálogo Avanzado', tags: ['Pedidos por WhatsApp', 'QR', 'Estadísticas'],
    note: 'Página oficial del proyecto, con catálogo de referencia y planes.', embeddable: true, featured: true, active: true, sort_order: 5,
  },
  {
    id: 'fb-menis-cake', slug: 'menis-cake', title: "Meñi's Cake",
    description: 'Repostería artesanal en La Habana con catálogo oficial de cakes: sabores, formatos de 1 a 3 pisos y encargos personalizados.',
    project_url: 'https://menis-cake.vercel.app/', image_url: '/portfolio/menis-cake-desktop.webp',
    category: 'Catálogo Avanzado', tags: ['Catálogo', 'Encargos', 'Domicilio'],
    note: 'Página oficial del proyecto, con la carta de sabores y el armado de cakes a medida.', embeddable: true, featured: false, active: true, sort_order: 6,
  },
  {
    id: 'fb-pequemodas', slug: 'pequemodas', title: 'PequeModas-Juguetería',
    description: 'Tienda infantil en línea con catálogo de juguetes, ropa y accesorios en CUP y USD, variantes claras, chat en vivo y pedidos directos por WhatsApp.',
    project_url: 'https://pequemodas.vercel.app/', image_url: '/portfolio/pequemodas-desktop.webp',
    category: 'Catálogo Avanzado', tags: ['Catálogo', 'Chat en vivo', 'Pedidos por WhatsApp', 'PWA'],
    note: 'Página oficial del proyecto, con variantes en CUP y USD, chat en vivo y pedidos por WhatsApp.', embeddable: true, featured: true, active: true, sort_order: 7,
  },
  {
    id: 'fb-lexairdownload', slug: 'lexairdownload', title: 'Lexair Download',
    description: 'Plataforma modular para Windows en desarrollo orientada a trabajar con enlaces y descargar vídeo o audio autorizado desde fuentes compatibles.',
    project_url: 'https://studiolexair.ddns.net/lexairdownload/', image_url: '/portfolio/lexairdownload-desktop.webp',
    category: 'Herramienta Digital', tags: ['Windows', 'Vídeo', 'Audio', 'En desarrollo'],
    note: 'Página oficial del proyecto por Studio Lexair. La aplicación para Windows y la extensión están en desarrollo.', embeddable: true, featured: true, active: true, sort_order: 8,
  },
];

const PRICE = (n: number) => `${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} CUP`;

export const FALLBACK_PLANS: RepoPlan[] = [
  { code: 'basica', position: 1, name: 'Web Básica', subtitle: 'Presencia profesional en Internet.', price_cup: 36000, badge: null,
    points: ['Diseño único personalizado', 'Presentación visual', 'Contacto directo'], active: true },
  { code: 'avanzada', position: 2, name: 'Web Avanzada', subtitle: 'Catálogo dinámico e interactivo.', price_cup: 45000, badge: 'Más popular',
    points: ['Catálogo con identidad propia', 'Animaciones y pedidos directos', 'Pensada para vender'], active: true },
  { code: 'bots', position: 3, name: 'Web con Bots', subtitle: 'Atención al cliente automatizada 24/7.', price_cup: 54000, badge: null,
    points: ['Diseño exclusivo', 'Asistente inteligente 24/7', 'Atención y ventas automatizadas'], active: true },
  { code: 'sistema', position: 4, name: 'Web + Sistema de Gestión y Base de Datos', subtitle: 'Control y administración total de tu negocio.', price_cup: 68500, badge: null,
    points: ['Web o PWA completa', 'Panel de administración privado', 'Base de datos propia en vivo'], active: true },
];

/** Lista completa del plan 4 (la portada muestra solo tres puntos en los demás planes). */
export const PLAN_DETAILS: Partial<Record<PlanCode, string[]>> = {
  sistema: [
    'Web o PWA completa con diseño exclusivo',
    'Panel de administración privado',
    'Base de datos propia en tiempo real',
    'Asistente de IA 24/7 integrado en la web',
    'Avisos de pedidos y ventas por Telegram',
    'Control de inventario, stock, ventas y roles',
  ],
};

export function formatCup(n: number): string {
  return PRICE(n);
}

export function planMessage(plan: Pick<RepoPlan, 'code' | 'position' | 'name' | 'price_cup'>, option: PaymentOption = DEFAULT_OPTION): string {
  const head = `Hola Yolexis, me interesa el PLAN ${plan.position} - ${plan.name}`;
  if (option.mode === 'unico') return `${head} de ${formatCup(plan.price_cup)} (pago único) para mi negocio`;
  const p = PLAN_PRICING[plan.code];
  if (!p) return `${head} de ${formatCup(plan.price_cup)} para mi negocio`;
  const cycle = CYCLES.find((c) => c.id === option.cycle) ?? CYCLES[0];
  return `${head} con pago inicial de ${formatCup(p.inicial)} y cuota ${cycle.phrase} de ${formatCup(p.cuota[option.cycle])} (renovación de hosting y dominio) para mi negocio`;
}

export function planLink(plan: RepoPlan, option: PaymentOption = DEFAULT_OPTION): string {
  return whatsappLink(planMessage(plan, option));
}

export function projectLink(project: Pick<RepoProject, 'title'>): string {
  return whatsappLink(`Hola Yolexis, vi el proyecto ${project.title} en la web y quiero un sistema único como este para mi negocio.`);
}

export function configuratorLink(modules: string[], phone: string, idea: string): string {
  const lines = [
    'Hola Yolexis, quiero cotizar una aplicación a medida.',
    modules.length ? `Módulos: ${modules.join(', ')}.` : 'Módulos: por definir.',
    phone ? `Mi número: ${phone}.` : '',
    idea ? `Idea: ${idea}` : '',
  ].filter(Boolean);
  return whatsappLink(lines.join(' '));
}


// Tiempo máximo de espera de la red. Pasado este tiempo se usa lo guardado en el navegador.
export const NETWORK_TIMEOUT_MS = 4000;

export type LoadResult<T> = { data: T; source: 'supabase' | 'respaldo' };

export async function loadProjects(signal?: AbortSignal): Promise<LoadResult<RepoProject[]>> {
  const sb = getSupabase();
  if (!sb) return { data: FALLBACK_PROJECTS, source: 'respaldo' };
  try {
    const { data, error } = await sb
      .from('web_projects')
      .select('*')
      .eq('active', true)
      .order('sort_order', { ascending: true })
      .abortSignal(signal ?? new AbortController().signal);
    if (error || !data || data.length === 0) return { data: FALLBACK_PROJECTS, source: 'respaldo' };
    return { data: data as RepoProject[], source: 'supabase' };
  } catch {
    return { data: FALLBACK_PROJECTS, source: 'respaldo' };
  }
}

export async function loadPlans(signal?: AbortSignal): Promise<LoadResult<RepoPlan[]>> {
  const sb = getSupabase();
  if (!sb) return { data: FALLBACK_PLANS, source: 'respaldo' };
  try {
    const { data, error } = await sb
      .from('web_plans')
      .select('*')
      .eq('active', true)
      .order('position', { ascending: true })
      .abortSignal(signal ?? new AbortController().signal);
    if (error || !data || data.length !== 4) return { data: FALLBACK_PLANS, source: 'respaldo' };
    return { data: data as RepoPlan[], source: 'supabase' };
  } catch {
    return { data: FALLBACK_PLANS, source: 'respaldo' };
  }
}

export function isProjectList(v: unknown): v is RepoProject[] {
  return Array.isArray(v) && v.length > 0 && v.every((p) => p && typeof p.slug === 'string' && typeof p.title === 'string');
}

export function isPlanList(v: unknown): v is RepoPlan[] {
  return Array.isArray(v) && v.length === 4 && v.every((p) => p && typeof p.code === 'string' && typeof p.price_cup === 'number');
}

export const CONTACT_EMAIL = BRAND.email;

// ---------- Qué incluye cada plan (matriz de la comparativa) ----------
// si = incluido · extra = se puede sumar después · no = no incluido
export type FeatureState = 'si' | 'extra' | 'no';
export const PLAN_FEATURES: { label: string; states: Record<PlanCode, FeatureState> }[] = [
  { label: 'Diseño único, sin plantillas', states: { basica: 'si', avanzada: 'si', bots: 'si', sistema: 'si' } },
  { label: 'Se adapta a móvil, tableta y PC', states: { basica: 'si', avanzada: 'si', bots: 'si', sistema: 'si' } },
  { label: 'Instalable como PWA y rápida con conexión lenta', states: { basica: 'si', avanzada: 'si', bots: 'si', sistema: 'si' } },
  { label: 'Botón de WhatsApp con mensaje listo', states: { basica: 'si', avanzada: 'si', bots: 'si', sistema: 'si' } },
  { label: 'Catálogo dinámico y pedidos', states: { basica: 'no', avanzada: 'si', bots: 'si', sistema: 'si' } },
  { label: 'Asistente con IA 24/7', states: { basica: 'no', avanzada: 'extra', bots: 'si', sistema: 'extra' } },
  { label: 'Panel privado de administración', states: { basica: 'no', avanzada: 'extra', bots: 'extra', sistema: 'si' } },
  { label: 'Base de datos propia en vivo', states: { basica: 'no', avanzada: 'extra', bots: 'extra', sistema: 'si' } },
];
