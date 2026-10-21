import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BRAND, COMMUNITY_LINKS, whatsappLink } from '../content';
import { PwaStatus } from './PwaStatus';

const NAV_ITEMS = [
  { to: '/', label: 'Inicio', end: true },
  { to: '/servicios', label: 'Servicios' },
  { to: '/portafolio', label: 'Portafolio' },
  { to: '/planes', label: 'Planes' },
  { to: '/comparacion', label: 'Comparación' },
  { to: '/proceso', label: 'Proceso' },
  { to: '/condiciones', label: 'Condiciones' },
  { to: '/faq', label: 'FAQ' },
  { to: '/contacto', label: 'Contacto' },
];

export function Logo() {
  return (
    <Link to="/" className="brand" aria-label={`${BRAND.name}, ir al inicio`}>
      <img src="/brand/logo-square-256.png" alt="" width={40} height={40} className="brand__icon" />
      <span className="brand__text">
        STUDIO <strong>LEXAIR</strong>
      </span>
    </Link>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'));
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('lexair-theme', next); } catch { /* sin persistencia */ }
  };
  const location = useLocation();

  // Cierra el menú móvil al navegar.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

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
      <header className="site-header">
        <div className="container header-inner">
          <Logo />
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={open}
            aria-controls="site-nav"
            aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
            onClick={() => setOpen((v) => !v)}
          >
            <span aria-hidden="true">{open ? '✕' : '☰'}</span>
          </button>
          <nav id="site-nav" className={`site-nav ${open ? 'is-open' : ''}`} aria-label="Principal">
            <ul>
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
            <a className="btn btn--whatsapp btn--small" href={whatsappLink()} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
          </nav>
        </div>
      </header>

      <button
        type="button"
        className="theme-toggle"
        onClick={toggleTheme}
        aria-pressed={theme === 'light'}
        aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
      >
        <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
      </button>

      <PwaStatus />

      <main id="contenido" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <Logo />
            <p className="muted">{BRAND.claim}</p>
          </div>
          <div>
            <h2 className="footer-title">Contacto</h2>
            <p>
              WhatsApp: <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">{BRAND.whatsappDisplay}</a>
            </p>
            <p className="muted">Respuesta el mismo día o al siguiente.</p>
            <p>
              <a href={COMMUNITY_LINKS.channel} target="_blank" rel="noopener noreferrer">Canal de WhatsApp</a>
            </p>
            <p>
              <a href={COMMUNITY_LINKS.community} target="_blank" rel="noopener noreferrer">Comunidad de WhatsApp</a>
            </p>
          </div>
          <div>
            <h2 className="footer-title">Explorar</h2>
            <ul className="footer-links">
              <li><Link to="/servicios">Servicios</Link></li>
              <li><Link to="/planes">Planes y precios</Link></li>
              <li><Link to="/resumen">Resumen comercial</Link></li>
              <li><Link to="/formulario">Formulario inicial</Link></li>
              <li><Link to="/faq">Preguntas frecuentes</Link></li>
              <li><Link to="/condiciones">Condiciones</Link></li>
              <li><Link to="/privacidad">Aviso de privacidad</Link></li>
            </ul>
          </div>
        </div>
        <div className="container footer-bottom">
          <small>© {new Date().getFullYear()} Studio Lexair. Todos los derechos reservados.</small>
        </div>
      </footer>
    </div>
  );
}
