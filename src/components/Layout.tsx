import { setRobots, isPrivatePath } from '../lib/pageMeta';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import logoSquareInline from '../assets/logo-square-256.webp?inline';
import logoBazarInline from '../assets/logo-bazar-square-256.webp?inline';
import { BRAND, COMMUNITY_LINKS, whatsappLink } from '../content';
import { FALLBACK_PLANS, effectivePlanPriceCup, formatCup } from '../data/repo';
import { getInstallSnapshot, openInstallModal, resolveAppChannel, subscribeInstall } from '../pwa';
import { Icon } from './Icon';
import { SiteAds } from './SiteAds';
import { CommandPalette, type CommandItem } from './CommandPalette';
import { ControlMapModal } from './ControlMapModal';
import { useControlBindings, type BoundControl } from '../lib/controlMap';

// Enlaces principales; Preguntas, Colaboradores y Embajadores van en «Más».
const NAV_ITEMS = [
  { to: '/bazar', label: 'Bazar' },
  { to: '/servicios', label: 'Servicios' },
  { to: '/portafolio', label: 'Portafolio' },
  { to: '/planes', label: 'Planes' },
  { to: '/proceso', label: 'Proceso' },
  { to: '/contacto', label: 'Contacto' },
];

const MORE_ITEMS = [
  { to: '/stockdesk', label: 'StockDesk', hint: 'Inventario, ventas y planes en CUP' },
  { to: '/embajadores', label: 'Embajadores', hint: 'Recomienda y gana por cada cliente' },
  { to: '/colaboradores', label: 'Colaboradores', hint: 'Clientes que ya contrataron' },
  { to: '/configuracion', label: 'Configuración', hint: 'Tema, controles y ajustes de la plataforma' },
  { to: '/faq', label: 'Preguntas', hint: 'Respuestas frecuentes' },
  { to: '/condiciones', label: 'Condiciones', hint: 'Pagos, garantía y propiedad' },
  { to: '/resumen', label: 'Resumen comercial', hint: 'Todo en una sola página' },
];

export function Logo({ isBazar = false }: { isBazar?: boolean }) {
  return (
    <Link to={isBazar ? '/bazar' : '/'} className="brand" aria-label={isBazar ? 'Bazar Studio Lexair, inicio del Bazar' : `${BRAND.name}, ir al inicio`}>
      <img src={isBazar ? logoBazarInline : logoSquareInline} alt="" width={40} height={40} className="brand__icon" />
      <span className="brand__text">
        {isBazar ? (
          <>
            BAZAR <strong>LEXAIR</strong>
          </>
        ) : (
          <>
            STUDIO <strong>LEXAIR</strong>
          </>
        )}
      </span>
    </Link>
  );
}

function MoreMenu({ showInstall, onOpenInstall }: { showInstall: boolean; onOpenInstall: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLLIElement>(null);
  const location = useLocation();
  const current = MORE_ITEMS.some((item) => location.pathname === item.to);

  // Cierra al cambiar de página, al pulsar Escape o al hacer clic fuera.
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  return (
    <li className="more" ref={ref}>
      <button
        type="button"
        className={`more__btn ${current ? 'is-current' : ''}`}
        aria-expanded={open}
        aria-controls="more-menu"
        onClick={() => setOpen((v) => !v)}
      >
        Más
        <Icon name="chevron" size={14} />
      </button>
      <div id="more-menu" className="more__panel" hidden={!open}>
        {MORE_ITEMS.map((item) => {
          const isExternalStandaloneJump =
            item.to === '/stockdesk' &&
            typeof window !== 'undefined' &&
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(display-mode: standalone)').matches;
          return isExternalStandaloneJump ? (
            <a
              key={item.to}
              href={item.to}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              <span className="more__label">{item.label}</span>
              <span className="more__hint">{item.hint}</span>
            </a>
          ) : (
            <NavLink key={item.to} to={item.to} onClick={() => setOpen(false)}>
              <span className="more__label">{item.label}</span>
              <span className="more__hint">{item.hint}</span>
            </NavLink>
          );
        })}
        {showInstall && (
          <button
            type="button"
            className="more__action"
            onClick={() => {
              setOpen(false);
              onOpenInstall();
            }}
          >
            <span className="more__label">Instalar app</span>
            <span className="more__hint">Acceso directo en tu dispositivo</span>
          </button>
        )}
      </div>
    </li>
  );
}

// Título y descripción propios de cada página (para buscadores y para las pestañas abiertas).
const PAGE_META: Record<string, { title: string; description?: string }> = {
  '/': { title: 'Soluciones digitales a tu medida', description: 'Studio Lexair: prueba 7 días gratis en nuestro Bazar (2.500 CUP/mes), lanza tu Tienda Única + Bazar por 3× menos al inicio, o encarga un sistema completo de pago único.' },
  '/bazar': { title: 'Bazar Studio Lexair · Tiendas y catálogos activos en Cuba', description: 'Explora negocios y catálogos activos en Cuba o publica tu tienda en Bazar Studio Lexair con 7 días gratis y luego 2.500 CUP/mes.' },
  '/servicios': { title: 'Servicios', description: 'Catálogos y tiendas únicas, webs con bots e IA 24/7, sistemas de gestión con base de datos y apps instalables (PWA), Android y Windows.' },
  '/planes': { title: 'Soluciones y precios', description: 'Tres formas claras de empezar en CUP: Bazar (7 días gratis → 2.500 CUP/mes), Tienda Única + Bazar (desde 12.000 CUP inicial) o Pago Único a medida.' },
  '/proceso': { title: 'Proceso de trabajo', description: 'Cuatro fases con tu aprobación en cada una: análisis, desarrollo, revisión y entrega llave en mano.' },
  '/condiciones': { title: 'Condiciones', description: 'Condiciones de contratación, propiedad de tu tienda y datos, cancelación, pagos y soporte de Studio Lexair.' },
  '/faq': { title: 'Preguntas frecuentes', description: 'Respuestas sobre precios, escalar de un plan a otro, propiedad del sistema y funcionamiento en conexiones lentas.' },
  '/contacto': { title: 'Contacto', description: 'Escribe a Studio Lexair por WhatsApp y cuéntanos tu proyecto.' },
  '/portafolio': { title: 'Portafolio', description: 'Proyectos publicados por Studio Lexair, con vista previa en vivo para celular, tableta y PC.' },
  '/privacidad': { title: 'Política de privacidad', description: 'Cómo Studio Lexair trata los datos que compartes en su sitio.' },
  '/colaboradores': { title: 'Portal de colaboradores', description: 'Tu web, tus analíticas, tu código QR y el estado de tu proyecto, con tu código de colaborador.' },
  '/embajadores': { title: 'Programa de embajadores', description: 'Recomienda StudioLexair y gana por cada cliente que paga. Rangos de 6.000 a 10.000 CUP por cliente, con seguimiento en vivo.' },
  '/stockdesk': { title: 'StockDesk · Inventario, Ventas y Control', description: 'Web comercial de StockDesk integrada en Studio Lexair: planes Esencial, Profesional y Negocio en CUP, descargas por dispositivo, tokens multi-equipo y acceso online.' },
  '/configuracion': { title: 'Configuración de la plataforma', description: 'Tema visual, actualizaciones y mapa funcional de controles de Studio Lexair.' },
  '/resumen': { title: 'Resumen comercial', description: 'Servicios, proyectos en vivo, planes, condiciones y documentos descargables de Studio Lexair en una sola página.' },
};

// Botón «Volver» en todas las secciones menos la portada: usa el historial y, si no hay, va a la portada.
function BackBar() {
  const navigate = useNavigate();
  return (
    <div className="back-bar">
      <button
        type="button"
        className="back-bar__btn"
        onClick={() => {
          const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
          if (idx > 0) navigate(-1);
          else navigate('/');
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        Volver
      </button>
    </div>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [ctrlOpen, setCtrlOpen] = useState(false);
  const { pathname } = useLocation();
  const nav = useNavigate();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const globalControls: BoundControl[] = useControlBindings(
    [
      { id: 'global.map', scope: 'global', group: 'Controles generales', label: 'Abrir mapa funcional de controles', description: 'Muestra y personaliza todos los atajos de la plataforma.', defaultKey: 'Alt+M', onRun: () => setCtrlOpen((v) => !v) },
      { id: 'global.search', scope: 'global', group: 'Controles generales', label: 'Abrir buscador rápido', description: 'Busca secciones, rubros, demos o herramientas al instante.', defaultKey: 'Alt+K', onRun: () => setCmdOpen((v) => !v) },
      { id: 'global.planes', scope: 'global', group: 'Navegación', label: 'Ir a Planes y Herramientas', description: 'Abre precios CUP, comparativa, simulador y calculadora.', defaultKey: 'Alt+P', onRun: () => nav('/planes') },
      { id: 'global.repo', scope: 'global', group: 'Navegación', label: 'Ir al Repositorio en vivo', description: 'Abre las demos y proyectos en vivo de Studio Lexair.', defaultKey: 'Alt+R', onRun: () => nav('/#repositorio') },
      { id: 'global.stockdesk', scope: 'global', group: 'Herramientas', label: 'Abrir producto StockDesk', description: 'Inventario, ventas, planes CUP y acceso 3 meses colaboradores.', defaultKey: 'Alt+S', onRun: () => nav('/stockdesk') },
      { id: 'global.colab', scope: 'global', group: 'Portales', label: 'Ir a Portal de Colaboradores', description: 'Seguimiento de proyecto, analíticas y código LEX.', defaultKey: 'Alt+C', onRun: () => nav('/colaboradores') },
      { id: 'global.emb', scope: 'global', group: 'Portales', label: 'Ir a Programa de Embajadores', description: 'Comisiones, enlaces /r/ y kit 9:16.', defaultKey: 'Alt+E', onRun: () => nav('/embajadores') },
      { id: 'global.wa', scope: 'global', group: 'Contacto', label: 'Escribir por WhatsApp', description: 'Abre conversación directa con Studio Lexair.', defaultKey: 'Alt+W', onRun: () => window.open(whatsappLink('Hola, vengo desde el mapa de controles de StudioLexair.'), '_blank', 'noopener,noreferrer') },
    ],
    { paused: cmdOpen || ctrlOpen },
  );

  const cmdItems: CommandItem[] = [
    { id: 'config', group: 'Configuración', label: 'Configuración de la plataforma', hint: 'Tema y controles', keywords: 'configuracion controles tema atajos', onSelect: () => nav('/configuracion') },
    { id: 'ctrl-map', group: 'Configuración', label: 'Abrir mapa rápido de controles', hint: 'Alt+M', keywords: 'atajos teclas mapeo controles', onSelect: () => setCtrlOpen(true) },
    { id: 'home', group: 'Inicio', label: 'Portada Studio Lexair', keywords: 'inicio precios reseñas', onSelect: () => nav('/') },
    { id: 'bazar', group: 'Bazar', label: 'Bazar Studio Lexair (/bazar)', hint: '7 días gratis · 2.500 CUP/mes', keywords: 'bazar directorio tiendas catalogo cuba', onSelect: () => nav('/bazar') },
    { id: 'planes', group: 'Precios', label: 'Ver las 3 formas y comparativa', hint: (() => {
      const prices = FALLBACK_PLANS.map((p) => effectivePlanPriceCup(p));
      const min = Math.min(...prices.map((x) => x.finalCup));
      const max = Math.max(...prices.map((x) => x.finalCup));
      return `Desde 2.500 CUP/mes · Pago único ${formatCup(min)}–${formatCup(max)}`;
    })(), keywords: 'planes precios cuotas soluciones', onSelect: () => nav('/planes') },
    { id: 'plantillas', group: 'Demos', label: '12 plantillas interactivas', hint: 'Probar gratis', keywords: 'catalogo tienda demo', onSelect: () => { window.location.assign('/catalogo/plantilla'); } },
    { id: 'servicios', group: 'Servicios', label: 'Catálogos, Bots IA y Sistemas PWA', onSelect: () => nav('/servicios') },
    { id: 'portafolio', group: 'Demos', label: 'Portafolio de proyectos en vivo', onSelect: () => nav('/portafolio') },
    { id: 'rubro-ropa', group: 'Sectores', label: 'Webs para tiendas de ropa y calzado', onSelect: () => nav('/webs-para/tiendas-de-ropa') },
    { id: 'rubro-food', group: 'Sectores', label: 'Webs para restaurantes y repostería', onSelect: () => nav('/webs-para/restaurantes-y-reposteria') },
    { id: 'rubro-serv', group: 'Sectores', label: 'Webs para barberías, clínicas y servicios', onSelect: () => nav('/webs-para/servicios-y-reservas') },
    { id: 'rubro-hogar', group: 'Sectores', label: 'Catálogos para ferretería y hogar', onSelect: () => nav('/webs-para/ferreteria-y-hogar') },
    { id: 'rubro-sys', group: 'Sectores', label: 'Sistemas de inventario PWA', onSelect: () => nav('/webs-para/inventarios-pwa') },
    { id: 'collab', group: 'Portales', label: 'Portal de colaboradores (clientes)', onSelect: () => nav('/colaboradores') },
    { id: 'stockdesk', group: 'Herramientas', label: 'StockDesk · Inventario y Ventas', hint: 'Planes CUP y acceso colaboradores', keywords: 'stockdesk inventario pos caja ventas', onSelect: () => nav('/stockdesk') },
    { id: 'emb', group: 'Portales', label: 'Programa de embajadores', hint: 'Gana por recomendar', onSelect: () => nav('/embajadores') },
    { id: 'wa', group: 'Contacto', label: 'Hablar con Yolexis por WhatsApp', onSelect: () => window.open(whatsappLink('Hola, vengo desde el buscador de StudioLexair.'), '_blank', 'noopener,noreferrer') },
  ];
  useEffect(() => {
    setRobots(isPrivatePath(pathname) ? 'noindex, nofollow' : 'index, follow');
    // La propuesta /para/:slug fija su propio título.
    if (pathname.startsWith('/para/')) return;
    const meta = PAGE_META[pathname];
    const title = meta ? meta.title : 'Página no encontrada';
    document.title = pathname === '/' ? `Studio Lexair · ${title}` : `${title} · Studio Lexair`;
    const desc = document.querySelector('meta[name="description"]');
    if (desc && (meta?.description || pathname !== '/')) {
      desc.setAttribute('content', meta?.description ?? 'Página no encontrada en Studio Lexair.');
    }
    const isBazarRoute = pathname.startsWith('/bazar');
    const iconHref = isBazarRoute ? '/brand/logo-bazar-192.png' : '/icons/icon-192.png';
    const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const touchLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (iconLink) iconLink.href = iconHref;
    if (touchLink) touchLink.href = iconHref;
  }, [pathname]);
  const [scrolled, setScrolled] = useState(false);
  // El botón de WhatsApp empieza con el texto completo y, tras unos segundos, se encoge a solo el icono.
  const [waCompact, setWaCompact] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setWaCompact(true), 6000);
    return () => window.clearTimeout(t);
  }, []);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'));
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('lexair-theme', next); } catch { /* sin persistencia */ }
  };
  const location = useLocation();

  // Cierra el menú móvil al navegar y lleva la vista arriba (salvo que haya ancla).
  useEffect(() => {
    setOpen(false);
    if (!location.hash) window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);

  // La cabecera gana fondo y sombra al bajar.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const [installState, setInstallState] = useState(() => getInstallSnapshot(pathname));
  useEffect(() => {
    setInstallState(getInstallSnapshot(pathname));
    return subscribeInstall(() => setInstallState(getInstallSnapshot(pathname)));
  }, [pathname]);
  const showInstallBtn = !installState.installed && resolveAppChannel(pathname) !== 'private';

  // Cierra el menú con la tecla Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <header className={`site-header ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="container header-inner">
          <Logo isBazar={pathname.startsWith('/bazar')} />
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={open}
            aria-controls="site-nav"
            aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
            onClick={() => setOpen((v) => !v)}
          >
            <Icon name={open ? 'close' : 'menu'} size={22} />
          </button>
          <nav id="site-nav" className={`site-nav ${open ? 'is-open' : ''}`} aria-label="Principal">
            <ul>
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to}>{item.label}</NavLink>
                </li>
              ))}
              <MoreMenu showInstall={showInstallBtn} onOpenInstall={() => openInstallModal(pathname)} />
            </ul>
            <button
              type="button"
              className="btn btn--ghost btn--small cmdk-trigger"
              onClick={() => setCmdOpen(true)}
              aria-label="Abrir buscador rápido (Ctrl+K)"
              title="Buscar (Ctrl+K)"
            >
              <Icon name="search" size={15} />
              <span className="cmdk-trigger__kbd">Ctrl+K</span>
            </button>
            <a className="btn btn--whatsapp btn--small site-nav__cta" href={whatsappLink()} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
          </nav>
        </div>
      </header>
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} items={cmdItems} />
      <ControlMapModal open={ctrlOpen} onClose={() => setCtrlOpen(false)} scopeTitle="Web y Herramientas" controls={globalControls} />

      <button
        type="button"
        className="theme-toggle"
        onClick={toggleTheme}
        aria-pressed={theme === 'light'}
        aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
      >
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={20} />
      </button>

      <a
        className={`wa-float${waCompact ? ' wa-float--compact' : ''}`}
        onMouseEnter={() => setWaCompact(false)}
        onFocus={() => setWaCompact(false)}
        href={whatsappLink('Hola, quiero información sobre un proyecto con Studio Lexair.')}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Escribir a Studio Lexair por WhatsApp"
      >
        <Icon name="whatsapp" size={22} /> <span className="wa-float__label">Escribir por WhatsApp</span>
      </a>

      <SiteAds projectSlug={pathname.startsWith('/stockdesk') ? 'stockdesk' : 'studiolexair'} slot="floating" />

      {pathname !== '/' && <BackBar />}
      <main id="contenido" tabIndex={-1}>
        <Outlet />
        <SiteAds projectSlug={pathname.startsWith('/stockdesk') ? 'stockdesk' : 'studiolexair'} slot="inline" />
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div className="footer-brand">
            <Logo />
            <p className="footer-brand__desc">
              Yolexis | StudioLexair · Páginas web, catálogos, bots e IA y sistemas hechos a la medida de tu negocio.
            </p>
            <div className="footer-actions">
              <Link className="btn btn--whatsapp btn--small" to="/contacto">
                Hablemos de tu proyecto
              </Link>
              {showInstallBtn && (
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={() => openInstallModal(pathname)}
                >
                  <Icon name="download" size={15} /> Instalar app
                </button>
              )}
            </div>
            <div className="footer-community" aria-label="Comunidad en WhatsApp">
              <a className="footer-pill" href={COMMUNITY_LINKS.channel} target="_blank" rel="noopener noreferrer">
                <Icon name="whatsapp" size={14} /> Canal oficial
              </a>
              <a className="footer-pill" href={COMMUNITY_LINKS.community} target="_blank" rel="noopener noreferrer">
                <Icon name="users" size={14} /> Comunidad
              </a>
            </div>
          </div>

          <div className="footer-col">
            <h2 className="footer-title">Contacto</h2>
            <ul className="footer-contact" data-copiable="true">
              <li>
                <span className="footer-contact__icon" aria-hidden="true"><Icon name="whatsapp" size={16} /></span>
                <div>
                  <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">{BRAND.whatsappDisplay}</a>
                  <span className="footer-contact__meta">Respuesta en el día</span>
                </div>
              </li>
              <li>
                <span className="footer-contact__icon" aria-hidden="true"><Icon name="mail" size={16} /></span>
                <div>
                  <a href={`mailto:${BRAND.email}`}>{BRAND.email}</a>
                  <span className="footer-contact__meta">Consultas y soporte</span>
                </div>
              </li>
              <li>
                <span className="footer-contact__icon" aria-hidden="true"><Icon name="globe" size={16} /></span>
                <div>
                  <Link to="/bazar">studiolexair.ddns.net/bazar</Link>
                  <span className="footer-contact__meta">Bazar oficial · 7 días gratis</span>
                </div>
              </li>
            </ul>
          </div>

          <div className="footer-col">
            <h2 className="footer-title">Explorar</h2>
            <ul className="footer-links">
              <li><Link to="/bazar">Bazar Studio Lexair</Link></li>
              <li><Link to="/servicios">Servicios</Link></li>
              <li><Link to="/portafolio">Portafolio</Link></li>
              <li><Link to="/stockdesk">StockDesk</Link></li>
              <li><Link to="/planes">Soluciones y precios</Link></li>
              <li><Link to="/proceso">Proceso</Link></li>
              <li><Link to="/embajadores">Embajadores</Link></li>
              <li><Link to="/colaboradores">Colaboradores</Link></li>
              <li><Link to="/resumen">Resumen comercial</Link></li>
              <li><Link to="/faq">Preguntas frecuentes</Link></li>
              <li><Link to="/condiciones">Condiciones</Link></li>
              <li><Link to="/privacidad">Aviso de privacidad</Link></li>
            </ul>
          </div>
        </div>
        <div className="container footer-bottom">
          <small>© {new Date().getFullYear()} Yolexis | StudioLexair. Todos los derechos reservados.</small>
          <small className="footer-bottom__note">Desarrollo digital a tu medida · Cuba</small>
        </div>
      </footer>

      {!pathname.startsWith('/para/') && !pathname.startsWith('/contrato/') && (
        <div className="mobile-sticky-bar" role="region" aria-label="Accesos rápidos móviles">
          <Link to="/planes" className="btn btn--ghost btn--small">Ver planes</Link>
          <a
            href={whatsappLink('Hola Yolexis, te escribo desde el acceso rápido de StudioLexair.')}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--whatsapp btn--small"
          >
            <Icon name="whatsapp" size={15} /> Consultar ahora
          </a>
        </div>
      )}
    </div>
  );
}
