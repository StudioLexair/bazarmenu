import { useEffect, useMemo, useState } from 'react';
import { TEMPLATES } from '../editor/templates';
import { setRobots } from '../lib/pageMeta';
import './templates.css';

const TEMPLATE_GROUPS: { id: string; label: string; slugs: string[] }[] = [
  { id: 'all', label: 'Todos (12)', slugs: [] },
  { id: 'moda', label: 'Moda y belleza', slugs: ['tienda-ropa', 'tienda-zapatos', 'joyeria', 'unas', 'barberia', 'cosmetica'] },
  { id: 'comida', label: 'Gastronomía', slugs: ['reposteria', 'tienda-dulces', 'restaurante'] },
  { id: 'hogar', label: 'Hogar y regalos', slugs: ['electrodomesticos', 'ferreteria', 'floristeria'] },
];

export function TemplatesPage() {
  const [group, setGroup] = useState('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    document.title = 'Ejemplos de catálogos · Studio Lexair';
    setRobots('index, follow');
  }, []);

  const visible = useMemo(() => {
    const activeGroup = TEMPLATE_GROUPS.find((g) => g.id === group);
    const q = query.trim().toLowerCase();
    return TEMPLATES.filter((t) => {
      if (activeGroup && activeGroup.slugs.length > 0 && !activeGroup.slugs.includes(t.slug)) return false;
      if (!q) return true;
      return `${t.category} ${t.name} ${t.headline} ${t.description}`.toLowerCase().includes(q);
    });
  }, [group, query]);

  return (
    <main className="templates">
      <header className="templates-bar">
        <a href="/">STUDIO LEXAIR</a>
        <div className="templates-bar__links">
          <a href="/planes">Ver planes</a>
          <a href="/editor">Abrir editor ↗</a>
        </div>
      </header>

      <div className="templates-hero">
        <div>
          <p className="templates-eyebrow">DISEÑADO PARA TU NEGOCIO</p>
          <h1>
            Tu idea merece
            <br />
            <em>una gran vitrina.</em>
          </h1>
          <p>
            Explora 12 catálogos interactivos con carrito, ofertas, buscador y horario incluidos. Pruébalos en vivo o
            personaliza uno en minutos.
          </p>
          <div className="templates-hero__ctas">
            <a href="#coleccion" className="templates-action">
              Explorar plantillas ↓
            </a>
            <a href="/editor" className="templates-action templates-action--ghost">
              Crear desde cero
            </a>
          </div>
        </div>
        <div className="templates-hero-image" aria-hidden="true">
          <img src="/plantillas/ropa.jpg" alt="" />
          <span>
            HECHO PARA TI
            <br />
            <b>12 ideas para empezar</b>
          </span>
        </div>
      </div>

      <section className="templates-collection" id="coleccion">
        <div className="templates-section-head">
          <div>
            <p className="templates-eyebrow">UNA IDEA PARA CADA NEGOCIO</p>
            <h2>Encuentra tu estilo</h2>
          </div>
          <p>Ejemplos editables · imágenes y precios ilustrativos</p>
        </div>

        <div className="templates-controls">
          <div className="templates-filters" role="group" aria-label="Filtrar por sector">
            {TEMPLATE_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`templates-chip${group === g.id ? ' is-on' : ''}`}
                aria-pressed={group === g.id}
                onClick={() => setGroup(g.id)}
              >
                {g.label}
              </button>
            ))}
          </div>
          <label className="templates-search">
            <span className="sr-only">Buscar plantilla</span>
            <input
              type="search"
              placeholder="Buscar rubro o estilo…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        {visible.length === 0 ? (
          <p className="templates-empty" role="status">
            No encontramos plantillas con esa búsqueda. Prueba otro rubro o vuelve a mostrar las 12 opciones.
          </p>
        ) : (
          <div className="templates-grid">
            {visible.map((t) => (
              <article key={t.slug} className="template-card">
                <a href={`/catalogo/plantilla/${t.slug}`} aria-label={`Ver ejemplo de ${t.category}`}>
                  <img src={`/plantillas/${t.image}.jpg`} alt="" loading="lazy" />
                  <div>
                    <p className="templates-eyebrow">{t.category}</p>
                    <h3>{t.name}</h3>
                    <p className="template-card__desc">{t.description}</p>
                    <span>
                      Ver catálogo interactivo <b>↗</b>
                    </span>
                  </div>
                </a>
                <div className="template-card__actions">
                  <a href={`/editor?plantilla=${t.slug}`}>Personalizar en editor</a>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className="templates-footer">
        <p>Tu catálogo, a tu manera.</p>
        <a href="/editor">Comenzar a diseñar ↗</a>
        <small>
          Ejemplos de demostración; no representan negocios ni precios reales. Fotos de ferretería:{' '}
          <a href="https://www.pexels.com/photo/professional-joiner-with-electric-screwdriver-5974354/">
            Ono Kosuki / Pexels
          </a>
          ; cosmética:{' '}
          <a href="https://www.pexels.com/photo/a-person-holding-a-bottle-with-dropper-6767822/">
            Misolo Cosmetic / Pexels
          </a>
          . Las demás imágenes son generadas con IA.
        </small>
      </footer>
    </main>
  );
}
