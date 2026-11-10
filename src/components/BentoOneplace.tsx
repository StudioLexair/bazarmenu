// Bloque «Tu web en un solo lugar»: bento con mockup central y tres piezas, más acceso al copiloto.
import { useState } from 'react';
import { Reveal } from './Reveal';
import { StudioLiveCustomizer } from './StudioLiveCustomizer';
import '../bento-copiloto.css';

function Mockup() {
  return (
    <svg className="bento__mock" viewBox="0 0 360 260" role="img" aria-label="Vista de tu web con catálogo, pedidos y estadísticas en un solo panel" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="bm-g" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#0ea5b7" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="348" height="248" rx="16" fill="#0f172a" stroke="#1e293b" />
      <rect x="6" y="6" width="348" height="30" rx="16" fill="#111c33" />
      <circle cx="22" cy="21" r="4" fill="#f87171" />
      <circle cx="34" cy="21" r="4" fill="#fbbf24" />
      <circle cx="46" cy="21" r="4" fill="#34d399" />
      <rect x="70" y="14" width="150" height="14" rx="7" fill="#1e293b" />
      <rect x="20" y="50" width="150" height="22" rx="6" fill="url(#bm-g)" opacity="0.9" />
      <rect x="20" y="82" width="110" height="8" rx="4" fill="#334155" />
      <rect x="20" y="96" width="84" height="8" rx="4" fill="#334155" />
      <rect x="20" y="118" width="100" height="56" rx="8" fill="#16233d" />
      <rect x="128" y="118" width="100" height="56" rx="8" fill="#16233d" />
      <rect x="236" y="118" width="100" height="56" rx="8" fill="#16233d" />
      <rect x="28" y="126" width="84" height="26" rx="5" fill="#1e3a5f" />
      <rect x="136" y="126" width="84" height="26" rx="5" fill="#1e3a5f" />
      <rect x="244" y="126" width="84" height="26" rx="5" fill="#1e3a5f" />
      <rect x="28" y="158" width="46" height="6" rx="3" fill="#64748b" />
      <rect x="136" y="158" width="46" height="6" rx="3" fill="#64748b" />
      <rect x="244" y="158" width="46" height="6" rx="3" fill="#64748b" />
      <polyline points="20,236 60,214 100,222 140,196 180,204 220,184 260,190 300,170 340,176" fill="none" stroke="url(#bm-g)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function BentoOneplace() {
  const [open, setOpen] = useState(false);
  return (
    <section className="section bento-section" aria-labelledby="bento-title">
      <div className="container">
        <Reveal>
          <header className="bento-head">
            <p className="eyebrow">Todo en un solo lugar</p>
            <h2 id="bento-title">Tu web en un solo lugar</h2>
            <p className="lead">Catálogo, pedidos, clientes y tu presencia digital conectados desde un mismo panel.</p>
          </header>
        </Reveal>
        <div className="bento">
          <article className="bento__card bento__card--a">
            <h3>Todo centralizado</h3>
            <p>Productos, pedidos, WhatsApp y tu código QR se gestionan desde un único panel. Sin hojas de cálculo sueltas.</p>
          </article>
          <div className="bento__center">
            <Mockup />
          </div>
          <article className="bento__card bento__card--b">
            <h3>Propiedad total</h3>
            <p>Tu dominio, tus datos y tu contenido son tuyos. No dependes de una plataforma que pueda cambiar sus reglas.</p>
          </article>
          <article className="bento__card bento__card--c">
            <h3>Velocidad PWA</h3>
            <p>Se instala desde el navegador como una app, carga rápido y sigue funcionando cuando la conexión falla.</p>
          </article>
          <div className="bento__cta">
            <button type="button" className="btn btn--primary" onClick={() => setOpen(true)}>Diseña tu web con el copiloto</button>
          </div>
        </div>
      </div>
      <StudioLiveCustomizer open={open} onClose={() => setOpen(false)} />
    </section>
  );
}
