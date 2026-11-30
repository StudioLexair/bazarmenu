import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BAZAR_CATEGORIES,
  BAZAR_INITIAL_STORES,
  BAZAR_PRICING,
  bazarJoinLink,
  type BazarCategory,
  type BazarStoreItem,
} from '../data/solutions';
import { formatCup, type RepoProject } from '../data/repo';
import { useProjects } from '../data/useRepoData';
import { submitLead } from '../lib/leads';
import { Icon } from './Icon';
import { RepoViewer } from './RepoViewer';

function mapDirectoryProject(p: RepoProject): BazarStoreItem | null {
  if (!p.listed_in_directory && !BAZAR_INITIAL_STORES.some((s) => s.slug === p.slug)) return null;
  const known = BAZAR_INITIAL_STORES.find((s) => s.slug === p.slug);
  if (known) return known;
  return {
    slug: p.slug,
    name: p.title,
    category:
      p.category === 'Sistema BD / PWA'
        ? 'Servicios y Gestión'
        : /pastel|cake|dulc|restaur|comid/i.test(`${p.title} ${p.description}`)
          ? 'Repostería y Comida'
          : /ferret|hogar|elec|tec/i.test(`${p.title} ${p.description}`)
            ? 'Hogar y Tecnología'
            : 'Moda y Calzado',
    city: 'Cuba',
    tagline: p.description,
    highlights: p.tags.slice(0, 3),
    url: p.project_url,
    image: p.image_url || '/portfolio/yoleshop-desktop.webp',
    embeddable: p.embeddable,
    verifiedLabel: 'Comercio en Bazar',
  };
}

export function BazarPage() {
  const { slug } = useParams();
  const projects = useProjects();
  const [category, setCategory] = useState<BazarCategory>('Todos');
  const [query, setQuery] = useState('');
  const [cycleIdx, setCycleIdx] = useState(0);
  const [viewerProject, setViewerProject] = useState<RepoProject | null>(null);

  const stores = useMemo(() => {
    const out = [...BAZAR_INITIAL_STORES];
    const seen = new Set(out.map((s) => s.slug));
    for (const p of projects) {
      if (seen.has(p.slug)) continue;
      const mapped = mapDirectoryProject(p);
      if (mapped) {
        out.push(mapped);
        seen.add(mapped.slug);
      }
    }
    return out;
  }, [projects]);

  const highlightedStore = useMemo(
    () => (slug ? stores.find((s) => s.slug === slug) ?? null : null),
    [slug, stores],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stores.filter((s) => {
      if (category !== 'Todos' && s.category !== category) return false;
      if (!q) return true;
      return `${s.name} ${s.category} ${s.city} ${s.tagline} ${s.highlights.join(' ')}`.toLowerCase().includes(q);
    });
  }, [stores, category, query]);

  const activeCycle = BAZAR_PRICING.cycles[cycleIdx] ?? BAZAR_PRICING.cycles[0];

  useEffect(() => {
    const title = highlightedStore
      ? `${highlightedStore.name} en Bazar Studio Lexair · Cuba`
      : 'Bazar Studio Lexair · Tiendas y catálogos activos en Cuba';
    document.title = title;
  }, [highlightedStore]);

  const openPreview = (store: BazarStoreItem) => {
    const match = projects.find((p) => p.slug === store.slug);
    setViewerProject(
      match ?? {
        id: `bazar-${store.slug}`,
        slug: store.slug,
        title: store.name,
        description: store.tagline,
        project_url: store.url,
        image_url: store.image,
        category: 'Catálogo Avanzado',
        tags: [...store.highlights],
        note: `${store.verifiedLabel} · ${store.city}`,
        embeddable: store.embeddable,
        featured: true,
        active: true,
        sort_order: 0,
      },
    );
  };

  return (
    <>
      <section className="bazar-hero" aria-labelledby="bazar-title">
        <div className="container bazar-hero__grid">
          <div className="bazar-hero__copy">
            <span className="bazar-pill">
              <Icon name="store" size={14} /> studiolexair.ddns.net/bazar
            </span>
            <h1 id="bazar-title">
              {highlightedStore
                ? `${highlightedStore.name} en el Bazar`
                : 'Bazar Studio Lexair: tiendas reales listas para comprar hoy.'}
            </h1>
            <p className="bazar-hero__lead">
              {highlightedStore
                ? highlightedStore.tagline
                : 'Encuentra tiendas verificadas por categoría, revisa sus catálogos en segundos sin gastar saldo descargando fotos y haz tu pedido directo al WhatsApp de cada negocio.'}
            </p>
            <div className="bazar-hero__ctas">
              <a
                href="#bazar-planes"
                className="btn btn--primary btn--lg"
              >
                Publicar mi negocio · 7 días gratis
              </a>
              <Link to="/planes#configurador" className="btn btn--ghost btn--lg">
                Quiero mi Tienda Única + Bazar
              </Link>
            </div>
          </div>

          <aside className="bazar-offer-card" aria-label="Oferta para negocios en el Bazar">
            <div className="bazar-offer-card__head">
              <span className="bazar-offer-card__badge">7 días de prueba gratis</span>
              <span className="bazar-offer-card__meta">0 % comisiones por venta</span>
            </div>
            <p className="bazar-offer-card__price" data-copiable="true">
              {formatCup(activeCycle.totalCup)}
              <small>{activeCycle.months === 1 ? ' / mes' : ` / ${activeCycle.label}`}</small>
            </p>
            <div className="bazar-offer-card__cycles" role="group" aria-label="Ciclos de suscripción en el Bazar">
              {BAZAR_PRICING.cycles.map((cy, idx) => (
                <button
                  key={cy.id}
                  type="button"
                  className={`solution-cycle-btn${cycleIdx === idx ? ' is-on' : ''}`}
                  aria-pressed={cycleIdx === idx}
                  onClick={() => setCycleIdx(idx)}
                >
                  {cy.label} {cy.badge ? `(${cy.badge})` : ''}
                </button>
              ))}
            </div>
            <p className="bazar-offer-card__saving">
              {activeCycle.savingCup > 0
                ? `Equivale a ${formatCup(activeCycle.monthlyEqCup)}/mes · Ahorras ${formatCup(activeCycle.savingCup)}`
                : 'Prueba 7 días reales gratis y continúa por 2.500 CUP/mes o ahorra pagando por ciclos.'}
            </p>
            <a
              className="btn btn--whatsapp btn--block"
              href={bazarJoinLink(activeCycle)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void submitLead({ source: 'plan', plan_code: 'bazar', message: `Alta en Bazar (${activeCycle.label})` })}
            >
              <Icon name="whatsapp" size={16} /> Activar mis 7 días gratis
            </a>
          </aside>
        </div>
      </section>

      {highlightedStore && (
        <section className="section section--tight" aria-label={`Ficha destacada de ${highlightedStore.name}`}>
          <div className="container">
            <article className="card bazar-spotlight">
              <div className="bazar-spotlight__img">
                <img src={highlightedStore.image} alt={`Vista previa de ${highlightedStore.name}`} width={640} height={400} />
              </div>
              <div className="bazar-spotlight__body">
                <div className="bazar-card__badges">
                  <span className="pill">{highlightedStore.category}</span>
                  <span className="pill">{highlightedStore.city}</span>
                  <span className="pill pill--ok">{highlightedStore.verifiedLabel}</span>
                </div>
                <h2>{highlightedStore.name}</h2>
                <p>{highlightedStore.tagline}</p>
                <ul className="bazar-card__tags">
                  {highlightedStore.highlights.map((h) => (
                    <li key={h}><Icon name="check" size={14} /> {h}</li>
                  ))}
                </ul>
                <div className="bazar-card__actions">
                  <a className="btn btn--primary" href={highlightedStore.url} target="_blank" rel="noopener noreferrer">
                    Abrir tienda <Icon name="external" size={14} />
                  </a>
                  <button type="button" className="btn btn--ghost" onClick={() => openPreview(highlightedStore)}>
                    Vista previa aquí
                  </button>
                  <Link to="/bazar" className="btn btn--ghost">
                    Ver todo el Bazar
                  </Link>
                </div>
              </div>
            </article>
          </div>
        </section>
      )}

      <section className="section" aria-labelledby="bazar-directory-title">
        <div className="container">
          <header className="section-head bazar-dir-head">
            <div>
              <span className="eyebrow-pill">Directorio activo</span>
              <h2 id="bazar-directory-title" className="section-title section-title--sm">
                Negocios y vitrinas conectadas
              </h2>
            </div>
            <label className="bazar-search">
              <Icon name="search" size={16} />
              <input
                type="search"
                placeholder="Buscar tienda, producto o ciudad (ej. Santa Clara)..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Buscar tiendas en el Bazar"
              />
            </label>
          </header>

          <div className="bazar-filters" role="tablist" aria-label="Categorías del Bazar">
            {BAZAR_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={category === cat}
                className={`chip chip--btn${category === cat ? ' is-active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="card bazar-empty">
              <p>No encontramos tiendas con "{query}" en esta categoría.</p>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => { setQuery(''); setCategory('Todos'); }}>
                Mostrar todas las tiendas
              </button>
            </div>
          ) : (
            <div className="bazar-grid">
              {filtered.map((store) => (
                <article key={store.slug} className="card bazar-card">
                  <div className="bazar-card__thumb">
                    <img
                      src={store.image}
                      alt={`Catálogo de ${store.name}`}
                      width={640}
                      height={400}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="bazar-card__pill">{store.verifiedLabel}</span>
                  </div>
                  <div className="bazar-card__body">
                    <div className="bazar-card__meta">
                      <span>{store.category}</span>
                      <span>{store.city}</span>
                    </div>
                    <h3 className="bazar-card__title">{store.name}</h3>
                    <p className="bazar-card__desc">{store.tagline}</p>
                    <ul className="bazar-card__tags">
                      {store.highlights.map((h) => (
                        <li key={h}><Icon name="check" size={13} /> {h}</li>
                      ))}
                    </ul>
                    <div className="bazar-card__actions">
                      <button type="button" className="btn btn--primary btn--small" onClick={() => openPreview(store)}>
                        Ver catálogo en vivo
                      </button>
                      <a className="btn btn--ghost btn--small" href={store.url} target="_blank" rel="noopener noreferrer">
                        Ir al enlace <Icon name="external" size={13} />
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <section id="bazar-planes" className="section section--alt" aria-labelledby="bazar-merchant-title">
        <div className="container">
          <div className="bazar-merchant-box">
            <div>
              <span className="eyebrow-pill">Para dueños de negocios</span>
              <h2 id="bazar-merchant-title" className="section-title section-title--sm">
                ¿Quieres aparecer aquí y vender sin enredos?
              </h2>
              <p className="lead">
                Tienes dos rutas directas hacia el Bazar: entrar directo con <strong>7 días gratis y luego 2.500 CUP/mes</strong>, o construir <strong>tu Tienda Única propia desde 12.000 CUP</strong> que también aparece destacada aquí.
              </p>
            </div>
            <div className="bazar-merchant-box__actions">
              <a
                className="btn btn--primary btn--lg"
                href={bazarJoinLink(activeCycle)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => void submitLead({ source: 'plan', plan_code: 'bazar' })}
              >
                <Icon name="whatsapp" size={18} /> Probar 7 días gratis ahora
              </a>
              <Link to="/planes#configurador" className="btn btn--ghost btn--lg">
                Comparar las 3 formas de trabajar
              </Link>
            </div>
          </div>
        </div>
      </section>

      {viewerProject && <RepoViewer project={viewerProject} onClose={() => setViewerProject(null)} />}
    </>
  );
}
