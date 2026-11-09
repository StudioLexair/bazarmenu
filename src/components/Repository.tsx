import { useMemo, useState } from 'react';
import { CategoryArt } from './Art';
import { Icon } from './Icon';
import { RepoViewer } from './RepoViewer';
import { PROJECT_CATEGORIES, type ProjectCategory, type RepoProject } from '../data/repo';
import { useProjects } from '../data/useRepoData';

type Filter = 'Todos' | ProjectCategory;

// Repositorio en vivo: tarjetas de proyectos desde Supabase (con respaldo) y visor integrado.
// compact: vista resumida (solo destacados, sin filtros) para el resumen comercial.
export function Repository({ compact = false, showHeader = true }: { compact?: boolean; showHeader?: boolean }) {
  const all = useProjects();
  const projects = compact ? all.filter((p) => p.featured) : all;
  const [filter, setFilter] = useState<Filter>('Todos');
  const [open, setOpen] = useState<RepoProject | null>(null);

  const categories = useMemo(
    () => PROJECT_CATEGORIES.filter((c) => projects.some((p) => p.category === c)),
    [projects],
  );
  const visible = filter === 'Todos' ? projects : projects.filter((p) => p.category === filter);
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
          <p className="lead">Abre cualquier proyecto aquí mismo y cambia entre celular, tableta y PC.</p>
        </header>
        )}

        {!compact && (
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
                </div>
                <h3>{p.title}</h3>
                <p className="repo-card__desc">{p.description}</p>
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
      </div>

      {open && <RepoViewer project={open} onClose={close} />}
    </section>
  );
}
