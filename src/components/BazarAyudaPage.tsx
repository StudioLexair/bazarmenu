import { Link } from 'react-router-dom';
import { formatCup } from '../data/repo';
import { BAZAR_PRICING } from '../data/solutions';
import { whatsappLink } from '../content';
import { BazarFooter, BazarSubHeader, useBazarHead } from './BazarChrome';

export function BazarAyudaPage() {
  useBazarHead('Ayuda y Sistema de Permanencia · Bazar Studio Lexair');

  return (
    <div className="bazar-market">
      <BazarSubHeader title="Bazar Studio Lexair" subtitle="Guía de uso y créditos" />

      <main className="bazar-main">
        <div className="container bazar-help-wrap">
          <div className="bazar-help-hero">
            <span className="bazar-pill-sky">Centro de ayuda</span>
            <h1>Cómo funciona Bazar Studio Lexair y su Sistema de Créditos de Permanencia</h1>
            <p>
              Todo lo que necesitas saber para activar tu tienda, cobrar sin comisiones y mantener tu catálogo visible todos los días.
            </p>
          </div>

          <div className="bazar-help-grid">
            <article className="bazar-help-card">
              <h2>1. ¿Cómo funciona la prueba gratis de 7 días?</h2>
              <p>
                Al registrar tu negocio recibes automáticamente <strong>$583.33 CUP de saldo de bienvenida</strong> equivalentes a 7 días completos a razón de <strong>$83.33 CUP/día</strong>. No necesitas tarjeta ni pago previo.
              </p>
            </article>

            <article className="bazar-help-card">
              <h2>2. ¿Qué pasa cuando baja el saldo?</h2>
              <p>
                Cuando te quedan <strong>3 días o menos</strong>, tu panel muestra el aviso <em>Por vencer</em> en tono ámbar para que recargues a tiempo. Si llega a <strong>$0.00 CUP</strong>, tu vitrina se pausa temporalmente en el directorio público sin borrar ninguno de tus productos ni pedidos; en cuanto recargas, vuelve a estar activa al segundo.
              </p>
            </article>

            <article className="bazar-help-card">
              <h2>3. Ciclos y descuentos por recarga anticipada</h2>
              <ul>
                {BAZAR_PRICING.cycles.map((c) => (
                  <li key={c.id}>
                    <strong>{c.label}:</strong> {formatCup(c.totalCup)} ({formatCup(c.monthlyEqCup)}/mes){c.savingCup > 0 ? ` · Ahorras ${formatCup(c.savingCup)}` : ''}
                  </li>
                ))}
              </ul>
            </article>

            <article className="bazar-help-card">
              <h2>4. Catálogo propio o enlace a tu web</h2>
              <p>
                Puedes usar el catálogo nativo del Bazar (categorías, variantes, precios CUP/USD, carrito con envío a WhatsApp + copia en tu panel) o conectar tu tienda web externa si ya cuentas con una propia.
              </p>
            </article>
          </div>

          <div className="bazar-help-cta">
            <Link to="/bazar/registro" className="btn bazar-btn-sky">Registrar mi negocio (7 días gratis)</Link>
            <a
              href={whatsappLink('Hola Yolexis, tengo una consulta sobre el sistema de créditos de Bazar Studio Lexair.')}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--ghost"
            >
              Escribir por WhatsApp
            </a>
          </div>
        </div>
      </main>

      <BazarFooter showAds={false} />
    </div>
  );
}
