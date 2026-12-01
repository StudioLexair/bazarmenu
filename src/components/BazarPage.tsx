import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BAZAR_CATEGORIES,
  BAZAR_DEMAND_PRODUCTS,
  BAZAR_INITIAL_STORES,
  type BazarCategory,
  type BazarDemandProduct,
  type BazarStoreItem,
} from '../data/solutions';
import { fetchActiveBazarDirectory, publicStoreUrl } from '../lib/bazar';
import { bazarPath } from '../lib/bazarHost';
import logoBazarInline from '../assets/logo-bazar-square-256.webp?inline';
import { BazarIcon as Icon, categoryTone } from './BazarIcon';
import { BazarFooter, useBazarHead } from './BazarChrome';
import { BazarImage } from './BazarImage';

export function BazarPage() {
  useBazarHead('Bazar · Catálogos y Negocios en Cuba');

  const [activeCat, setActiveCat] = useState<BazarCategory>('Todos');
  const [query, setQuery] = useState('');
  const [categoriesExpanded, setCategoriesExpanded] = useState(false);
  const categoryRailId = useId();
  const [liveStores, setLiveStores] = useState<BazarStoreItem[]>([]);
  const [liveProducts, setLiveProducts] = useState<BazarDemandProduct[]>([]);
  const [loadingLive, setLoadingLive] = useState(true);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const catRailRef = useRef<HTMLDivElement | null>(null);

  const syncCatScroll = useCallback(() => {
    const el = catRailRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    if (scrollWidth <= 0 || clientWidth <= 0) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
  }, []);

  useEffect(() => {
    syncCatScroll();
    const el = catRailRef.current;
    window.addEventListener('resize', syncCatScroll);
    const ro = typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(syncCatScroll) : null;
    if (el && ro) ro.observe(el);
    return () => {
      window.removeEventListener('resize', syncCatScroll);
      ro?.disconnect();
    };
  }, [syncCatScroll]);

  useEffect(() => {
    const rail = catRailRef.current;
    const selected = rail?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!rail || !selected || categoriesExpanded) return;
    const left = Math.max(0, selected.offsetLeft - rail.offsetLeft - (rail.clientWidth - selected.clientWidth) / 2);
    if (typeof rail.scrollTo === 'function') rail.scrollTo({ left, behavior: 'auto' });
    else rail.scrollLeft = left;
    syncCatScroll();
  }, [activeCat, categoriesExpanded, syncCatScroll]);

  useEffect(() => {
    let mounted = true;
    fetchActiveBazarDirectory()
      .then(({ businesses, featuredProducts }) => {
        if (!mounted) return;
        const mappedStores: BazarStoreItem[] = businesses.map((b) => {
          const primaryCat = (b.categories[0] ?? 'Tienda general') as Exclude<BazarCategory, 'Todos'>;
          const extra = b.categories.slice(1) as Exclude<BazarCategory, 'Todos'>[];
          const city = [b.municipality, b.province].filter(Boolean).join(', ') || b.country || 'Cuba';
          const deliveryParts = [
            b.delivery_enabled ? 'Domicilio' : '',
            b.pickup_enabled ? 'Recogida' : '',
          ].filter(Boolean);
          const safeLogo = b.logo_url && b.logo_url !== 'none' ? b.logo_url : '/brand/logo-bazar-192.png';
          return {
            slug: b.slug,
            name: b.name,
            category: primaryCat,
            extraCategories: extra,
            city,
            deliveryLabel: deliveryParts.join(' · ') || 'Catálogo online',
            tagline: b.description || `Catálogo verificado de ${b.name} en Bazar.`,
            highlights: [b.currency || 'CUP', deliveryParts[0] || 'WhatsApp directo', b.verified ? 'Verificado' : 'Activo'],
            url: publicStoreUrl(b),
            image: b.cover_url || safeLogo,
            avatar: safeLogo,
            embeddable: false,
            verifiedLabel: b.verified ? 'Verificado en Bazar' : 'Negocio activo',
          };
        });

        const mappedProducts: BazarDemandProduct[] = featuredProducts.map((p) => {
          const storeUrl = publicStoreUrl(p.business);
          const safeLogo = p.business.logo_url && p.business.logo_url !== 'none' ? p.business.logo_url : '/brand/logo-bazar-192.png';
          return {
            id: p.id,
            title: p.title,
            priceLabel: `${Number(p.price_cup).toLocaleString('es-ES')} ${p.currency || p.business.currency || 'CUP'}`,
            storeSlug: p.business.slug,
            storeName: p.business.name,
            storeAvatar: safeLogo,
            storeUrl,
            category: (p.bazar_category || p.business.categories[0] || 'Tienda general') as Exclude<BazarCategory, 'Todos'>,
            image: p.image_url || p.business.cover_url || safeLogo,
          };
        });

        setLiveStores(mappedStores);
        setLiveProducts(mappedProducts);
      })
      .catch(() => {
        // Keep the bundled directory usable if live data is temporarily unavailable.
      })
      .finally(() => {
        if (mounted) setLoadingLive(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const allStores = useMemo(() => {
    const bySlug = new Map<string, BazarStoreItem>();
    for (const s of liveStores) bySlug.set(s.slug, s);
    for (const s of BAZAR_INITIAL_STORES) {
      if (!bySlug.has(s.slug)) bySlug.set(s.slug, s);
    }
    return Array.from(bySlug.values());
  }, [liveStores]);

  const allDemandProducts = useMemo(() => {
    const byId = new Map<string, BazarDemandProduct>();
    for (const p of liveProducts) byId.set(p.id, p);
    for (const p of BAZAR_DEMAND_PRODUCTS) {
      if (!byId.has(p.id)) byId.set(p.id, p);
    }
    return Array.from(byId.values());
  }, [liveProducts]);

  const scrollCategories = (dir: -1 | 1) => {
    if (!catRailRef.current) return;
    catRailRef.current.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  const filteredStores = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allStores.filter((s) => {
      const catMatch =
        activeCat === 'Todos' ||
        s.category === activeCat ||
        Boolean(s.extraCategories?.includes(activeCat));
      if (!catMatch) return false;
      if (!q) return true;
      return `${s.name} ${s.category} ${s.city} ${s.tagline} ${s.highlights.join(' ')}`.toLowerCase().includes(q);
    });
  }, [activeCat, query, allStores]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allDemandProducts.filter((p) => {
      const catMatch =
        activeCat === 'Todos' ||
        p.category === activeCat ||
        Boolean(p.extraCategories?.includes(activeCat));
      if (!catMatch) return false;
      if (!q) return true;
      return `${p.title} ${p.storeName} ${p.category} ${p.priceLabel}`.toLowerCase().includes(q);
    });
  }, [activeCat, query, allDemandProducts]);

  const isEmpty = !loadingLive && filteredStores.length === 0 && filteredProducts.length === 0;
  const hasAnyMatches = filteredStores.length > 0 || filteredProducts.length > 0;

  return (
    <div className="bazar-market bazar-discover">
      <header className="bazar-market-top">
        <div className="container">
          <div className="bazar-top-bar">
            <Link to={bazarPath('/')} className="bazar-brand-pill" aria-label="Inicio de Bazar">
              <BazarImage
                src={logoBazarInline}
                alt="Logo Bazar"
                width={40}
                height={40}
                className="bazar-brand-pill__img"
              />
              <div>
                <h1 className="bazar-top-title">Bazar</h1>
                <p className="bazar-top-sub">Descubre. Elige. Pide directo.</p>
              </div>
            </Link>

            <div className="bazar-top-search">
              <Icon name="search" size={20} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="¿Qué estás buscando hoy?"
                onKeyDown={(event) => { if (event.key === 'Escape') setQuery(''); }}
                aria-label="Buscar en Bazar"
              />
              {query && (
                <button
                  type="button"
                  className="bazar-clear-q"
                  aria-label="Limpiar búsqueda"
                  onClick={() => setQuery('')}
                >
                  <Icon name="close" size={16} />
                </button>
              )}
            </div>

            <div className="bazar-top-actions">
              <Link to={bazarPath('/acceder')} className="btn btn--ghost btn--small">
                <Icon name="user" size={17} /> Acceder
              </Link>
              <Link to={bazarPath('/registro')} className="btn bazar-btn-sky btn--small">
                <Icon name="plus" size={18} /> Publicar negocio
              </Link>
            </div>
          </div>

          <div className="bazar-browse-heading">
            <span>Explora por categoría</span>
            <button type="button" className="bazar-category-toggle" aria-expanded={categoriesExpanded}
              aria-controls={categoryRailId} onClick={() => setCategoriesExpanded((value) => !value)}>
              <Icon name={categoriesExpanded ? 'close' : 'grid'} size={17} />
              {categoriesExpanded ? 'Cerrar categorías' : 'Todas las categorías'}
            </button>
          </div>
          <div className="bazar-cat-wrap">
            {canScrollLeft && !categoriesExpanded && (
              <button
                type="button"
                className="bazar-cat-arrow is-left"
                aria-label="Desplazar categorías hacia la izquierda"
                onClick={() => scrollCategories(-1)}
              >
                <Icon name="chevronLeft" size={16} />
              </button>
            )}

            <nav
              id={categoryRailId}
              ref={catRailRef}
              onScroll={syncCatScroll}
              className={`bazar-cat-rail ${categoriesExpanded ? 'is-expanded' : ''}`}
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.bazar-cat-chip'));
                const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
                if (index < 0) return;
                event.preventDefault();
                const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
                  : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
                buttons[next]?.focus();
              }}
              aria-label="Categorías del Bazar"
            >
              {BAZAR_CATEGORIES.map((c) => {
                const active = activeCat === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={active}
                    className={`bazar-cat-chip bazar-tone-${categoryTone(c.icon)} ${active ? 'is-active' : ''}`}
                    title={c.label}
                    onClick={() => {
                      setActiveCat(c.id);
                      setCategoriesExpanded(false);
                    }}
                  >
                    <span className="bazar-cat-chip__ico">
                      <Icon name={c.icon} size={28} />
                    </span>
                    <span className="bazar-cat-chip__lbl">{c.label}</span>
                  </button>
                );
              })}
            </nav>

            {canScrollRight && !categoriesExpanded && (
              <button
                type="button"
                className="bazar-cat-arrow is-right"
                aria-label="Desplazar categorías hacia la derecha"
                onClick={() => scrollCategories(1)}
              >
                <Icon name="chevronRight" size={16} />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="bazar-main">
        <div className="container">
          <section className="bazar-discover-intro" aria-label="Descubre Bazar">
            <div>
              <span className="bazar-discover-eyebrow"><span /> TU PRÓXIMO HALLAZGO ESTÁ AQUÍ</span>
              <h2>Lo que buscas.<br className="bazar-mobile-break" /> Más cerca de ti.</h2>
              <p>Tiendas con personalidad. Productos para tu día a día. Contacto directo, sin intermediarios.</p>
              <div className="bazar-discover-benefits">
                <span><Icon name="store" size={16} /> Tiendas independientes</span>
                <span><Icon name="chatDots" size={16} /> Pedidos directos</span>
              </div>
            </div>
            <Link className="bazar-discover-invite" to={bazarPath('/registro')}>
              <span className="bazar-discover-invite__icon"><Icon name="shopbag" size={30} /></span>
              <span><strong>Tu negocio también va aquí</strong><small>Crea tu propia vitrina en Bazar</small></span>
              <Icon name="arrow" size={22} />
            </Link>
          </section>
          {(activeCat !== 'Todos' || query) && <div className="bazar-results-bar">
            <span>{query ? `Resultados para “${query}”` : `Explorando ${activeCat}`}</span>
            <button type="button" onClick={() => { setActiveCat('Todos'); setQuery(''); }}>
              <Icon name="close" size={15} /> Quitar filtros
            </button>
          </div>}
          <p className="bazar-visually-hidden" role="status" aria-live="polite" aria-atomic="true">
            {loadingLive ? 'Actualizando catálogo' : `${filteredStores.length} negocios y ${filteredProducts.length} productos encontrados`}
          </p>
          {isEmpty ? (
            <section className="bazar-empty-state" aria-live="polite">
              <div className="bazar-empty-state__icon">
                <Icon name="store" size={38} />
              </div>
              <h2>Todavía no hay datos aquí</h2>
              <p>
                {activeCat !== 'Todos' && query.trim()
                  ? `No encontramos negocios ni productos para "${query.trim()}" en ${activeCat}.`
                  : activeCat !== 'Todos'
                    ? `Aún no hay negocios publicados en la categoría "${activeCat}".`
                    : `No encontramos resultados para "${query.trim()}".`}
              </p>
              <div className="bazar-empty-state__actions">
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => {
                    setActiveCat('Todos');
                    setQuery('');
                  }}
                >
                  Ver todas las categorías
                </button>
                <Link to={bazarPath('/registro')} className="btn bazar-btn-sky">
                  + Publicar mi negocio aquí
                </Link>
              </div>
            </section>
          ) : (
            <>
              {hasAnyMatches && filteredStores.length > 0 && (
                <section className="bazar-section bazar-discover-trending">
                  <div className="bazar-sec-head">
                    <div><span className="bazar-section-kicker">CONOCE SUS CATÁLOGOS</span><h2 className="bazar-sec-title">Negocios en Tendencia</h2></div>
                    <span className="bazar-sec-hint">
                      {activeCat === 'Todos'
                        ? `${allStores.length} ${allStores.length === 1 ? 'negocio activo' : 'negocios activos'}`
                        : activeCat}
                    </span>
                  </div>

                  <div className="bazar-trending-rail">
                    {filteredStores.map((s) => (
                      <a
                        key={s.slug}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bazar-trend-item"
                        aria-label={`Abrir tienda ${s.name}`}
                      >
                        <span className="bazar-trend-ring">
                          <BazarImage src={s.avatar} alt={s.name} width={78} height={78} loading="lazy" />
                        </span>
                        <span className="bazar-trend-copy"><strong>{s.name}</strong><small>{s.category}</small></span>
                        <span className="bazar-trend-open"><Icon name="arrow" size={17} /></span>
                      </a>
                    ))}
                  </div>
                </section>
              )}

              {filteredProducts.length > 0 && (
                <section className="bazar-section">
                  <div className="bazar-sec-head">
                    <div><span className="bazar-section-kicker">ALGO QUE TE VA A GUSTAR</span><h2 className="bazar-sec-title">Productos de alta demanda</h2></div>
                    <span className="bazar-sec-hint">{filteredProducts.length} destacados</span>
                  </div>

                  <div className="bazar-product-grid">
                    {filteredProducts.map((p) => (
                      <a
                        key={p.id}
                        href={p.storeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bazar-product-card"
                      >
                        <div className="bazar-product-card__media">
                          <BazarImage src={p.image} alt={p.title} loading="lazy" />
                          <span className="bazar-product-card__cat">{p.category}</span>
                        </div>
                        <div className="bazar-product-card__body">
                          <h3>{p.title}</h3>
                          <p className="bazar-product-card__price">{p.priceLabel}</p>
                          <div className="bazar-product-card__store">
                            <BazarImage src={p.storeAvatar} alt="" width={22} height={22} />
                            <span>{p.storeName}</span>
                            <Icon name="external" size={13} />
                          </div>
                        </div>
                      </a>
                    ))}
                  </div>
                </section>
              )}

              {filteredStores.length > 0 && (
                <section className="bazar-section" aria-label="Directorio de negocios">
                  <div className="bazar-sec-head">
                    <h2 className="bazar-sec-title">
                      {activeCat === 'Todos' ? 'Catálogos y Tiendas del Bazar' : `Tiendas en ${activeCat}`}
                    </h2>
                    <span className="bazar-sec-hint">
                      {filteredStores.length} {filteredStores.length === 1 ? 'negocio' : 'negocios'}
                    </span>
                  </div>

                  <div className="bazar-store-grid">
                    {filteredStores.map((s) => (
                      <article key={s.slug} className="bazar-store-card">
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bazar-store-card__media"
                          aria-label={`Abrir catálogo de ${s.name}`}
                        >
                          <BazarImage src={s.image} alt={`Vista de ${s.name}`} loading="lazy" />
                          <span className="bazar-store-card__badge">{s.verifiedLabel}</span>
                        </a>
                        <div className="bazar-store-card__body">
                          <div className="bazar-store-card__top">
                            <BazarImage
                              src={s.avatar}
                              alt=""
                              width={40}
                              height={40}
                              className="bazar-store-card__avatar"
                            />
                            <div>
                              <h3>{s.name}</h3>
                              <p className="bazar-store-card__meta">
                                {s.category} · {s.city}
                              </p>
                            </div>
                          </div>
                          <p className="bazar-store-card__desc">{s.tagline}</p>
                          <ul className="bazar-store-card__tags">
                            {s.highlights.map((h) => (
                              <li key={h}>{h}</li>
                            ))}
                          </ul>
                          <div className="bazar-store-card__foot">
                            <span className="bazar-store-card__delivery">{s.deliveryLabel}</span>
                            <a
                              href={s.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn bazar-btn-sky btn--small"
                            >
                              Ir a la tienda <Icon name="external" size={14} />
                            </a>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>

      <BazarFooter showAds />
    </div>
  );
}
