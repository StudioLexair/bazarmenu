import { useEffect, useMemo, useState } from 'react';
import { CategoryArt } from './Art';
import { Icon } from './Icon';
import { RepoViewer } from './RepoViewer';
import { PROJECT_CATEGORIES, type ProjectCategory, type RepoProject } from '../data/repo';
import { useProjects } from '../data/useRepoData';
import { isVerifiedListing, loadDirectoryOpens, matchesSearch } from '../lib/directory';

type Filter = 'Todos' | ProjectCategory;

const CASE_OUTCOMES: Record<string, { before: string; after: string }> = {
  'catamarca': { before: 'Solo fotos sueltas por chat', after: 'Catálogo web ordenado con carrito directo' },
  'pequemodas-jugueteria': { before: 'Pedidos manuales por mensajes', after: 'Tienda online con variantes CUP/USD y chat en vivo' },
  'yole-shop': { before: 'Catálogo disperso en fotos de chat', after: 'Tienda online para Cuba (+260 artículos) con buscador inteligente y WhatsApp' },
  'stockdesk': { before: 'Hojas manuales sin control de turnos', after: 'Inventario, ventas y kardex en tiempo real' },
  'stock-desk': { before: 'Hojas manuales sin control de turnos', after: 'Inventario, ventas y kardex en tiempo real' },
  'avs': { before: 'Sin página ni canal oficial verificable', after: 'Descarga directa APK + SHA-256 verificable' },
};

function caseOutcomeFor(p: RepoProject): { before: string; after: string } | null {
  if (CASE_OUTCOMES[p.slug]) return CASE_OUTCOMES[p.slug];
  if (!isVerifiedListing(p)) return null;
  if (p.category === 'Sistema BD / PWA') return { before: 'Control disperso en notas/chat', after: 'Base de datos en vivo y reportes rápidos' };
  if (p.category === 'Web + Bot') return { before: 'Respuestas lentas fuera de horario', after: 'Atención automatizada 24/7 + web propia' };
  return { before: 'Presencia solo en estados/chat', after: 'Enlace profesional con catálogo y pedido directo' };
}

// Repositorio en vivo: tarjetas de proyectos desde Supabase (con respaldo) y visor integrado.
// compact: vista resumida (solo destacados, sin filtros) para el resumen comercial.
export function Repository({ compact = false, showHeader = true }: { compact?: boolean; showHeader?: boolean }) {
  const all = useProjects();
  const projects = compact ? all.filter((p) => p.featured) : all;
  const [filter, setFilter] = useState<Filter>('Todos');
  const [open, setOpen] = useState<RepoProject | null>(() => {
    try {
      const slug = new URLSearchParams(window.location.search).get('ver');
      return slug ? (all.find((p) => p.slug === slug) ?? null) : null;
    } catch {
      return null;
    }
  });
  const [query, setQuery] = useState('');
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [opens, setOpens] = useState<Record<string, number>>({});

  useEffect(() => {
    if (compact) return;
    let alive = true;
    void loadDirectoryOpens().then((counts) => {
      if (alive) setOpens(counts);
    });
    return () => {
      alive = false;
    };
  }, [compact]);

  const categories = useMemo(
    () => PROJECT_CATEGORIES.filter((c) => projects.some((p) => p.category === c)),
    [projects],
  );
  const visible = projects
    .filter((p) => (filter === 'Todos' ? true : p.category === filter))
    .filter((p) => (onlyVerified ? isVerifiedListing(p) : true))
    .filter((p) => matchesSearch(p, query));
  const close = () => setOpen(null);

  return (
    <section id="repositorio" className={`section section--repo${compact ? ' section--compact' : ''}`} aria-labelledby="repo-title">
      <div className="container">
        {showHeader && (
          <header className="section-head section-head--center">
            <span className="eyebrow-pill">
              <Icon name="grid" size={14} /> Repositorio en vivo
            </span>
            <h2 id="repo-title" className="section-title">
              Pruébalo antes de elegir.
            </h2>
            <p className="lead">Abre cada proyecto aquí y míralo en móvil, tablet o PC.</p>
          </header>
        )}

        {!compact && (
          <div className="repo-toolbar">
            <div className="repo-search">
              <label htmlFor="repo-search-input" className="repo-search__label">Buscar por nombre o tipo de negocio</label>
              <div className="repo-search__box">
                <svg className="repo-search__icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  id="repo-search-input"
                  type="search"
                  className="repo-search__input"
                  placeholder="Ej.: cafetería, tienda, reservas"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <button type="button" className="repo-filter repo-filter--verified" aria-pressed={onlyVerified} onClick={() => setOnlyVerified((v) => !v)}>
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M12 2.5l2.7 6 6.5.6-4.9 4.3 1.4 6.4L12 16.6 6.3 19.8l1.4-6.4L2.8 9.1l6.5-.6z" fill="currentColor" />
                </svg>
                Solo verificados
              </button>
            </div>

            <div className="repo-filters" role="group" aria-label="Filtrar por tipo">
              <button type="button" className="repo-filter" aria-pressed={filter === 'Todos'} onClick={() => setFilter('Todos')}>
                Todos
              </button>
              {categories.map((c) => (
                <button key={c} type="button" className="repo-filter" aria-pressed={filter === c} onClick={() => setFilter(c)}>
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        {visible.length === 0 && (
          <p className="repo-empty" role="status">No encontramos proyectos con ese texto. Prueba otra palabra o quita el filtro.</p>
        )}

        <ul className="repo-grid">
          {visible.map((p) => (
            <li key={p.id} className="repo-card">
              <button type="button" className="repo-card__media" onClick={() => setOpen(p)} tabIndex={-1} aria-hidden="true">
                {p.image_url ? (
                  <img src={p.image_url} alt="" loading="lazy" decoding="async" width={640} height={400} />
                ) : (
                  <CategoryArt category={p.category} />
                )}
              </button>
              <div className="repo-card__body">
                <div className="repo-card__top">
                  <span className="chip">
                    <Icon name={p.category === 'Web + Bot' ? 'chat' : p.category === 'Sistema BD / PWA' ? 'database' : 'globe'} size={14} />
                    {p.category}
                  </span>
                  {p.featured && (
                    <span className="chip chip--accent">
                      <Icon name="sparkle" size={14} /> Destacado
                    </span>
                  )}
                  {isVerifiedListing(p) && (
                    <span className="repo-seal" aria-label={`Verificado por StudioLexair${opens[p.slug] ? `, ${opens[p.slug]} aperturas` : ''}`}>
                      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                        <path d="M12 2.5l2.7 6 6.5.6-4.9 4.3 1.4 6.4L12 16.6 6.3 19.8l1.4-6.4L2.8 9.1l6.5-.6z" fill="currentColor" />
                      </svg>
                      Verificado por StudioLexair
                      {opens[p.slug] ? <span className="repo-seal__count">{opens[p.slug]} aperturas</span> : null}
                    </span>
                  )}
                </div>
                <h3>{p.title}</h3>
                <p className="repo-card__desc">{p.description}</p>
                {(() => {
                  const outcome = !compact ? caseOutcomeFor(p) : null;
                  return outcome ? (
                    <p className="repo-card__outcome">
                      <span><strong>Antes:</strong> {outcome.before}</span>
                      <span><strong>Después:</strong> {outcome.after}</span>
                    </p>
                  ) : null;
                })()}
                <ul className="repo-card__tags" aria-label="Tecnologías">
                  {p.tags.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
                <button type="button" className="btn btn--primary repo-card__cta" onClick={() => setOpen(p)}>
                  Ver en vivo
                  <Icon name="arrow" size={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>

        {!compact && (
          <div className="repo-studio-callout">
            <div>
              <strong>¿Quieres probar tu propia tienda ahora mismo?</strong>
              <p>Explora 12 plantillas listas por sector o diseña un catálogo interactivo con tu marca y precios.</p>
            </div>
            <div className="repo-studio-callout__actions">
              <a href="/catalogo/plantilla" className="btn btn--primary btn--small">
                <Icon name="layout" size={15} /> Ver 12 plantillas
              </a>
              <a href="/editor" className="btn btn--ghost btn--small">
                <Icon name="edit" size={15} /> Probar editor gratis
              </a>
            </div>
          </div>
        )}
      </div>

      {open && <RepoViewer project={open} onClose={close} />}
    </section>
  );
}
