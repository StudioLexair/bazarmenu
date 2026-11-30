// Bloque «Tu web en un solo lugar»: visual plano limpio + 3 ventajas cortas + acceso al editor.
import { Reveal } from './Reveal';
import '../bento-copiloto.css';

export function BentoOneplace() {
  return (
    <section className="section bento-section" aria-labelledby="bento-title">
      <div className="container">
        <Reveal>
          <header className="bento-head">
            <p className="eyebrow">Todo en un solo lugar</p>
            <h2 id="bento-title">Tu web en un solo lugar</h2>
            <p className="lead">Catálogo, pedidos y clientes desde un mismo panel.</p>
          </header>
        </Reveal>
        <div className="bento">
          <article className="bento__card bento__card--a">
            <h3>Todo centralizado</h3>
            <p>Productos, pedidos, WhatsApp y QR sin hojas sueltas.</p>
          </article>
          <div className="bento__center">
            <img
              className="bento__mock"
              src="/brand/panel-central.webp"
              width={549}
              height={347}
              alt="Vista de catálogo, pedidos y evolución de ventas"
              loading="lazy"
              decoding="async"
            />
          </div>
          <article className="bento__card bento__card--b">
            <h3>Tu tienda a tu nombre</h3>
            <p>Tu marca, tus productos y tus datos quedan contigo; incluye enlace limpio o presencia en el Bazar.</p>
          </article>
          <article className="bento__card bento__card--c">
            <h3>Ligera en red lenta</h3>
            <p>Instalable como app (PWA) y rápida con datos móviles.</p>
          </article>
          <div className="bento__cta">
            <a className="btn btn--primary" href="/editor" target="_blank" rel="noopener noreferrer">Diseña tu web</a>
          </div>
        </div>
      </div>
    </section>
  );
}
