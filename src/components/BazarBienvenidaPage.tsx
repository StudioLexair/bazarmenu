import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { bazarPath } from '../lib/bazarHost';
import { BazarFooter, BazarSubHeader, useBazarHead } from './BazarChrome';
import { BazTokenIcon, BazrTokenIcon } from './BazarVisualControls';
import { BazarIcon as Icon } from './BazarIcon';

export function BazarBienvenidaPage() {
  useBazarHead('¡Bienvenido a Bazar!');
  const [params] = useSearchParams();
  const slug = params.get('s') || 'mi-tienda';
  const name = params.get('n') || slug.toUpperCase();
  // Additional businesses of an account do not receive the welcome balance again (bono=0).
  const withBonus = params.get('bono') !== '0';
  const [copied, setCopied] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://bazar.ddns.net';
  const storeRel = bazarPath(`/${slug}`);
  const fullUrl = `${origin}${storeRel}`;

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
        title="Bazar"
        subtitle="Registro completado"
        right={<Link to={bazarPath('/panel')} className="btn bazar-btn-sky btn--small">Ir a mi panel</Link>}
      />

      <main className="bazar-auth-main">
        <div className="container">
          <section className="bazar-welcome-card">
            <div className="bazar-welcome-badge">
              <Icon name="check" size={32} />
            </div>
            {withBonus ? (
              <span className="bazar-pill-sky bazar-token-inline">
                <BazrTokenIcon size={16} /> Cuenta activada · 700 BAZR (7 días) + <BazTokenIcon size={16} /> 7,000 BAZ
              </span>
            ) : (
              <span className="bazar-pill-sky bazar-token-inline">Negocio adicional creado · sin bono de bienvenida</span>
            )}
            <h1>¡Ya eres parte de Bazar!</h1>
            <p className="bazar-welcome-lead">
              {withBonus ? (
                <>Tu negocio <strong>{name}</strong> ya tiene su enlace reservado con <strong>700 BAZR</strong> de visibilidad (100/día) y <strong>7,000 BAZ</strong> acumulativos para personalizar el diseño, editar y usar el Modo Agente.</>
              ) : (
                <>Tu negocio <strong>{name}</strong> ya tiene su enlace reservado. El bono de bienvenida se entrega una sola vez por cuenta: recarga BAZR desde tu panel para publicarlo.</>
              )}
            </p>

            <div className="bazar-welcome-linkbox">
              <span>Tu enlace público:</span>
              <code>{fullUrl}</code>
              <button type="button" className="btn btn--ghost btn--small" onClick={copyLink}>
                {copied ? 'Copiado' : 'Copiar enlace'}
              </button>
            </div>

            <div className="bazar-welcome-actions">
              <Link to={bazarPath('/panel')} className="btn bazar-btn-sky">
                Comenzar a editar mi catálogo
              </Link>
              <Link to={storeRel} className="btn btn--ghost">
                Ver mi vitrina pública <Icon name="external" size={14} />
              </Link>
            </div>

            <p className="bazar-welcome-note">
              Sube tu logotipo, fija tu dirección en el mapa y publica tus primeros productos para empezar a recibir pedidos.
            </p>
          </section>
        </div>
      </main>

      <BazarFooter showAds={false} />
    </div>
  );
}
