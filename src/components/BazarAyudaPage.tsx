import { Link } from 'react-router-dom';
import { bazarSupportLink as whatsappLink, isOfficialBazar } from '../lib/bazarSupport';
import {
  BAZ_PER_BAZR_RATIO,
  BAZ_STARTER_TOKENS,
  BAZAR_DAILY_RATE,
  BAZAR_RECHARGE_PACKAGES,
  BAZAR_STARTER_TOKENS,
  BAZAR_UNIT_REF_PRICE,
  formatTokenRefMoney,
} from '../lib/bazar';
import { bazarPath } from '../lib/bazarHost';
import { BazarFooter, BazarSubHeader, useBazarHead } from './BazarChrome';
import { BazTokenIcon, BazrTokenIcon } from './BazarVisualControls';

export function BazarAyudaPage() {
  useBazarHead('Ayuda y Economía de Tokens BAZR / BAZ · Bazar');

  return (
    <div className="bazar-market">
      <BazarSubHeader title="Bazar" subtitle="Guía de tokens BAZR y BAZ" />

      <main className="bazar-main">
        <div className="container bazar-help-wrap">
          <div className="bazar-help-hero">
            <span className="bazar-pill-sky">Centro de ayuda · Tokenómica acumulativa</span>
            <h1>Cómo funciona Bazar y su Sistema de Créditos de Permanencia</h1>
            <p>
              Todo lo que necesitas saber sobre nuestros dos tokens acumulativos (BAZR y BAZ), con saldo de herramientas acumulativo y sin caducidad.
            </p>
          </div>

          <div className="bazar-help-grid">
            <article className="bazar-help-card">
              <h2 className="bazar-token-inline">
                <BazrTokenIcon size={20} /> 1. Bono inicial doble (700 BAZR + 7,000 BAZ)
              </h2>
              <p>
                Al crear tu primer negocio, tras verificar tu correo, recibes una sola vez <strong>{BAZAR_STARTER_TOKENS.toLocaleString('es-ES')} BAZR</strong> (7 días de visibilidad a <strong>{BAZAR_DAILY_RATE} BAZR/día</strong>) más <strong>{BAZ_STARTER_TOKENS.toLocaleString('es-ES')} BAZ</strong> acumulativos para herramientas y Modo Agente Pro.
              </p>
            </article>

            <article className="bazar-help-card">
              <h2 className="bazar-token-inline">
                <BazTokenIcon size={20} /> 2. Compra acumulativa y relación 1 BAZR = {BAZ_PER_BAZR_RATIO} BAZ
              </h2>
              <p>
                Compras la cantidad de tokens que necesites a tasa de referencia <strong>{formatTokenRefMoney(BAZAR_UNIT_REF_PRICE)} / BAZR</strong>. Por ejemplo, <strong>3,000 BAZR</strong> ($2,500) cubren 30 días y te acreditan automáticamente <strong>+30,000 BAZ</strong> (1,000 BAZ/día) que nunca caducan ni se reinician.
              </p>
            </article>

            <article className="bazar-help-card">
              <h2>3. Paquetes acumulativos de referencia</h2>
              <ul>
                {BAZAR_RECHARGE_PACKAGES.map((pk) => (
                  <li key={pk.id}>
                    <strong>{pk.label}:</strong> {formatTokenRefMoney(pk.priceRef)} · +{pk.bazBonus.toLocaleString('es-ES')} BAZ · +{pk.daysAdded} días
                  </li>
                ))}
              </ul>
            </article>

            <article className="bazar-help-card">
              <h2>4. Catálogo propio, Modo Agente o enlace externo</h2>
              <p>
                Puedes usar el catálogo nativo del Bazar (categorías, variantes, múltiples monedas, carrito con envío a WhatsApp + copia en tu panel), preparar cambios con Modo Agente Pro (tú revisas y apruebas cada propuesta antes de que se aplique o se cobre) o conectar tu tienda web externa.
              </p>
            </article>
          </div>

          <div className="bazar-help-cta">
            <Link to={bazarPath('/registro')} className="btn bazar-btn-sky">Registrar mi negocio</Link>
            <a
              href={whatsappLink('Hola Studio Lexair, tengo una consulta sobre los tokens BAZR y BAZ de Bazar.')}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--ghost"
            >
              {isOfficialBazar ? "Contactar soporte de Bazar" : "Escribir por WhatsApp"}
            </a>
          </div>
        </div>
      </main>

      <BazarFooter showAds={false} />
    </div>
  );
}
