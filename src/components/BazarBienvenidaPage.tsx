import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BazarFooter, BazarSubHeader, useBazarHead } from './BazarChrome';
import { Icon } from './Icon';

export function BazarBienvenidaPage() {
  useBazarHead('¡Bienvenido a Bazar Studio Lexair!');
  const [params] = useSearchParams();
  const slug = params.get('s') || 'mi-tienda';
  const name = params.get('n') || slug.toUpperCase();
  const [copied, setCopied] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://studiolexair.ddns.net';
  const fullUrl = `${origin}/bazar/tienda/${slug}`;

  const copyLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(fullUrl).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      });
    }
  };

  return (
    <div className="bazar-market">
      <BazarSubHeader
        title="Bazar Studio Lexair"
        subtitle="Registro completado"
        right={<Link to="/bazar/panel" className="btn bazar-btn-sky btn--small">Ir a mi panel</Link>}
      />

      <main className="bazar-auth-main">
        <div className="container">
          <section className="bazar-welcome-card">
            <div className="bazar-welcome-badge">
              <Icon name="check" size={32} />
            </div>
            <span className="bazar-pill-sky">7 días gratis activados · Saldo inicial $583.33 CUP</span>
            <h1>¡Ya eres parte de Bazar Studio Lexair!</h1>
            <p className="bazar-welcome-lead">
              Tu negocio <strong>{name}</strong> ya tiene su enlace reservado y créditos de permanencia activos para aparecer en el catálogo público.
            </p>

            <div className="bazar-welcome-linkbox">
              <span>Tu enlace público:</span>
              <code>{fullUrl}</code>
              <button type="button" className="btn btn--ghost btn--small" onClick={copyLink}>
                {copied ? 'Copiado' : 'Copiar enlace'}
              </button>
            </div>

            <div className="bazar-welcome-actions">
              <Link to="/bazar/panel" className="btn bazar-btn-sky">
                Comenzar a editar mi catálogo
              </Link>
              <Link to={`/bazar/tienda/${slug}`} className="btn btn--ghost">
                Ver mi vitrina pública <Icon name="external" size={14} />
              </Link>
            </div>

            <p className="bazar-welcome-note">
              Sube tu logotipo, fija tu dirección en el mapa y publica tus primeros productos para aparecer en el inicio del Bazar.
            </p>
          </section>
        </div>
      </main>

      <BazarFooter showAds={false} />
    </div>
  );
}
