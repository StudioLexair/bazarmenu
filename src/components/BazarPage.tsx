import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import logoBazarInline from '../assets/logo-bazar-square-256.webp?inline';
import {
  BAZAR_CATEGORIES,
  BAZAR_DEMAND_PRODUCTS,
  BAZAR_INITIAL_STORES,
  BAZAR_PRICING,
  bazarJoinLink,
  type BazarCategory,
  type BazarStoreItem,
} from '../data/solutions';
import { formatCup, type RepoProject } from '../data/repo';
import { useProjects } from '../data/useRepoData';
import { whatsappLink } from '../content';
import { submitLead } from '../lib/leads';
import { Icon } from './Icon';
import { SiteAds } from './SiteAds';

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
          : /juguet|nino|niño|bebe|infantil/i.test(`${p.title} ${p.description}`)
            ? 'Juguetería'
            : /ferret|hogar|elec|tec|solar/i.test(`${p.title} ${p.description}`)
              ? 'Hogar y Tecnología'
              : 'Moda y Calzado',
    city: 'Cuba',
    deliveryLabel: 'Envíos',
    tagline: p.description,
    highlights: p.tags.slice(0, 3),
    url: p.project_url,
    image: p.image_url || '/portfolio/yoleshop-desktop.webp',
    avatar: p.image_url || '/portfolio/yoleshop-mark.webp',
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
  const [bazarTheme, setBazarTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('lexair-bazar-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const catsRef = useRef<HTMLDivElement>(null);
  const trendingRef = useRef<HTMLDivElement>(null);

  const toggleTheme = () => {
    const next = bazarTheme === 'light' ? 'dark' : 'light';
    setBazarTheme(next);
    try {
      localStorage.setItem('lexair-bazar-theme', next);
    } catch {
      /* almacenamiento no disponible */
    }
  };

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

  const filteredStores = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stores.filter((s) => {
      if (category !== 'Todos' && s.category !== category) return false;
      if (!q) return true;
      return `${s.name} ${s.category} ${s.city} ${s.tagline} ${s.highlights.join(' ')}`.toLowerCase().includes(q);
    });
  }, [stores, category, query]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BAZAR_DEMAND_PRODUCTS.filter((prod) => {
      if (category !== 'Todos' && prod.category !== category) return false;
      if (!q) return true;
      return `${prod.title} ${prod.storeName} ${prod.category}`.toLowerCase().includes(q);
    });
  }, [category, query]);

  const activeCycle = BAZAR_PRICING.cycles[cycleIdx] ?? BAZAR_PRICING.cycles[0];

  useEffect(() => {
    const title = highlightedStore
      ? `${highlightedStore.name} · Bazar Studio Lexair`
      : 'Bazar Studio Lexair · Catálogos y negocios en Cuba';
    document.title = title;

    const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const touchLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (iconLink) iconLink.href = '/brand/logo-bazar-192.png';
    if (touchLink) touchLink.href = '/brand/logo-bazar-192.png';

    return () => {
      if (iconLink) iconLink.href = '/icons/icon-192.png';
      if (touchLink) touchLink.href = '/icons/icon-192.png';
    };
  }, [highlightedStore]);

  const scrollRow = (el: HTMLDivElement | null, dir = 1) => {
    if (!el) return;
    el.scrollBy({ left: dir * 280, behavior: 'smooth' });
  };

  return (
    <div className="bazar-market" data-bazar-theme={bazarTheme}>
      {/* Cabecera simple y limpia estilo marketplace con azul clarito */}
      <header className="bazar-market-top" aria-labelledby="bazar-title">
        <div className="container">
          <div className="bazar-top-bar">
            <Link to="/bazar" className="bazar-brand-pill" aria-label="Inicio de Bazar Studio Lexair">
              <img src={logoBazarInline} alt="Logo Bazar Studio Lexair" width={42} height={42} className="bazar-brand-pill__img" />
              <div>
                <h1 id="bazar-title" className="bazar-top-title">
                  {highlightedStore ? `${highlightedStore.name} · Bazar` : 'Bazar Studio Lexair'}
                </h1>
                <p className="bazar-top-sub">Catálogos y tiendas verificadas en Cuba</p>
              </div>
            </Link>

            <form
              className="bazar-search-pill"
              role="search"
              onSubmit={(e) => e.preventDefault()}
              aria-label="Buscar tiendas y productos en el Bazar"
            >
              <span className="bazar-search-pill__ico" aria-hidden="true">
                <Icon name="store" size={18} />
              </span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar catálogos, tenis, dulces, ciudad..."
                aria-label="Buscar en Bazar Studio Lexair"
              />
              {query && (
                <button type="button" className="bazar-search-pill__clear" onClick={() => setQuery('')} aria-label="Limpiar búsqueda">
                  <Icon name="close" size={14} />
                </button>
              )}
              <button type="submit" className="bazar-search-pill__go" aria-label="Buscar">
                <Icon name="search" size={16} />
              </button>
            </form>

            <div className="bazar-top-actions">
              <a href="#bazar-planes" className="btn bazar-btn-sky btn--small">
                + Publicar negocio · 7 días gratis
              </a>
            </div>
          </div>

          {/* Tira horizontal limpia de categorías */}
          <div className="bazar-cats-wrap">
            <div ref={catsRef} className="bazar-cats-rail" role="tablist" aria-label="Categorías del Bazar">
              {BAZAR_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={category === cat.id}
                  className={`bazar-cat-item${category === cat.id ? ' is-on' : ''}`}
                  onClick={() => setCategory(cat.id)}
                >
                  <span className="bazar-cat-item__icon">
                    <Icon name={cat.icon} size={20} />
                  </span>
                  <span className="bazar-cat-item__label">{cat.label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="bazar-rail-next"
              aria-label="Desplazar categorías"
              onClick={() => scrollRow(catsRef.current, 1)}
            >
              <Icon name="arrow" size={16} />
            </button>
          </div>
        </div>
      </header>

      <main id="contenido">
        {highlightedStore && (
          <section className="bazar-section" aria-label={`Ficha destacada de ${highlightedStore.name}`}>
            <div className="container">
              <article className="card bazar-spotlight">
                <a
                  href={highlightedStore.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bazar-spotlight__img"
                >
                  <img src={highlightedStore.image} alt={`Catálogo de ${highlightedStore.name}`} width={640} height={400} />
                </a>
                <div className="bazar-spotlight__body">
                  <div className="bazar-card__badges">
                    <span className="bazar-tag">{highlightedStore.category}</span>
                    <span className="bazar-tag">{highlightedStore.city}</span>
                    <span className="bazar-tag is-verified">{highlightedStore.verifiedLabel}</span>
                  </div>
                  <h2>{highlightedStore.name}</h2>
                  <p>{highlightedStore.tagline}</p>
                  <ul className="bazar-card__tags">
                    {highlightedStore.highlights.map((h) => (
                      <li key={h}><Icon name="check" size={14} /> {h}</li>
                    ))}
                  </ul>
                  <div className="bazar-card__actions">
                    <a className="btn bazar-btn-sky" href={highlightedStore.url} target="_blank" rel="noopener noreferrer">
                      Abrir tienda <Icon name="external" size={14} />
                    </a>
                    <Link to="/bazar" className="btn btn--ghost">
                      Ver todo el Bazar
                    </Link>
                  </div>
                </div>
              </article>
            </div>
          </section>
        )}

        {/* Negocios en Tendencia: al tocar abre DIRECTAMENTE la dirección del negocio */}
        <section className="bazar-section" aria-labelledby="bazar-trending-title">
          <div className="container">
            <div className="bazar-section__head">
              <div>
                <span className="bazar-section__eyebrow">Negocios en</span>
                <h2 id="bazar-trending-title">Tendencia</h2>
              </div>
              <button
                type="button"
                className="bazar-rail-next bazar-rail-next--inline"
                aria-label="Ver más negocios en tendencia"
                onClick={() => scrollRow(trendingRef.current, 1)}
              >
                <Icon name="arrow" size={16} />
              </button>
            </div>

            <div ref={trendingRef} className="bazar-trending-rail">
              {stores.map((store) => (
                <a
                  key={store.slug}
                  href={store.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bazar-circle-card"
                >
                  <span className="bazar-circle-card__avatar">
                    <img src={store.avatar} alt={store.name} width={96} height={96} loading="lazy" />
                  </span>
                  <span className="bazar-circle-card__name">
                    <span>{store.name}</span>
                    <span className="bazar-verified-badge" aria-label="Verificado">
                      <Icon name="check" size={10} />
                    </span>
                  </span>
                  <span className="bazar-circle-card__city">{store.city}</span>
                </a>
              ))}

              <a href="#bazar-planes" className="bazar-circle-card bazar-circle-card--join">
                <span className="bazar-circle-card__avatar is-dashed">
                  <img src={logoBazarInline} alt="" width={60} height={60} />
                </span>
                <span className="bazar-circle-card__name">
                  <span>Tu negocio aquí</span>
                </span>
                <span className="bazar-circle-card__city">7 días gratis</span>
              </a>
            </div>
          </div>
        </section>

        {/* Productos Alta Demanda: abre directo el catálogo correspondiente */}
        {filteredProducts.length > 0 && (
          <section className="bazar-section" aria-labelledby="bazar-demand-title">
            <div className="container">
              <div className="bazar-section__head">
                <div>
                  <span className="bazar-section__eyebrow">Productos</span>
                  <h2 id="bazar-demand-title">Alta Demanda</h2>
                </div>
                <span className="bazar-section__hint">{filteredProducts.length} destacados hoy</span>
              </div>

              <div className="bazar-demand-grid">
                {filteredProducts.map((prod) => (
                  <a
                    key={prod.id}
                    href={prod.storeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bazar-product-card"
                  >
                    <div className="bazar-product-card__media">
                      <img src={prod.image} alt={prod.title} width={480} height={340} loading="lazy" />
                      <span className="bazar-product-card__seller">
                        <img src={prod.storeAvatar} alt="" width={22} height={22} />
                        <span>{prod.storeName}</span>
                      </span>
                    </div>
                    <div className="bazar-product-card__body">
                      <strong>{prod.title}</strong>
                      <div className="bazar-product-card__foot">
                        <span>{prod.priceLabel}</span>
                        <span className="bazar-product-card__link">
                          Ver tienda <Icon name="external" size={12} />
                        </span>
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Directorio de tiendas conectadas: enlace directo a cada tienda, sin modal de previsualización */}
        <section className="bazar-section" aria-labelledby="bazar-directory-title">
          <div className="container">
            <div className="bazar-section__head">
              <div>
                <span className="bazar-section__eyebrow">Directorio activo</span>
                <h2 id="bazar-directory-title">Tiendas y catálogos en vivo</h2>
              </div>
              <span className="bazar-section__hint">{filteredStores.length} tiendas visibles</span>
            </div>

            {filteredStores.length === 0 ? (
              <div className="card bazar-empty">
                <p>No encontramos tiendas con "{query}" en esta categoría.</p>
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={() => {
                    setQuery('');
                    setCategory('Todos');
                  }}
                >
                  Mostrar todas las tiendas
                </button>
              </div>
            ) : (
              <div className="bazar-grid">
                {filteredStores.map((store) => (
                  <article key={store.slug} className="card bazar-card">
                    <a
                      href={store.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bazar-card__thumb"
                    >
                      <img
                        src={store.image}
                        alt={`Catálogo de ${store.name}`}
                        width={640}
                        height={400}
                        loading="lazy"
                        decoding="async"
                      />
                      <span className="bazar-card__pill">{store.verifiedLabel}</span>
                      <span className="bazar-card__delivery">{store.deliveryLabel}</span>
                    </a>
                    <div className="bazar-card__body">
                      <div className="bazar-card__meta">
                        <span>{store.category}</span>
                        <span>{store.city}</span>
                      </div>
                      <h3 className="bazar-card__title">
                        <a href={store.url} target="_blank" rel="noopener noreferrer">
                          {store.name}
                        </a>
                      </h3>
                      <p className="bazar-card__desc">{store.tagline}</p>
                      <ul className="bazar-card__tags">
                        {store.highlights.map((h) => (
                          <li key={h}><Icon name="check" size={13} /> {h}</li>
                        ))}
                      </ul>
                      <div className="bazar-card__actions">
                        <a className="btn bazar-btn-sky btn--small btn--block" href={store.url} target="_blank" rel="noopener noreferrer">
                          Abrir tienda <Icon name="external" size={13} />
                        </a>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Bloque limpio y luminoso para comerciantes */}
        <section id="bazar-planes" className="bazar-section bazar-merchant-band" aria-labelledby="bazar-merchant-title">
          <div className="container bazar-merchant-grid">
            <div className="bazar-merchant-copy">
              <div className="bazar-merchant-brand">
                <img src={logoBazarInline} alt="" width={42} height={42} />
                <span className="bazar-eyebrow-pill">Para dueños de negocios</span>
              </div>
              <h2 id="bazar-merchant-title">
                Pon tu tienda en Bazar Studio Lexair hoy y pruébalo 7 días gratis.
              </h2>
              <p className="lead">
                Muestra tus productos en un bazar simple y rápido hecho para Cuba, sin comisiones por venta. Cuando un cliente toca tu negocio, entra directo a tu catálogo. Si prefieres tu propio enlace exclusivo además de salir aquí, activa tu <strong>Tienda Única + Bazar</strong> desde 12.000 CUP iniciales.
              </p>
              <div className="bazar-merchant-box__actions">
                <Link to="/planes#configurador" className="btn btn--ghost btn--lg">
                  Ver cómo funciona Tienda Única + Bazar
                </Link>
              </div>
            </div>

            <aside className="bazar-offer-card bazar-offer-card--sky" aria-label="Oferta para negocios en el Bazar">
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
                    className={`bazar-cycle-btn${cycleIdx === idx ? ' is-on' : ''}`}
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
                className="btn bazar-btn-sky btn--block"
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

        <SiteAds projectSlug="studiolexair" slot="inline" />
      </main>

      <footer className="bazar-footer">
        <div className="container bazar-footer__inner">
          <div className="bazar-footer__brand">
            <img src={logoBazarInline} alt="" width={34} height={34} />
            <div>
              <strong>Bazar Studio Lexair</strong>
              <span>Catálogos y tiendas verificadas en Cuba</span>
            </div>
          </div>
          <div className="bazar-footer__links">
            <a href="#bazar-planes">Publicar mi negocio</a>
            <Link to="/">Desarrollado por Studio Lexair</Link>
          </div>
        </div>
      </footer>

      <button
        type="button"
        className="theme-toggle bazar-theme-toggle"
        onClick={toggleTheme}
        aria-pressed={bazarTheme === 'dark'}
        aria-label={bazarTheme === 'light' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
        title={bazarTheme === 'light' ? 'Modo oscuro' : 'Modo claro'}
      >
        <Icon name={bazarTheme === 'light' ? 'moon' : 'sun'} size={20} />
      </button>

      <a
        className="wa-float wa-float--compact"
        href={whatsappLink('Hola Yolexis, quiero publicar mi tienda en Bazar Studio Lexair.')}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Escribir a Bazar Studio Lexair por WhatsApp"
      >
        <Icon name="whatsapp" size={22} /> <span className="wa-float__label">WhatsApp</span>
      </a>

      <SiteAds projectSlug="studiolexair" slot="floating" />
    </div>
  );
}
