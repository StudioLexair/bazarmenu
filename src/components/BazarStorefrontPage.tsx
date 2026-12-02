import { BazarImage } from './BazarImage';
import { BazarProductImage } from './BazarProductImage';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  fetchBazarStoreBySlug,
  fetchBazarStoreProducts,
  formatConvertedPrice,
  placeBazarStoreOrder,
  resolveBusinessCurrencies,
  type BazarCurrencyEntry,
  type BazarPlacedOrder,
  type BazarPublicBusiness,
  type BazarProduct,
  type BazarStoreCategory,
} from '../lib/bazar';
import { bazarPath } from '../lib/bazarHost';
import { BazarFooter, BazarSubHeader, useBazarHead } from './BazarChrome';
import { CurrencyBadgeIcon } from './BazarVisualControls';
import { BazarIcon as Icon } from './BazarIcon';

interface CartRow {
  product: BazarProduct;
  variant: string;
  qty: number;
}

/** Client-side cap mirrors the server rule (1–99 per product, never above known stock). */
export function maxQtyFor(product: Pick<BazarProduct, 'stock_qty'>): number {
  return product.stock_qty === null ? 99 : Math.max(0, Math.min(99, product.stock_qty));
}

function newCheckoutId(): string {
  return crypto.randomUUID();
}

function cupLabel(value: number): string {
  return `${value.toLocaleString('es-ES', { maximumFractionDigits: 2 })} CUP`;
}

export function BazarStorefrontPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [business, setBusiness] = useState<BazarPublicBusiness | null>(null);
  const [paused, setPaused] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [categories, setCategories] = useState<BazarStoreCategory[]>([]);
  const [products, setProducts] = useState<BazarProduct[]>([]);
  const [hasMoreProducts, setHasMoreProducts] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [loading, setLoading] = useState(true);

  const [activeCatId, setActiveCatId] = useState<string>('all');
  const [selectedCurCode, setSelectedCurCode] = useState<string>('');
  const [q, setQ] = useState('');
  const [cart, setCart] = useState<CartRow[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [fulfillment, setFulfillment] = useState<'domicilio' | 'recogida'>('domicilio');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<BazarPlacedOrder | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState('');
  const [orderError, setOrderError] = useState('');
  const [variantChoice, setVariantChoice] = useState<Record<string, string>>({});
  // One idempotency key per checkout attempt; retries after a network error reuse it.
  const checkoutIdRef = useRef<string>(newCheckoutId());
  /** Content the current idempotency key belongs to: the server rejects a reused key with different content (L-02). */
  const checkoutContentRef = useRef<string>('');

  useBazarHead(business ? `${business.name} · Bazar` : 'Tienda · Bazar');

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setLoadError(false);
    fetchBazarStoreBySlug(slug)
      .then((res) => {
        if (!mounted) return;
        setBusiness(res.business);
        setPaused(res.paused);
        setCategories(res.categories);
        setProducts(res.products);
        setHasMoreProducts(res.hasMoreProducts);
        if (res.business && !res.business.delivery_enabled && res.business.pickup_enabled) {
          setFulfillment('recogida');
        }
      })
      .catch(() => {
        if (mounted) setLoadError(true);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [slug]);

  const storeCurrencies = useMemo(
    () => resolveBusinessCurrencies(business).filter((c) => c.active),
    [business],
  );
  const activeCurrency: BazarCurrencyEntry = useMemo(
    () =>
      storeCurrencies.find((c) => c.code === selectedCurCode) ||
      storeCurrencies.find((c) => c.is_default) ||
      storeCurrencies[0] ||
      { code: 'CUP', symbol: '$', name: 'Peso Cubano', rate_to_cup: 1, active: true, is_default: true },
    [storeCurrencies, selectedCurCode],
  );

  async function loadMoreProducts() {
    if (!business || loadingMore) return;
    setLoadingMore(true); setMoreError(false);
    try {
      const page = await fetchBazarStoreProducts(business.id, products.length);
      setProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...page.products.filter((p) => !seen.has(p.id))];
      });
      setHasMoreProducts(page.hasMore);
    } catch {
      setMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  }

  const filteredProducts = useMemo(() => {
    const term = q.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCatId !== 'all' && p.store_category_id !== activeCatId) return false;
      if (!term) return true;
      return `${p.title} ${p.description} ${p.bazar_category}`.toLowerCase().includes(term);
    });
  }, [products, activeCatId, q]);

  const cartCount = cart.reduce((sum, r) => sum + r.qty, 0);
  const cartTotal = cart.reduce((sum, r) => sum + r.qty * Number(r.product.price_cup || 0), 0);

  const qtyInCart = (rows: CartRow[], productId: string) =>
    rows.filter((r) => r.product.id === productId).reduce((sum, r) => sum + r.qty, 0);

  const resetCheckoutAttempt = () => {
    checkoutIdRef.current = newCheckoutId();
    setOrderError('');
  };

  const addToCart = (product: BazarProduct, variant: string) => {
    if (product.variants.length > 0 && !product.variants.includes(variant)) return;
    setCart((prev) => {
      if (qtyInCart(prev, product.id) >= maxQtyFor(product)) return prev;
      const idx = prev.findIndex((r) => r.product.id === product.id && r.variant === variant);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { product, variant, qty: 1 }];
    });
    setPlacedOrder(null);
    resetCheckoutAttempt();
  };

  const changeQty = (idx: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((r, i) => {
          if (i !== idx) return r;
          if (delta > 0 && qtyInCart(prev, r.product.id) >= maxQtyFor(r.product)) return r;
          return { ...r, qty: r.qty + delta };
        })
        .filter((r) => r.qty > 0),
    );
    resetCheckoutAttempt();
  };

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    if (!business || cart.length === 0 || sending) return;
    setSending(true);
    setOrderError('');
    const items = cart.map((r) => ({ productId: r.product.id, qty: r.qty, ...(r.variant ? { variant: r.variant } : {}) }));
    const deliveryAddress = fulfillment === 'domicilio' ? address.trim() : '';
    const content = JSON.stringify([custName.trim(), custPhone.trim(), fulfillment, deliveryAddress, notes.trim(), items]);
    // Same content = retry of the same attempt (replayed, never duplicated); edited content = a new attempt.
    if (checkoutContentRef.current && checkoutContentRef.current !== content) checkoutIdRef.current = newCheckoutId();
    checkoutContentRef.current = content;
    try {
      // Only identifiers, variant and quantity are sent; the server prices the order.
      const order = await placeBazarStoreOrder({
        businessId: business.id,
        customerName: custName.trim(),
        customerPhone: custPhone.trim(),
        fulfillment,
        deliveryAddress,
        notes: notes.trim(),
        items,
        requestId: checkoutIdRef.current,
      });

      const phoneDigits = (business.whatsapp_phone || business.orders_phone || '').replace(/\D/g, '');
      const lines = [
        `Hola *${business.name}*, nuevo pedido desde Bazar:`,
        ...order.items.map(
          (it) => `• ${it.qty}x ${it.title}${it.variant ? ` (${it.variant})` : ''} — ${cupLabel(it.lineTotalCup ?? it.qty * it.priceCup)}`,
        ),
        `*Total:* ${cupLabel(order.totalCup)}${activeCurrency.code !== 'CUP' ? ` (≈ ${formatConvertedPrice(order.totalCup, activeCurrency)})` : ''}`,
        `*Cliente:* ${custName.trim()} (${custPhone.trim()})`,
        `*Modalidad:* ${fulfillment === 'domicilio' ? `Domicilio · ${address.trim()}` : 'Recogida en tienda'}`,
        notes.trim() ? `*Nota:* ${notes.trim()}` : '',
        `Ref: #${order.orderId.slice(0, 8).toUpperCase()}`,
      ].filter(Boolean);
      const url = phoneDigits ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(lines.join('\n'))}` : '';

      // The order is confirmed by the server before any success state is shown.
      setPlacedOrder(order);
      setWhatsappUrl(url);
      setCart([]);
      setProducts((prev) => prev.map((p) => {
        const bought = order.items.filter((it) => it.productId === p.id).reduce((sum, it) => sum + it.qty, 0);
        return bought && p.stock_qty !== null ? { ...p, stock_qty: Math.max(0, p.stock_qty - bought) } : p;
      }));
      checkoutIdRef.current = newCheckoutId();
      checkoutContentRef.current = '';
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      // Keep the cart and the same idempotency key so a retry cannot duplicate the order.
      setOrderError(err instanceof Error ? err.message : 'No pudimos registrar el pedido.');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="bazar-market">
        <BazarSubHeader title="Bazar" subtitle="Cargando tienda..." />
        <main className="bazar-main">
          <div className="container">
            <div className="bazar-empty-state">
              <p>Cargando catálogo de la tienda...</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!business) {
    return (
      <div className="bazar-market">
        <BazarSubHeader title="Bazar" subtitle={loadError ? 'Error de conexión' : 'Tienda no encontrada'} />
        <main className="bazar-main">
          <div className="container">
            <section className="bazar-empty-state" role={loadError ? 'alert' : undefined}>
              <div className="bazar-empty-state__icon"><Icon name="store" size={34} /></div>
              <h2>{loadError ? 'No pudimos cargar esta tienda' : 'Todavía no hay datos aquí'}</h2>
              <p>{loadError ? 'Revisa tu conexión e inténtalo de nuevo.' : 'Este negocio aún no está publicado o cambió su enlace.'}</p>
              <div className="bazar-empty-state__actions">
                <Link to={bazarPath('/')} className="btn btn--ghost">Volver al Bazar</Link>
                <Link to={bazarPath('/registro')} className="btn bazar-btn-sky">Publicar mi negocio</Link>
              </div>
            </section>
          </div>
        </main>
        <BazarFooter showAds={false} />
      </div>
    );
  }

  const storeStyle = business.store_style || 'clasico';
  const accentHex = business.accent_color || '#0284c7';
  const styleRibbonText =
    business.marquee_text ||
    (storeStyle === 'amazon'
      ? `Marketplace ${business.name} · Pedidos directos por WhatsApp`
      : storeStyle === 'shein'
        ? `${business.name.toUpperCase()} · NUEVOS INGRESOS Y TENDENCIAS`
        : storeStyle === 'temu'
          ? `OFERTAS RELÁMPAGO EN ${business.name.toUpperCase()} · COMPRA DIRECTA`
          : storeStyle === 'boutique'
            ? `${business.name} · Colección curada`
            : '');
  const ctaLabel =
    storeStyle === 'shein'
      ? 'AÑADIR A LA BOLSA'
      : storeStyle === 'temu'
        ? '¡Lo quiero!'
        : storeStyle === 'amazon'
          ? 'Agregar al carrito'
          : storeStyle === 'boutique'
            ? 'Añadir a selección'
            : '+ Añadir al pedido';

  return (
    <div className={`bazar-market bazar-store--${storeStyle}`}>
      <BazarSubHeader
        title={business.name}
        subtitle={`${business.categories[0] || 'Catálogo'} · ${[business.municipality, business.province].filter(Boolean).join(', ')}`}
        right={
          <>
            <Link to={bazarPath('/')} className="btn btn--ghost btn--small">Explorar Bazar</Link>
            {cartCount > 0 && (
              <button type="button" className="btn bazar-btn-sky btn--small" onClick={() => setCartOpen(true)}>
                <Icon name="shopbag" size={14} /> Pedido ({cartCount})
              </button>
            )}
          </>
        }
      />

      {styleRibbonText && (
        <div className="bazar-store-marquee">
          <div className="container">{styleRibbonText}</div>
        </div>
      )}

      <main className="bazar-main">
        <div className="container">
          <section className="bazar-store-hero">
            <div className="bazar-store-hero__cover">
              {business.cover_url ? (
                <BazarImage src={business.cover_url} alt={business.name} fetchPriority="high" loading="eager" />
              ) : (
                <div
                  className="bazar-store-hero__backdrop"
                  style={{
                    background: `linear-gradient(135deg, ${accentHex} 0%, #0c4a6e 100%)`,
                  }}
                >
                  <div className="bazar-store-hero__backdrop-badge">
                    <Icon name="store" size={26} />
                    <span>{business.categories[0] || 'Vitrina digital'}</span>
                  </div>
                </div>
              )}
            </div>
            <div className="bazar-store-hero__info">
              {business.logo_url !== 'none' && (
                <BazarImage
                  src={business.logo_url || '/brand/logo-bazar-192.png'}
                  alt={business.name}
                  className="bazar-store-hero__avatar"
                  width={84}
                  height={84}
                />
              )}
              <div className="bazar-store-hero__copy">
                <div className="bazar-store-hero__badges">
                  <span className="bazar-pill-sky">{business.categories[0] || 'Tienda'}</span>
                  {business.specialty_badge && <span className="bazar-pill-sky">{business.specialty_badge}</span>}
                  {business.verified && <span className="bazar-pill-green">Verificado</span>}
                  <span className="bazar-pill-muted">{activeCurrency.code}</span>
                </div>
                <h1 className="bazar-store-hero__title">{business.name}</h1>
                <p>{business.description || `Bienvenido al catálogo digital de ${business.name}. Haz tu pedido directo por WhatsApp.`}</p>
                <div className="bazar-store-hero__meta">
                  <span><Icon name="pin" size={14} /> {[business.address, business.municipality, business.province].filter(Boolean).join(', ') || business.country}</span>
                  {business.schedule_text && <span><Icon name="clock" size={14} /> {business.schedule_text}</span>}
                  {business.whatsapp_phone && (
                    <a
                      href={`https://wa.me/${business.whatsapp_phone.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Icon name="whatsapp" size={14} /> {business.whatsapp_phone}
                    </a>
                  )}
                  {business.calls_phone && business.calls_phone !== business.whatsapp_phone && (
                    <a href={`tel:${business.calls_phone.replace(/[^\d+]/g, '')}`}>
                      <Icon name="phone" size={14} /> {business.calls_phone}
                    </a>
                  )}
                  {business.socials_json?.instagram && (
                    <a href={`https://instagram.com/${business.socials_json.instagram.replace(/^@/, '')}`} target="_blank" rel="noopener noreferrer">
                      Instagram
                    </a>
                  )}
                  {business.socials_json?.facebook && (
                    <a href={`https://facebook.com/${business.socials_json.facebook.replace(/^\//, '')}`} target="_blank" rel="noopener noreferrer">
                      Facebook
                    </a>
                  )}
                  {business.socials_json?.telegram && (
                    <a href={`https://t.me/${business.socials_json.telegram.replace(/^@/, '')}`} target="_blank" rel="noopener noreferrer">
                      Telegram
                    </a>
                  )}
                  {business.socials_json?.youtube && (
                    <a href={`https://youtube.com/${business.socials_json.youtube.replace(/^\//, '')}`} target="_blank" rel="noopener noreferrer">
                      YouTube
                    </a>
                  )}
                  {business.socials_json?.website && (
                    <a
                      href={business.socials_json.website.startsWith('http') ? business.socials_json.website : `https://${business.socials_json.website}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Icon name="globe" size={14} /> Web
                    </a>
                  )}
                  {business.socials_json?.website2 && (
                    <a
                      href={business.socials_json.website2.startsWith('http') ? business.socials_json.website2 : `https://${business.socials_json.website2}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Icon name="globe" size={14} /> Web 2
                    </a>
                  )}
                </div>
                {(business.delivery_enabled || business.pickup_enabled) && (
                  <div className="bazar-fulfill-pills">
                    {business.delivery_enabled && (
                      <button
                        type="button"
                        className="bazar-fulfill-pill is-delivery"
                        onClick={() => {
                          setFulfillment('domicilio');
                          if (cartCount > 0) setCartOpen(true);
                        }}
                      >
                        <Icon name="shopbag" size={16} />
                        <div>
                          <strong>Domicilio</strong>
                          <small>Disponible ahora</small>
                        </div>
                      </button>
                    )}
                    {business.pickup_enabled && (
                      <button
                        type="button"
                        className="bazar-fulfill-pill is-pickup"
                        onClick={() => {
                          setFulfillment('recogida');
                          if (cartCount > 0) setCartOpen(true);
                        }}
                      >
                        <Icon name="store" size={16} />
                        <div>
                          <strong>Recogida</strong>
                          <small>Disponible ahora</small>
                        </div>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {business.catalog_mode === 'external' && business.external_url && (
                <div className="bazar-store-hero__cta">
                  <a href={business.external_url} target="_blank" rel="noopener noreferrer" className="btn bazar-btn-sky">
                    Abrir tienda externa <Icon name="external" size={14} />
                  </a>
                </div>
              )}
            </div>
          </section>

          {paused ? (
            <section className="bazar-empty-state">
              <div className="bazar-empty-state__icon"><Icon name="clock" size={34} /></div>
              <h2>Este catálogo está temporalmente pausado</h2>
              <p>Si eres el dueño de {business.name}, recarga créditos de permanencia en tu panel para reactivarlo al instante.</p>
              <div className="bazar-empty-state__actions">
                <Link to={bazarPath('/')} className="btn btn--ghost">Volver al Bazar</Link>
                <Link to={bazarPath('/panel')} className="btn bazar-btn-sky">Ir a mi panel</Link>
              </div>
            </section>
          ) : (
            <>
              <div className="bazar-store-controls">
                <div className="bazar-store-cats">
                  <button
                    type="button"
                    className={activeCatId === 'all' ? 'is-active' : ''}
                    onClick={() => setActiveCatId('all')}
                  >
                    Todos ({products.length})
                  </button>
                  {categories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={activeCatId === c.id ? 'is-active' : ''}
                      onClick={() => setActiveCatId(c.id)}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
                <div className="bazar-top-search bazar-top-search--store">
                  <Icon name="search" size={16} />
                  <input
                    type="search"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Buscar producto en esta tienda..."
                  />
                </div>
                {storeCurrencies.length > 1 && (
                  <div className="bazar-store-cats" aria-label="Selector de moneda">
                    {storeCurrencies.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        className={`bazar-cur-switch-btn ${activeCurrency.code === c.code ? 'is-active' : ''}`}
                        onClick={() => setSelectedCurCode(c.code)}
                      >
                        <CurrencyBadgeIcon code={c.code} size={16} />
                        <span>{c.code}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {filteredProducts.length === 0 ? (
                <section className="bazar-empty-state">
                  <div className="bazar-empty-state__icon"><Icon name="shopbag" size={34} /></div>
                  <h2>Todavía no hay datos aquí</h2>
                  <p>{products.length === 0 ? 'Esta tienda aún está cargando sus primeros productos.' : 'Ningún producto coincide con ese filtro.'}</p>
                  {products.length > 0 && (
                    <button type="button" className="btn btn--ghost" onClick={() => { setActiveCatId('all'); setQ(''); }}>
                      Ver todos los productos
                    </button>
                  )}
                </section>
              ) : (
                <div className="bazar-product-grid">
                  {filteredProducts.map((p) => {
                    const soldOut = p.stock_qty !== null && p.stock_qty <= 0;
                    const priceFormatted = formatConvertedPrice(Number(p.price_cup || 0), activeCurrency);
                    const compareFormatted =
                      p.compare_price_cup && p.compare_price_cup > p.price_cup
                        ? formatConvertedPrice(Number(p.compare_price_cup), activeCurrency)
                        : '';
                    return (
                      <article key={p.id} className="bazar-product-card">
                        <div className="bazar-product-card__media">
                          {p.thumb_url || p.image_url || p.has_image ? (
                            <BazarProductImage product={p} alt={p.title} loading="lazy" />
                          ) : business.logo_url && business.logo_url !== 'none' ? (
                            <BazarImage src={business.logo_url} alt={p.title} loading="lazy" className="is-logo-fallback" />
                          ) : (
                            <div className="bazar-prod-placeholder" aria-hidden="true">
                              <Icon name="shopbag" size={28} />
                            </div>
                          )}
                          {soldOut && <span className="bazar-product-card__cat is-soldout">Agotado</span>}
                          {!soldOut && p.is_featured && (
                            <span className="bazar-product-card__cat">
                              {storeStyle === 'temu' ? 'OFERTA' : storeStyle === 'shein' ? 'FLASH' : storeStyle === 'amazon' ? 'TOP' : 'Destacado'}
                            </span>
                          )}
                        </div>
                        <div className="bazar-product-card__body">
                          {storeStyle === 'temu' && !soldOut && (
                            <span className="bazar-temu-deal">Precio directo · Top tienda</span>
                          )}
                          {storeStyle === 'shein' && (
                            <span className="bazar-shein-tag">{p.bazar_category}</span>
                          )}
                          <h3>{p.title}</h3>
                          {p.description && <p className="bazar-product-card__desc">{p.description}</p>}
                          <div className="bazar-product-card__prices">
                            <p className="bazar-product-card__price">{priceFormatted}</p>
                            {compareFormatted && (
                              <span className="bazar-product-card__compare">{compareFormatted}</span>
                            )}
                          </div>

                          <div className="bazar-product-card__actions">
                            {p.variants.length > 0 && !soldOut && (
                              <select
                                aria-label={`Variante de ${p.title}`}
                                value={variantChoice[p.id] ?? ''}
                                onChange={(e) => setVariantChoice((prev) => ({ ...prev, [p.id]: e.target.value }))}
                              >
                                <option value="">Elige una opción</option>
                                {p.variants.map((v) => <option key={v} value={v}>{v}</option>)}
                              </select>
                            )}
                            <button
                              type="button"
                              disabled={soldOut || (p.variants.length > 0 && !variantChoice[p.id]) || qtyInCart(cart, p.id) >= maxQtyFor(p)}
                              className="btn bazar-btn-sky btn--small bazar-btn-block"
                              onClick={() => addToCart(p, variantChoice[p.id] ?? '')}
                            >
                              {soldOut ? 'Sin stock' : p.variants.length > 0 && !variantChoice[p.id] ? 'Elige una opción' : ctaLabel}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
              {hasMoreProducts && (
                <div className="bazar-load-more">
                  <button type="button" className="btn btn--ghost" disabled={loadingMore} onClick={() => void loadMoreProducts()}>
                    {loadingMore ? 'Cargando…' : 'Ver más productos'}
                  </button>
                  {moreError && <p role="alert">No pudimos cargar más productos. Inténtalo de nuevo.</p>}
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {cartCount > 0 && !cartOpen && (
        <div className="bazar-cart-bar">
          <div className="container bazar-cart-bar__inner">
            <div>
              <strong>{cartCount} {cartCount === 1 ? 'producto' : 'productos'}</strong>
              <span> · Total estimado: {formatConvertedPrice(cartTotal, activeCurrency)}</span>
            </div>
            <button type="button" className="btn bazar-btn-sky btn--small" onClick={() => setCartOpen(true)}>
              Finalizar pedido por WhatsApp
            </button>
          </div>
        </div>
      )}

      {cartOpen && (
        <div className="bazar-modal-backdrop" onClick={() => setCartOpen(false)}>
          <div className="bazar-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="bazar-modal-head">
              <h2>Tu pedido en {business.name}</h2>
              <button type="button" onClick={() => setCartOpen(false)} aria-label="Cerrar">×</button>
            </div>

            {placedOrder ? (
              <div className="bazar-order-done">
                <Icon name="check" size={32} />
                <h3>Pedido registrado</h3>
                <p>
                  Referencia #{placedOrder.orderId.slice(0, 8).toUpperCase()} · Total {cupLabel(placedOrder.totalCup)}.
                  {whatsappUrl ? ' Confirma tu pedido con el negocio por WhatsApp.' : ' El negocio lo verá en su panel.'}
                </p>
                {whatsappUrl && (
                  <a className="btn bazar-btn-sky" href={whatsappUrl} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
                )}
                <button type="button" className="btn btn--ghost" onClick={() => setCartOpen(false)}>Cerrar</button>
              </div>
            ) : (
              <form onSubmit={handleCheckout} className="bazar-form">
                <div className="bazar-cart-items">
                  {cart.map((r, i) => (
                    <div key={`${r.product.id}-${r.variant}`} className="bazar-cart-row">
                      <div>
                        <strong>{r.product.title}{r.variant ? ` · ${r.variant}` : ''}</strong>
                        <small>{formatConvertedPrice(Number(r.product.price_cup || 0), activeCurrency)}</small>
                      </div>
                      <div className="bazar-qty-ctrl">
                        <button type="button" onClick={() => changeQty(i, -1)}>-</button>
                        <span>{r.qty}</span>
                        <button
                          type="button"
                          aria-label={`Añadir otra unidad de ${r.product.title}`}
                          disabled={qtyInCart(cart, r.product.id) >= maxQtyFor(r.product)}
                          onClick={() => changeQty(i, 1)}
                        >+</button>
                      </div>
                    </div>
                  ))}
                  <div className="bazar-cart-total">
                    <span>Total estimado (el negocio confirma con precios vigentes)</span>
                    <strong>{formatConvertedPrice(cartTotal, activeCurrency)}</strong>
                  </div>
                </div>

                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label>Tu nombre *</label>
                    <input type="text" required value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="Nombre y apellido" />
                  </div>
                  <div className="bazar-field">
                    <label>Tu teléfono / WhatsApp *</label>
                    <input type="tel" required value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="+53 5..." />
                  </div>
                </div>

                <div className="bazar-mode-switch">
                  {business.delivery_enabled && (
                    <button type="button" className={fulfillment === 'domicilio' ? 'is-active' : ''} onClick={() => setFulfillment('domicilio')}>
                      <strong>Envío a domicilio</strong>
                    </button>
                  )}
                  {business.pickup_enabled && (
                    <button type="button" className={fulfillment === 'recogida' ? 'is-active' : ''} onClick={() => setFulfillment('recogida')}>
                      <strong>Recoger en tienda</strong>
                    </button>
                  )}
                </div>

                {fulfillment === 'domicilio' && (
                  <div className="bazar-field">
                    <label>Dirección exacta de entrega *</label>
                    <input type="text" required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle, número, entre calles, municipio..." />
                  </div>
                )}

                <div className="bazar-field">
                  <label>Nota adicional (opcional)</label>
                  <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Talla, color, horario..." />
                </div>

                {orderError && (
                  <p className="bazar-alert bazar-alert--error" role="alert">{orderError} Tu carrito se conserva.</p>
                )}
                <button type="submit" className="btn bazar-btn-sky bazar-btn-block" disabled={sending || cart.length === 0}>
                  {sending ? 'Enviando pedido...' : 'Enviar pedido por WhatsApp'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <BazarFooter showAds />
    </div>
  );
}
