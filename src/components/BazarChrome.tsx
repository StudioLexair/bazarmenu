import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import logoBazarInline from '../assets/logo-bazar-square-256.webp?inline';
import { bazarSupportLink as whatsappLink, isOfficialBazar } from '../lib/bazarSupport';
import { bazarPath, isStandaloneBazarHost } from '../lib/bazarHost';
import { BazarIcon as Icon } from './BazarIcon';
import { SiteAds } from './SiteAds';

export function useBazarHead(title: string) {
  useEffect(() => {
    document.title = title;
    const html = document.documentElement;
    const prevScheme = html.style.colorScheme;
    html.style.colorScheme = 'light';
    const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const touchLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (iconLink) iconLink.href = '/brand/logo-bazar-192.png';
    if (touchLink) touchLink.href = '/brand/logo-bazar-192.png';
    return () => {
      html.style.colorScheme = prevScheme;
      if (iconLink) iconLink.href = '/icons/icon-192.png';
      if (touchLink) touchLink.href = '/icons/icon-192.png';
    };
  }, [title]);
}

export function BazarSubHeader({
  title = 'Bazar',
  subtitle = 'Catálogos y negocios verificados',
  right,
}: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <header className="bazar-market-top">
      <div className="container">
        <div className="bazar-top-bar">
          <Link to={bazarPath('/')} className="bazar-brand-pill" aria-label="Inicio de Bazar">
            <img src={logoBazarInline} alt="Logo Bazar" width={40} height={40} className="bazar-brand-pill__img" />
            <div>
              <span className="bazar-top-title" style={{ display: 'block' }}>{title}</span>
              <p className="bazar-top-sub">{subtitle}</p>
            </div>
          </Link>
          <nav className="bazar-top-actions" aria-label="Navegación de Bazar">
            {right ?? (
              <>
                <Link to={bazarPath('/')} className="btn btn--ghost btn--small">Explorar Bazar</Link>
                <Link to={bazarPath('/acceder')} className="btn btn--ghost btn--small">Acceder</Link>
                <Link to={bazarPath('/registro')} className="btn bazar-btn-sky btn--small">+ Publicar negocio</Link>
              </>
            )}
          </nav>
        </div>
      </div>
    </header>
  );
}

export function BazarFooter({ showAds = true }: { showAds?: boolean }) {
  const standalone = isStandaloneBazarHost();
  return (
    <>
      {showAds && !isOfficialBazar && <SiteAds projectSlug="bazarmenu" slot="inline" />}

      <footer className="bazar-footer bazar-footer--rich">
        <div className="container bazar-footer__grid">
          <div className="bazar-footer__col-brand">
            <Link to={bazarPath('/')} className="bazar-footer__brand">
              <img src={logoBazarInline} alt="" width={38} height={38} />
              <div>
                <strong>Bazar</strong>
                <span>Catálogo digital y vitrina comercial</span>
              </div>
            </Link>
            <p className="bazar-footer__desc">
              Herramienta rápida y clara para crear tu catálogo online, recibir pedidos por WhatsApp y atraer clientes desde todo el Bazar.
            </p>
          </div>

          <div className="bazar-footer__col">
            <h3>¿Quieres estar en el Bazar?</h3>
            <ul>
              <li><Link to={bazarPath('/registro')}>Registra tu negocio ahora</Link></li>
              <li><Link to={bazarPath('/acceder')}>Acceder a mi panel</Link></li>
              <li>
                <a href={whatsappLink('Hola Studio Lexair, quiero asesoría para publicar mi negocio en el Bazar.')} target="_blank" rel="noopener noreferrer">
                  {isOfficialBazar ? 'Soporte de Bazar' : 'Contacta por WhatsApp'}
                </a>
              </li>
              <li><Link to={bazarPath('/ayuda')}>Créditos de permanencia</Link></li>
            </ul>
          </div>

          <div className="bazar-footer__col">
            <h3>¿Necesitas ayuda?</h3>
            <ul>
              <li><Link to={bazarPath('/ayuda')}>Guía para gestionar tu negocio</Link></li>
              <li><Link to="/condiciones">Condiciones del servicio</Link></li>
              <li>
                {isOfficialBazar ? <Link to="/soporte">Soporte oficial de Bazar</Link> : standalone ? (
                  <a href="https://studiolexair.ddns.net/" target="_blank" rel="noopener noreferrer">
                    Desarrollado por Studio Lexair
                  </a>
                ) : (
                  <Link to="/">Desarrollado por Studio Lexair</Link>
                )}
              </li>
            </ul>
          </div>
        </div>

        <div className="container bazar-footer__bottom">
          <span>© {new Date().getFullYear()} Bazar · Todos los derechos reservados</span>
          <span>Sin comisiones por venta · Tu vitrina propia</span>
        </div>
      </footer>

      <a
        className="wa-float wa-float--compact"
        href={whatsappLink('Hola Yolexis, quiero publicar mi tienda en Bazar.')}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={isOfficialBazar ? "Contactar soporte de Bazar" : "Escribir a Bazar por WhatsApp"}
      >
        <Icon name={isOfficialBazar ? "mail" : "whatsapp"} size={22} /> <span className="wa-float__label">{isOfficialBazar ? "Soporte" : "WhatsApp"}</span>
      </a>

      {showAds && !isOfficialBazar && <SiteAds projectSlug="bazarmenu" slot="floating" />}
    </>
  );
}
