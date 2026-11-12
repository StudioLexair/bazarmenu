import { useEffect } from 'react';
import { TEMPLATES } from '../editor/templates';
import { setRobots } from '../lib/pageMeta';
import './templates.css';

export function TemplatesPage() {
  useEffect(() => { document.title = 'Ejemplos de catálogos · Studio Lexair'; setRobots('index, follow'); }, []);
  return <main className="templates">
    <header className="templates-bar"><a href="/">STUDIO LEXAIR</a><a href="/editor">Abrir editor ↗</a></header>
    <div className="templates-hero"><div><p className="templates-eyebrow">DISEÑADO PARA TU NEGOCIO</p><h1>Tu idea merece<br/><em>una gran vitrina.</em></h1><p>Explora catálogos de ejemplo y elige una base para crear el tuyo. Cambia las fotos, los precios y cada detalle a tu manera.</p><a href="#coleccion" className="templates-action">Explorar plantillas ↓</a></div><div className="templates-hero-image" aria-hidden="true"><img src="/plantillas/ropa.jpg" alt=""/><span>HECHO PARA TI<br/><b>12 ideas para empezar</b></span></div></div>
    <section className="templates-collection" id="coleccion"><div className="templates-section-head"><div><p className="templates-eyebrow">UNA IDEA PARA CADA NEGOCIO</p><h2>Encuentra tu estilo</h2></div><p>Ejemplos editables · imágenes y precios ilustrativos</p></div>
      <div className="templates-grid">{TEMPLATES.map(t => <article key={t.slug} className="template-card"><a href={`/catalogo/plantilla/${t.slug}`} aria-label={`Ver ejemplo de ${t.category}`}><img src={`/plantillas/${t.image}.jpg`} alt="" loading="lazy"/><div><p className="templates-eyebrow">{t.category}</p><h3>{t.name}</h3><span>Ver catálogo <b>↗</b></span></div></a></article>)}</div>
    </section><footer className="templates-footer"><p>Tu catálogo, a tu manera.</p><a href="/editor">Comenzar a diseñar ↗</a><small>Ejemplos de demostración; no representan negocios ni precios reales. Fotos de ferretería: <a href="https://www.pexels.com/photo/professional-joiner-with-electric-screwdriver-5974354/">Ono Kosuki / Pexels</a>; cosmética: <a href="https://www.pexels.com/photo/a-person-holding-a-bottle-with-dropper-6767822/">Misolo Cosmetic / Pexels</a>. Las demás imágenes son generadas con IA.</small></footer>
  </main>;
}
