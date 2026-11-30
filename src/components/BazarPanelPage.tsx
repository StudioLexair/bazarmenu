import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import logoBazarInline from '../assets/logo-bazar-square-256.webp?inline';
import { whatsappLink } from '../content';
import { BAZAR_CATEGORIES, type BazarCategory } from '../data/solutions';
import {
  BAZAR_COUNTRIES,
  BAZAR_RECHARGE_PACKAGES,
  CUBA_PROVINCES,
  compressBazarImage,
  deleteBazarProduct,
  deleteStoreCategory,
  fetchMerchantBusinesses,
  fetchMerchantStoreData,
  formatMoneyCup,
  permanenceSummary,
  publicStoreUrl,
  requestBazarRecharge,
  saveBazarProduct,
  saveStoreCategory,
  signOutBazarMerchant,
  updateBazarBusiness,
  updateBazarOrderStatus,
  updateBazarPassword,
  type BazarBusiness,
  type BazarCreditEntry,
  type BazarOrder,
  type BazarOrderStatus,
  type BazarProduct,
  type BazarStoreCategory,
} from '../lib/bazar';
import { getSupabase } from '../lib/supabase';
import { useBazarHead } from './BazarChrome';
import { BazarMapPicker } from './BazarMapPicker';
import { Icon } from './Icon';

type PanelTab =
  | 'dashboard'
  | 'info'
  | 'currency'
  | 'categories'
  | 'products'
  | 'stock'
  | 'orders'
  | 'promotions'
  | 'billing'
  | 'account';

const REG_CATS = BAZAR_CATEGORIES.filter((c) => c.id !== 'Todos') as readonly {
  id: Exclude<BazarCategory, 'Todos'>;
  label: string;
}[];

export function BazarPanelPage() {
  useBazarHead('Panel de Negocio · Bazar Studio Lexair');
  const navigate = useNavigate();

  const [authChecked, setAuthChecked] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [businesses, setBusinesses] = useState<BazarBusiness[]>([]);
  const [activeBizId, setActiveBizId] = useState<string>('');
  const [tab, setTab] = useState<PanelTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [categories, setCategories] = useState<BazarStoreCategory[]>([]);
  const [products, setProducts] = useState<BazarProduct[]>([]);
  const [orders, setOrders] = useState<BazarOrder[]>([]);
  const [ledger, setLedger] = useState<BazarCreditEntry[]>([]);
  const [loadingStore, setLoadingStore] = useState(false);

  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const flash = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const loadBusinesses = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) {
      setAuthChecked(true);
      return;
    }
    const { data } = await sb.auth.getUser();
    if (!data.user) {
      setAuthChecked(true);
      setUserEmail(null);
      return;
    }
    setUserEmail(data.user.email ?? '');
    const list = await fetchMerchantBusinesses();
    setBusinesses(list);
    if (list.length > 0) {
      setActiveBizId((prev) => (prev && list.some((b) => b.id === prev) ? prev : list[0].id));
    }
    setAuthChecked(true);
  }, []);

  useEffect(() => {
    void loadBusinesses();
  }, [loadBusinesses]);

  const biz = useMemo(
    () => businesses.find((b) => b.id === activeBizId) ?? businesses[0] ?? null,
    [businesses, activeBizId],
  );

  const reloadStoreData = useCallback(async (businessId: string) => {
    setLoadingStore(true);
    try {
      const data = await fetchMerchantStoreData(businessId);
      setCategories(data.categories);
      setProducts(data.products);
      setOrders(data.orders);
      setLedger(data.ledger);
    } finally {
      setLoadingStore(false);
    }
  }, []);

  useEffect(() => {
    if (biz?.id) void reloadStoreData(biz.id);
  }, [biz?.id, reloadStoreData]);

  // ---------- Estado editable Info del negocio ----------
  const [infoForm, setInfoForm] = useState<Partial<BazarBusiness>>({});
  const [savingInfo, setSavingInfo] = useState(false);

  useEffect(() => {
    if (!biz) return;
    setInfoForm({
      name: biz.name,
      description: biz.description,
      categories: biz.categories,
      catalog_mode: biz.catalog_mode,
      external_url: biz.external_url,
      logo_url: biz.logo_url,
      cover_url: biz.cover_url,
      country: biz.country,
      province: biz.province,
      municipality: biz.municipality,
      address: biz.address,
      lat: Number(biz.lat) || 22.4069,
      lng: Number(biz.lng) || -79.9647,
      orders_phone: biz.orders_phone,
      whatsapp_phone: biz.whatsapp_phone,
      contact_email: biz.contact_email,
      delivery_enabled: biz.delivery_enabled,
      pickup_enabled: biz.pickup_enabled,
      schedule_text: biz.schedule_text,
      currency: biz.currency,
      usd_rate: Number(biz.usd_rate) || 0,
      marquee_text: biz.marquee_text,
      is_listed: biz.is_listed,
    });
  }, [biz]);

  const handleImageUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    field: 'logo_url' | 'cover_url',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const maxSide = field === 'logo_url' ? 512 : 1200;
      const dataUrl = await compressBazarImage(file, maxSide, field === 'logo_url' ? 180_000 : 320_000);
      setInfoForm((prev) => ({ ...prev, [field]: dataUrl }));
      flash('ok', 'Imagen lista. Pulsa "Guardar cambios" para publicarla.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'No pudimos cargar esa imagen.');
    }
  };

  const toggleCategoryTag = (cat: string) => {
    setInfoForm((prev) => {
      const cur = prev.categories ?? [];
      if (cur.includes(cat)) {
        return { ...prev, categories: cur.length > 1 ? cur.filter((x) => x !== cat) : cur };
      }
      if (cur.length >= 3) {
        flash('err', 'Puedes elegir hasta 3 categorías principales para tu negocio.');
        return prev;
      }
      return { ...prev, categories: [...cur, cat] };
    });
  };

  const saveBusinessInfo = async (e: FormEvent) => {
    e.preventDefault();
    if (!biz) return;
    setSavingInfo(true);
    try {
      const updated = await updateBazarBusiness(biz.id, infoForm);
      setBusinesses((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      flash('ok', 'Datos del negocio guardados correctamente.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Error al guardar.');
    } finally {
      setSavingInfo(false);
    }
  };

  // ---------- Categorías internas ----------
  const [catName, setCatName] = useState('');
  const [editingCat, setEditingCat] = useState<BazarStoreCategory | null>(null);

  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!biz || !catName.trim()) return;
    try {
      await saveStoreCategory(biz.id, {
        id: editingCat?.id,
        name: catName.trim(),
        active: true,
        sort_order: editingCat ? editingCat.sort_order : categories.length,
      });
      setCatName('');
      setEditingCat(null);
      await reloadStoreData(biz.id);
      flash('ok', 'Categoría guardada.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'No se pudo guardar.');
    }
  };

  // ---------- Productos ----------
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [prodSearch, setProdSearch] = useState('');
  const [prodDraft, setProdDraft] = useState<{
    id?: string;
    title: string;
    description: string;
    store_category_id: string;
    bazar_category: string;
    price_cup: string;
    compare_price_cup: string;
    stock_qty: string;
    variantsText: string;
    image_url: string;
    is_featured: boolean;
    active: boolean;
  }>({
    title: '',
    description: '',
    store_category_id: '',
    bazar_category: 'Tienda general',
    price_cup: '',
    compare_price_cup: '',
    stock_qty: '',
    variantsText: '',
    image_url: '',
    is_featured: true,
    active: true,
  });

  const openNewProduct = () => {
    setProdDraft({
      title: '',
      description: '',
      store_category_id: categories[0]?.id ?? '',
      bazar_category: biz?.categories[0] ?? 'Tienda general',
      price_cup: '',
      compare_price_cup: '',
      stock_qty: '',
      variantsText: '',
      image_url: '',
      is_featured: true,
      active: true,
    });
    setProdModalOpen(true);
  };

  const openEditProduct = (p: BazarProduct) => {
    setProdDraft({
      id: p.id,
      title: p.title,
      description: p.description,
      store_category_id: p.store_category_id ?? '',
      bazar_category: p.bazar_category,
      price_cup: String(p.price_cup),
      compare_price_cup: p.compare_price_cup ? String(p.compare_price_cup) : '',
      stock_qty: p.stock_qty === null ? '' : String(p.stock_qty),
      variantsText: (p.variants ?? []).join(', '),
      image_url: p.image_url,
      is_featured: p.is_featured,
      active: p.active,
    });
    setProdModalOpen(true);
  };

  const handleProductPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressBazarImage(file, 900, 260_000);
      setProdDraft((prev) => ({ ...prev, image_url: url }));
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    }
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!biz || !prodDraft.title.trim()) return;
    try {
      await saveBazarProduct(biz.id, {
        id: prodDraft.id,
        title: prodDraft.title.trim(),
        description: prodDraft.description,
        store_category_id: prodDraft.store_category_id || null,
        bazar_category: prodDraft.bazar_category,
        price_cup: Number(prodDraft.price_cup || 0),
        compare_price_cup: prodDraft.compare_price_cup ? Number(prodDraft.compare_price_cup) : null,
        currency: biz.currency || 'CUP',
        stock_qty: prodDraft.stock_qty === '' ? null : Number(prodDraft.stock_qty),
        variants: prodDraft.variantsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        image_url: prodDraft.image_url,
        is_featured: prodDraft.is_featured,
        active: prodDraft.active,
      });
      setProdModalOpen(false);
      await reloadStoreData(biz.id);
      flash('ok', 'Producto publicado en tu catálogo.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Error guardando producto.');
    }
  };

  // ---------- Recargas / Créditos de permanencia ----------
  const [rechargeAmount, setRechargeAmount] = useState('2500');
  const [rechargeCycle, setRechargeCycle] = useState('mensual');
  const [rechargeNote, setRechargeNote] = useState('');
  const [requestingRecharge, setRequestingRecharge] = useState(false);

  const handleRequestRecharge = async (e: FormEvent) => {
    e.preventDefault();
    if (!biz) return;
    const amount = Number(rechargeAmount);
    if (!Number.isFinite(amount) || amount < 50) {
      flash('err', 'Ingresa un monto de recarga mínimo de 50 CUP.');
      return;
    }
    setRequestingRecharge(true);
    try {
      const entry = await requestBazarRecharge(biz.id, amount, rechargeCycle, rechargeNote.trim());
      await reloadStoreData(biz.id);
      flash('ok', `Solicitud ${entry.reference} registrada. Envía el comprobante por WhatsApp para acreditarla.`);
      setRechargeNote('');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'No pudimos registrar la solicitud.');
    } finally {
      setRequestingRecharge(false);
    }
  };

  // ---------- Cambio de contraseña ----------
  const [newPass, setNewPass] = useState('');

  if (!authChecked) {
    return (
      <div className="bazar-market">
        <div className="bazar-empty-state" style={{ marginTop: 64 }}>
          <p>Cargando tu panel de comercio...</p>
        </div>
      </div>
    );
  }

  if (!userEmail) {
    return (
      <div className="bazar-market">
        <div className="container" style={{ padding: '48px 0' }}>
          <section className="bazar-empty-state">
            <div className="bazar-empty-state__icon"><Icon name="lock" size={34} /></div>
            <h2>Inicia sesión para entrar a tu panel</h2>
            <p>Accede con el correo y contraseña con los que registraste tu negocio en Bazar Studio Lexair.</p>
            <div className="bazar-empty-state__actions">
              <Link to="/bazar/acceder" className="btn bazar-btn-sky">Acceder a mi cuenta</Link>
              <Link to="/bazar/registro" className="btn btn--ghost">Registrar negocio (7 días gratis)</Link>
            </div>
          </section>
        </div>
      </div>
    );
  }

  if (!biz) {
    return (
      <div className="bazar-market">
        <div className="container" style={{ padding: '48px 0' }}>
          <section className="bazar-empty-state">
            <div className="bazar-empty-state__icon"><Icon name="store" size={34} /></div>
            <h2>Todavía no tienes un negocio registrado</h2>
            <p>Tu sesión ({userEmail}) está activa. Crea ahora tu primera tienda con 7 días gratis.</p>
            <div className="bazar-empty-state__actions">
              <Link to="/bazar/registro" className="btn bazar-btn-sky">+ Crear mi primer negocio</Link>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => signOutBazarMerchant().then(() => navigate('/bazar/acceder'))}
              >
                Cerrar sesión
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const perm = permanenceSummary(biz);
  const storeHref = publicStoreUrl(biz);
  const filteredProds = products.filter((p) => {
    const t = prodSearch.trim().toLowerCase();
    return !t || `${p.title} ${p.bazar_category} ${p.description}`.toLowerCase().includes(t);
  });

  const navItems: { group: string; items: { id: PanelTab; label: string; icon: string }[] }[] = [
    {
      group: 'Resumen',
      items: [{ id: 'dashboard', label: 'Panel general', icon: 'home' }],
    },
    {
      group: 'Ajustes del negocio',
      items: [
        { id: 'info', label: 'Info del negocio', icon: 'store' },
        { id: 'currency', label: 'Moneda y tasas', icon: 'wallet' },
        { id: 'promotions', label: 'Banner y avisos', icon: 'megaphone' },
      ],
    },
    {
      group: 'Gestión del catálogo',
      items: [
        { id: 'categories', label: 'Categorías', icon: 'grid' },
        { id: 'products', label: 'Productos', icon: 'shopbag' },
        { id: 'stock', label: 'Inventario / Stock', icon: 'database' },
      ],
    },
    {
      group: 'Ventas',
      items: [{ id: 'orders', label: `Pedidos (${orders.filter((o) => o.status === 'pendiente').length})`, icon: 'basket' }],
    },
    {
      group: 'Permanencia y cuenta',
      items: [
        { id: 'billing', label: 'Créditos de permanencia', icon: 'creditCard' },
        { id: 'account', label: 'Cuenta y seguridad', icon: 'shield' },
      ],
    },
  ];

  return (
    <div className="bazar-market bazar-panel-shell">
      {/* Barra móvil */}
      <div className="bazar-panel-mobilebar">
        <button type="button" className="btn btn--ghost btn--small" onClick={() => setSidebarOpen((o) => !o)}>
          ☰ Menú
        </button>
        <strong>{biz.name}</strong>
        <span className={`bazar-bal-pill is-${perm.tone}`}>{formatMoneyCup(perm.creditsCup)}</span>
      </div>

      {/* Sidebar izquierdo */}
      <aside className={`bazar-panel-sidebar ${sidebarOpen ? 'is-open' : ''}`}>
        <div className="bazar-panel-brand">
          <Link to="/bazar" className="bazar-brand-pill">
            <img src={logoBazarInline} alt="" width={34} height={34} className="bazar-brand-pill__img" />
            <div>
              <strong>Bazar Lexair</strong>
              <small>Panel de comercio</small>
            </div>
          </Link>
          <button type="button" className="bazar-panel-close" onClick={() => setSidebarOpen(false)}>×</button>
        </div>

        {/* Selector de negocio */}
        <div className="bazar-panel-bizbox">
          {businesses.length > 1 ? (
            <select
              value={biz.id}
              onChange={(e) => setActiveBizId(e.target.value)}
              aria-label="Cambiar negocio"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          ) : (
            <div className="bazar-panel-bizname">
              <img src={biz.logo_url || '/brand/logo-bazar-192.png'} alt="" width={32} height={32} />
              <div>
                <strong>{biz.name}</strong>
                <span>/bazar/tienda/{biz.slug}</span>
              </div>
            </div>
          )}

          <div className="bazar-panel-bizlinks">
            <a href={storeHref} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--small">
              Ver tienda <Icon name="external" size={12} />
            </a>
            <Link to="/bazar/registro" className="btn btn--ghost btn--small">+ Otro</Link>
          </div>
        </div>

        {/* Widget de Créditos de Permanencia */}
        <div className={`bazar-perm-card is-${perm.tone}`}>
          <div className="bazar-perm-card__top">
            <span>Saldo de permanencia</span>
            <span className="bazar-perm-badge">{perm.isTrial ? 'Prueba 7 días' : 'Plan Bazar'}</span>
          </div>
          <div className="bazar-perm-card__amount">{formatMoneyCup(perm.creditsCup)}</div>
          <p className="bazar-perm-card__meta">
            {perm.label} · vence {perm.activeUntilFormatted}
          </p>
          <button
            type="button"
            className="btn bazar-btn-sky btn--small bazar-btn-block"
            onClick={() => {
              setTab('billing');
              setSidebarOpen(false);
            }}
          >
            Recargar permanencia
          </button>
        </div>

        <nav className="bazar-panel-nav" aria-label="Menú del panel">
          {navItems.map((grp) => (
            <div key={grp.group} className="bazar-panel-nav__group">
              <div className="bazar-panel-nav__title">{grp.group}</div>
              {grp.items.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  className={`bazar-panel-nav__btn ${tab === it.id ? 'is-active' : ''}`}
                  onClick={() => {
                    setTab(it.id);
                    setSidebarOpen(false);
                  }}
                >
                  <Icon name={it.icon} size={16} />
                  <span>{it.label}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="bazar-panel-foot">
          <Link to="/bazar" className="bazar-panel-foot__link">← Ir al directorio Bazar</Link>
          <button
            type="button"
            className="bazar-panel-foot__logout"
            onClick={() => signOutBazarMerchant().then(() => navigate('/bazar/acceder'))}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Contenido principal */}
      <main className="bazar-panel-main">
        {toast && (
          <div className={`bazar-toast is-${toast.kind}`} role="status">
            {toast.text}
          </div>
        )}

        {tab === 'dashboard' && (
          <div className="bazar-panel-section">
            <header className="bazar-panel-head">
              <div>
                <h1>Resumen de {biz.name}</h1>
                <p>Estado en vivo de tu catálogo, pedidos y saldo de permanencia.</p>
              </div>
              <a href={storeHref} target="_blank" rel="noopener noreferrer" className="btn bazar-btn-sky btn--small">
                Abrir tienda pública <Icon name="external" size={14} />
              </a>
            </header>

            <div className="bazar-kpi-grid">
              <div className="bazar-kpi-card">
                <span>Saldo de permanencia</span>
                <strong className={`is-${perm.tone}`}>{formatMoneyCup(perm.creditsCup)}</strong>
                <small>{perm.daysLeft} días restantes · {perm.dailyRateCup.toFixed(2)} CUP/día</small>
              </div>
              <div className="bazar-kpi-card">
                <span>Productos activos</span>
                <strong>{products.filter((p) => p.active).length}</strong>
                <small>{categories.length} categorías en tienda</small>
              </div>
              <div className="bazar-kpi-card">
                <span>Pedidos recibidos</span>
                <strong>{orders.length || biz.orders_count}</strong>
                <small>{orders.filter((o) => o.status === 'pendiente').length} pendientes por atender</small>
              </div>
              <div className="bazar-kpi-card">
                <span>Visitas registradas</span>
                <strong>{biz.views_count}</strong>
                <small>{biz.verified ? 'Negocio verificado' : 'Activo en el directorio'}</small>
              </div>
            </div>

            <div className="bazar-panel-card">
              <h2>Checklist rápido para vender más</h2>
              <div className="bazar-checklist">
                <button type="button" onClick={() => setTab('info')} className={biz.logo_url ? 'is-done' : ''}>
                  <strong>1. Sube tu logotipo, portada y ubicación en mapa</strong>
                  <span>{biz.logo_url ? 'Completado' : 'Pendiente →'}</span>
                </button>
                <button type="button" onClick={() => setTab('products')} className={products.length > 0 ? 'is-done' : ''}>
                  <strong>2. Publica tus primeros productos y precios</strong>
                  <span>{products.length > 0 ? `${products.length} cargados` : 'Agregar producto →'}</span>
                </button>
                <button type="button" onClick={() => setTab('billing')} className={!perm.isPaused ? 'is-done' : ''}>
                  <strong>3. Mantén tu saldo de permanencia por encima de 0 CUP</strong>
                  <span>{perm.daysLeft} días disponibles</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'info' && (
          <div className="bazar-panel-section">
            <header className="bazar-panel-head">
              <div>
                <h1>Info del negocio</h1>
                <p>Edita tu imagen, categorías en el Bazar, descripción, dirección exacta y horarios.</p>
              </div>
            </header>

            <form onSubmit={saveBusinessInfo} className="bazar-panel-card bazar-form">
              <div className="bazar-media-uploads">
                <div className="bazar-upload-box">
                  <label>Imagen del perfil (Logo)</label>
                  <div className="bazar-upload-preview is-logo">
                    <img src={infoForm.logo_url || '/brand/logo-bazar-192.png'} alt="Logo del negocio" />
                    <label className="btn btn--ghost btn--small">
                      Cambiar logo
                      <input type="file" accept="image/*" hidden onChange={(e) => void handleImageUpload(e, 'logo_url')} />
                    </label>
                  </div>
                </div>

                <div className="bazar-upload-box">
                  <label>Imagen de portada</label>
                  <div className="bazar-upload-preview is-cover">
                    <img src={infoForm.cover_url || '/portfolio/yoleshop-desktop.webp'} alt="Portada del negocio" />
                    <label className="btn btn--ghost btn--small">
                      Cambiar portada
                      <input type="file" accept="image/*" hidden onChange={(e) => void handleImageUpload(e, 'cover_url')} />
                    </label>
                  </div>
                </div>
              </div>

              <div className="bazar-field-row">
                <div className="bazar-field">
                  <label>Nombre del negocio *</label>
                  <input
                    type="text"
                    required
                    value={infoForm.name ?? ''}
                    onChange={(e) => setInfoForm((p) => ({ ...p, name: e.target.value }))}
                  />
                </div>
                <div className="bazar-field">
                  <label>Modo de catálogo</label>
                  <select
                    value={infoForm.catalog_mode ?? 'bazar'}
                    onChange={(e) => setInfoForm((p) => ({ ...p, catalog_mode: e.target.value as 'bazar' | 'external' }))}
                  >
                    <option value="bazar">Catálogo nativo dentro del Bazar</option>
                    <option value="external">Enlazar mi web externa</option>
                  </select>
                </div>
              </div>

              {infoForm.catalog_mode === 'external' && (
                <div className="bazar-field">
                  <label>Enlace de tu tienda externa</label>
                  <input
                    type="url"
                    value={infoForm.external_url ?? ''}
                    onChange={(e) => setInfoForm((p) => ({ ...p, external_url: e.target.value }))}
                    placeholder="https://..."
                  />
                </div>
              )}

              <div className="bazar-field">
                <label>Categorías en el Bazar (hasta 3)</label>
                <div className="bazar-tag-picker">
                  {REG_CATS.map((c) => {
                    const selected = (infoForm.categories ?? []).includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`bazar-tag-chip ${selected ? 'is-active' : ''}`}
                        onClick={() => toggleCategoryTag(c.id)}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bazar-field">
                <label>Descripción del negocio</label>
                <textarea
                  rows={3}
                  value={infoForm.description ?? ''}
                  onChange={(e) => setInfoForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Cuéntale a los clientes qué vendes, horarios de entrega o métodos de pago..."
                />
              </div>

              <div className="bazar-field-row">
                <div className="bazar-field">
                  <label>País</label>
                  <select
                    value={infoForm.country ?? 'Cuba'}
                    onChange={(e) => setInfoForm((p) => ({ ...p, country: e.target.value }))}
                  >
                    {BAZAR_COUNTRIES.map((c) => (
                      <option key={c.name} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="bazar-field">
                  <label>Provincia / Estado</label>
                  {(infoForm.country ?? 'Cuba') === 'Cuba' ? (
                    <select
                      value={infoForm.province ?? 'Villa Clara'}
                      onChange={(e) => setInfoForm((p) => ({ ...p, province: e.target.value }))}
                    >
                      {CUBA_PROVINCES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={infoForm.province ?? ''}
                      onChange={(e) => setInfoForm((p) => ({ ...p, province: e.target.value }))}
                    />
                  )}
                </div>
              </div>

              <div className="bazar-field-row">
                <div className="bazar-field">
                  <label>Municipio / Zona</label>
                  <input
                    type="text"
                    value={infoForm.municipality ?? ''}
                    onChange={(e) => setInfoForm((p) => ({ ...p, municipality: e.target.value }))}
                  />
                </div>
                <div className="bazar-field">
                  <label>Dirección exacta</label>
                  <input
                    type="text"
                    value={infoForm.address ?? ''}
                    onChange={(e) => setInfoForm((p) => ({ ...p, address: e.target.value }))}
                    placeholder="Calle, número, entre calles..."
                  />
                </div>
              </div>

              <div className="bazar-field">
                <label>Fija la posición exacta en el mapa</label>
                <BazarMapPicker
                  lat={Number(infoForm.lat) || 22.4069}
                  lng={Number(infoForm.lng) || -79.9647}
                  province={infoForm.province ?? 'Villa Clara'}
                  onChange={({ lat, lng }) => setInfoForm((p) => ({ ...p, lat, lng }))}
                />
              </div>

              <div className="bazar-field-row">
                <div className="bazar-field">
                  <label>WhatsApp / Teléfono de pedidos</label>
                  <input
                    type="tel"
                    value={infoForm.whatsapp_phone ?? ''}
                    onChange={(e) => setInfoForm((p) => ({ ...p, whatsapp_phone: e.target.value, orders_phone: e.target.value }))}
                  />
                </div>
                <div className="bazar-field">
                  <label>Correo público de contacto</label>
                  <input
                    type="email"
                    value={infoForm.contact_email ?? ''}
                    onChange={(e) => setInfoForm((p) => ({ ...p, contact_email: e.target.value }))}
                  />
                </div>
              </div>

              <div className="bazar-field">
                <label>Horario de atención</label>
                <input
                  type="text"
                  value={infoForm.schedule_text ?? ''}
                  onChange={(e) => setInfoForm((p) => ({ ...p, schedule_text: e.target.value }))}
                  placeholder="Ej. Lunes a Sábado · 9:00 AM - 6:00 PM"
                />
              </div>

              <div className="bazar-toggles-row">
                <label className="bazar-checkbox">
                  <input
                    type="checkbox"
                    checked={Boolean(infoForm.delivery_enabled)}
                    onChange={(e) => setInfoForm((p) => ({ ...p, delivery_enabled: e.target.checked }))}
                  />
                  <span>Servicio de entrega a domicilio</span>
                </label>
                <label className="bazar-checkbox">
                  <input
                    type="checkbox"
                    checked={Boolean(infoForm.pickup_enabled)}
                    onChange={(e) => setInfoForm((p) => ({ ...p, pickup_enabled: e.target.checked }))}
                  />
                  <span>Recogida en tienda</span>
                </label>
                <label className="bazar-checkbox">
                  <input
                    type="checkbox"
                    checked={infoForm.is_listed !== false}
                    onChange={(e) => setInfoForm((p) => ({ ...p, is_listed: e.target.checked }))}
                  />
                  <span>Visible en el directorio público del Bazar</span>
                </label>
              </div>

              <div className="bazar-form-actions">
                <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo}>
                  {savingInfo ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === 'currency' && (
          <div className="bazar-panel-section">
            <header className="bazar-panel-head">
              <div>
                <h1>Moneda y tasas</h1>
                <p>Define la moneda principal de tus productos y referencia opcional en USD.</p>
              </div>
            </header>
            <form onSubmit={saveBusinessInfo} className="bazar-panel-card bazar-form">
              <div className="bazar-field-row">
                <div className="bazar-field">
                  <label>Moneda principal del catálogo</label>
                  <select
                    value={infoForm.currency ?? 'CUP'}
                    onChange={(e) => setInfoForm((p) => ({ ...p, currency: e.target.value }))}
                  >
                    <option value="CUP">Peso Cubano (CUP)</option>
                    <option value="USD">Dólar (USD)</option>
                    <option value="MLC">MLC</option>
                    <option value="EUR">Euro (EUR)</option>
                  </select>
                </div>
                <div className="bazar-field">
                  <label>Tasa referencial CUP por 1 USD (0 = ocultar equivalente)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={infoForm.usd_rate ?? 0}
                    onChange={(e) => setInfoForm((p) => ({ ...p, usd_rate: Number(e.target.value || 0) }))}
                  />
                </div>
              </div>
              <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo}>
                Guardar moneda
              </button>
            </form>
          </div>
        )}

        {tab === 'promotions' && (
          <div className="bazar-panel-section">
            <header className="bazar-panel-head">
              <div>
                <h1>Banner y avisos en tienda</h1>
                <p>Muestra un mensaje destacado arriba de tu tienda (envíos gratis, ofertas del día, horarios especiales).</p>
              </div>
            </header>
            <form onSubmit={saveBusinessInfo} className="bazar-panel-card bazar-form">
              <div className="bazar-field">
                <label>Cintillo superior de tu tienda</label>
                <input
                  type="text"
                  value={infoForm.marquee_text ?? ''}
                  onChange={(e) => setInfoForm((p) => ({ ...p, marquee_text: e.target.value }))}
                  placeholder="Ej. ¡Envío gratis en Santa Clara en compras mayores a 10.000 CUP!"
                />
              </div>
              <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo}>
                Guardar aviso
              </button>
            </form>
          </div>
        )}

        {tab === 'categories' && (
          <div className="bazar-panel-section">
            <header className="bazar-panel-head">
              <div>
                <h1>Categorías internas de tu tienda</h1>
                <p>Organiza tus productos en secciones claras para tus clientes.</p>
              </div>
            </header>

            <form onSubmit={handleSaveCategory} className="bazar-panel-card bazar-inline-form">
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Ej. Calzado deportivo, Cakes de 2 pisos, Combos..."
              />
              <button type="submit" className="btn bazar-btn-sky">
                {editingCat ? 'Actualizar categoría' : '+ Añadir categoría'}
              </button>
              {editingCat && (
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => {
                    setEditingCat(null);
                    setCatName('');
                  }}
                >
                  Cancelar
                </button>
              )}
            </form>

            <div className="bazar-panel-card">
              {categories.length === 0 ? (
                <p className="bazar-muted-note">Aún no tienes categorías. Crea la primera arriba.</p>
              ) : (
                <div className="bazar-table-list">
                  {categories.map((c) => (
                    <div key={c.id} className="bazar-table-row">
                      <strong>{c.name}</strong>
                      <div className="bazar-row-actions">
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() => {
                            setEditingCat(c);
                            setCatName(c.name);
                          }}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={async () => {
                            await deleteStoreCategory(c.id);
                            await reloadStoreData(biz.id);
                          }}
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'products' && (
          <div className="bazar-panel-section">
            <header className="bazar-panel-head">
              <div>
                <h1>Productos del catálogo</h1>
                <p>Los productos marcados como "Destacado" también se promocionan en la portada de Bazar Studio Lexair.</p>
              </div>
              <button type="button" className="btn bazar-btn-sky btn--small" onClick={openNewProduct}>
                + Nuevo producto
              </button>
            </header>

            <div className="bazar-panel-toolbar">
              <input
                type="search"
                value={prodSearch}
                onChange={(e) => setProdSearch(e.target.value)}
                placeholder="Buscar producto..."
                className="bazar-search-plain"
              />
            </div>

            {loadingStore ? (
              <p>Cargando productos...</p>
            ) : filteredProds.length === 0 ? (
              <section className="bazar-empty-state">
                <div className="bazar-empty-state__icon"><Icon name="shopbag" size={30} /></div>
                <h2>Todavía no hay datos aquí</h2>
                <p>Agrega tu primer producto con foto, precio y categoría para empezar a vender.</p>
                <button type="button" className="btn bazar-btn-sky" onClick={openNewProduct}>
                  + Agregar primer producto
                </button>
              </section>
            ) : (
              <div className="bazar-admin-prod-grid">
                {filteredProds.map((p) => (
                  <article key={p.id} className="bazar-admin-prod-card">
                    <img src={p.image_url || biz.logo_url || '/portfolio/yoleshop-desktop.webp'} alt={p.title} />
                    <div className="bazar-admin-prod-card__body">
                      <div className="bazar-admin-prod-card__tags">
                        <span className="bazar-pill-sky">{p.bazar_category}</span>
                        {p.is_featured && <span className="bazar-pill-green">En portada</span>}
                        {!p.active && <span className="bazar-pill-muted">Oculto</span>}
                      </div>
                      <strong>{p.title}</strong>
                      <p className="bazar-product-card__price">
                        {Number(p.price_cup).toLocaleString('es-ES')} {p.currency || biz.currency}
                      </p>
                      <small>Stock: {p.stock_qty === null ? 'Ilimitado' : p.stock_qty}</small>
                      <div className="bazar-row-actions">
                        <button type="button" className="btn btn--ghost btn--small" onClick={() => openEditProduct(p)}>
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={async () => {
                            await deleteBazarProduct(p.id);
                            await reloadStoreData(biz.id);
                            flash('ok', 'Producto eliminado.');
                          }}
                        >
                          Borrar
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'stock' && (
          <div className="bazar-panel-section">
            <header className="bazar-panel-head">
              <div>
                <h1>Control de inventario</h1>
                <p>Ajusta cantidades disponibles en un clic. Los pedidos del catálogo descuentan stock automáticamente.</p>
              </div>
            </header>

            <div className="bazar-panel-card">
              {products.length === 0 ? (
                <p className="bazar-muted-note">Agrega productos en "Productos" para controlar su inventario aquí.</p>
              ) : (
                <div className="bazar-table-list">
                  {products.map((p) => (
                    <div key={p.id} className="bazar-table-row">
                      <div>
                        <strong>{p.title}</strong>
                        <small>{Number(p.price_cup).toLocaleString('es-ES')} {p.currency}</small>
                      </div>
                      <div className="bazar-row-actions">
                        <span>{p.stock_qty === null ? 'Ilimitado' : `${p.stock_qty} uds`}</span>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={async () => {
                            const next = p.stock_qty === null ? 10 : Math.max(0, p.stock_qty - 1);
                            await saveBazarProduct(biz.id, { ...p, stock_qty: next });
                            await reloadStoreData(biz.id);
                          }}
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={async () => {
                            const next = p.stock_qty === null ? 1 : p.stock_qty + 1;
                            await saveBazarProduct(biz.id, { ...p, stock_qty: next });
                            await reloadStoreData(biz.id);
                          }}
                        >
                          +1
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'orders' && (
          <div className="bazar-panel-section">
            <header className="bazar-panel-head">
              <div>
                <h1>Pedidos de la tienda</h1>
                <p>Órdenes enviadas desde tu catálogo en Bazar Studio Lexair.</p>
              </div>
            </header>

            {orders.length === 0 ? (
              <section className="bazar-empty-state">
                <div className="bazar-empty-state__icon"><Icon name="basket" size={30} /></div>
                <h2>Todavía no hay datos aquí</h2>
                <p>Cuando un cliente envíe un pedido desde tu tienda, aparecerá aquí al instante junto con su WhatsApp.</p>
              </section>
            ) : (
              <div className="bazar-orders-list">
                {orders.map((o) => (
                  <article key={o.id} className="bazar-panel-card">
                    <div className="bazar-order-top">
                      <div>
                        <strong>{o.customer_name}</strong> · <span>{o.customer_phone}</span>
                        <small>
                          {new Date(o.created_at).toLocaleString('es-ES')} ·{' '}
                          {o.fulfillment === 'domicilio' ? `Domicilio: ${o.delivery_address}` : 'Recogida en tienda'}
                        </small>
                      </div>
                      <select
                        value={o.status}
                        onChange={async (e) => {
                          await updateBazarOrderStatus(o.id, e.target.value as BazarOrderStatus);
                          await reloadStoreData(biz.id);
                        }}
                      >
                        <option value="pendiente">Pendiente</option>
                        <option value="confirmado">Confirmado</option>
                        <option value="entregado">Entregado</option>
                        <option value="cancelado">Cancelado</option>
                      </select>
                    </div>
                    <ul className="bazar-order-items">
                      {o.items.map((it, idx) => (
                        <li key={idx}>
                          {it.qty}x {it.title} — {(it.qty * it.priceCup).toLocaleString('es-ES')} {biz.currency}
                        </li>
                      ))}
                    </ul>
                    <div className="bazar-order-foot">
                      <strong>Total: {Number(o.total_cup).toLocaleString('es-ES')} {biz.currency}</strong>
                      <a
                        href={`https://wa.me/${o.customer_phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hola ${o.customer_name}, sobre tu pedido en ${biz.name}...`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn--ghost btn--small"
                      >
                        <Icon name="whatsapp" size={14} /> Responder al cliente
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'billing' && (
          <div className="bazar-panel-section">
            <header className="bazar-panel-head">
              <div>
                <h1>Sistema de Créditos de Permanencia</h1>
                <p>Recarga saldo en CUP para mantener tu negocio visible. Nunca pierdes productos ni configuraciones si llega a 0.</p>
              </div>
            </header>

            <div className="bazar-kpi-grid">
              <div className="bazar-kpi-card">
                <span>Saldo actual</span>
                <strong className={`is-${perm.tone}`}>{formatMoneyCup(perm.creditsCup)}</strong>
                <small>{perm.label}</small>
              </div>
              <div className="bazar-kpi-card">
                <span>Tarifa diaria activa</span>
                <strong>{perm.dailyRateCup.toFixed(2)} CUP/día</strong>
                <small>Equivale a ~2.500 CUP/mes</small>
              </div>
              <div className="bazar-kpi-card">
                <span>Vigente hasta</span>
                <strong>{perm.activeUntilFormatted}</strong>
                <small>{perm.daysLeft} días cubiertos</small>
              </div>
            </div>

            <div className="bazar-panel-card">
              <h2>Solicitar recarga de permanencia</h2>
              <p className="bazar-muted-note">
                Elige un paquete (los ciclos de 3, 6 y 12 meses reducen tu tarifa diaria automáticamente) o escribe un monto personalizado.
              </p>

              <div className="bazar-pack-grid">
                {BAZAR_RECHARGE_PACKAGES.map((pk) => {
                  const selected = Number(rechargeAmount) === pk.amountCup && rechargeCycle === pk.cycleId;
                  return (
                    <button
                      key={pk.id}
                      type="button"
                      className={`bazar-pack-card ${selected ? 'is-active' : ''}`}
                      onClick={() => {
                        setRechargeAmount(String(pk.amountCup));
                        setRechargeCycle(pk.cycleId);
                      }}
                    >
                      <div className="bazar-pack-card__top">
                        <strong>{pk.label}</strong>
                        {pk.badge && <span className="bazar-pill-sky">{pk.badge}</span>}
                      </div>
                      <div className="bazar-pack-card__price">{pk.amountCup.toLocaleString('es-ES')} CUP</div>
                      <small>{pk.desc}</small>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleRequestRecharge} className="bazar-form" style={{ marginTop: 18 }}>
                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label>Monto a recargar (CUP)</label>
                    <input
                      type="number"
                      min="50"
                      step="1"
                      required
                      value={rechargeAmount}
                      onChange={(e) => setRechargeAmount(e.target.value)}
                    />
                  </div>
                  <div className="bazar-field">
                    <label>Referencia de transferencia / Nota</label>
                    <input
                      type="text"
                      value={rechargeNote}
                      onChange={(e) => setRechargeNote(e.target.value)}
                      placeholder="Ej. Transfermóvil, EnZona o efectivo"
                    />
                  </div>
                </div>
                <div className="bazar-form-actions">
                  <button type="submit" className="btn bazar-btn-sky" disabled={requestingRecharge}>
                    {requestingRecharge ? 'Registrando...' : 'Generar solicitud de recarga'}
                  </button>
                  <a
                    href={whatsappLink(`Hola Yolexis, solicito recarga de permanencia para "${biz.name}" (${biz.slug}) por ${rechargeAmount} CUP.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--ghost"
                  >
                    <Icon name="whatsapp" size={14} /> Enviar comprobante por WhatsApp
                  </a>
                </div>
              </form>
            </div>

            <div className="bazar-panel-card">
              <h2>Historial de créditos y recargas</h2>
              {ledger.length === 0 ? (
                <p className="bazar-muted-note">Sin movimientos registrados todavía.</p>
              ) : (
                <div className="bazar-table-list">
                  {ledger.map((l) => (
                    <div key={l.id} className="bazar-table-row">
                      <div>
                        <strong>{l.note || l.kind}</strong>
                        <small>
                          {l.reference} · {new Date(l.created_at).toLocaleDateString('es-ES')} · Estado: {l.status}
                        </small>
                      </div>
                      <div className="bazar-ledger-amt">
                        <strong className={l.amount_cup >= 0 ? 'is-ok' : 'is-paused'}>
                          {l.amount_cup >= 0 ? '+' : ''}{Number(l.amount_cup).toFixed(2)} CUP
                        </strong>
                        <small>Saldo: {Number(l.balance_after_cup).toFixed(2)} CUP</small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'account' && (
          <div className="bazar-panel-section">
            <header className="bazar-panel-head">
              <div>
                <h1>Cuenta y seguridad</h1>
                <p>Sesión iniciada con {userEmail}.</p>
              </div>
            </header>

            <div className="bazar-panel-card bazar-form">
              <div className="bazar-field">
                <label>Nueva contraseña (mínimo 8 caracteres)</label>
                <input
                  type="password"
                  minLength={8}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <div className="bazar-form-actions">
                <button
                  type="button"
                  className="btn bazar-btn-sky"
                  onClick={async () => {
                    if (newPass.length < 8) {
                      flash('err', 'La contraseña debe tener al menos 8 caracteres.');
                      return;
                    }
                    try {
                      await updateBazarPassword(newPass);
                      setNewPass('');
                      flash('ok', 'Contraseña actualizada.');
                    } catch (err) {
                      flash('err', err instanceof Error ? err.message : 'No se pudo cambiar.');
                    }
                  }}
                >
                  Cambiar contraseña
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => signOutBazarMerchant().then(() => navigate('/bazar/acceder'))}
                >
                  Cerrar sesión
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {prodModalOpen && (
        <div className="bazar-modal-backdrop" onClick={() => setProdModalOpen(false)}>
          <div className="bazar-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="bazar-modal-head">
              <h2>{prodDraft.id ? 'Editar producto' : 'Nuevo producto'}</h2>
              <button type="button" onClick={() => setProdModalOpen(false)}>×</button>
            </div>

            <form onSubmit={handleSaveProduct} className="bazar-form">
              <div className="bazar-upload-preview is-cover">
                <img src={prodDraft.image_url || biz.logo_url || '/portfolio/yoleshop-desktop.webp'} alt="Vista previa" />
                <label className="btn btn--ghost btn--small">
                  Subir foto del producto
                  <input type="file" accept="image/*" hidden onChange={(e) => void handleProductPhoto(e)} />
                </label>
              </div>

              <div className="bazar-field">
                <label>Nombre del producto *</label>
                <input
                  type="text"
                  required
                  value={prodDraft.title}
                  onChange={(e) => setProdDraft((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Ej. Tenis Nike Air Force, Cake de chocolate..."
                />
              </div>

              <div className="bazar-field-row">
                <div className="bazar-field">
                  <label>Precio ({biz.currency}) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={prodDraft.price_cup}
                    onChange={(e) => setProdDraft((p) => ({ ...p, price_cup: e.target.value }))}
                  />
                </div>
                <div className="bazar-field">
                  <label>Precio anterior (opcional)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={prodDraft.compare_price_cup}
                    onChange={(e) => setProdDraft((p) => ({ ...p, compare_price_cup: e.target.value }))}
                  />
                </div>
              </div>

              <div className="bazar-field-row">
                <div className="bazar-field">
                  <label>Categoría en tienda</label>
                  <select
                    value={prodDraft.store_category_id}
                    onChange={(e) => setProdDraft((p) => ({ ...p, store_category_id: e.target.value }))}
                  >
                    <option value="">Sin categoría</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="bazar-field">
                  <label>Categoría en el Bazar</label>
                  <select
                    value={prodDraft.bazar_category}
                    onChange={(e) => setProdDraft((p) => ({ ...p, bazar_category: e.target.value }))}
                  >
                    {REG_CATS.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="bazar-field-row">
                <div className="bazar-field">
                  <label>Stock (vacío = ilimitado)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={prodDraft.stock_qty}
                    onChange={(e) => setProdDraft((p) => ({ ...p, stock_qty: e.target.value }))}
                    placeholder="Ilimitado"
                  />
                </div>
                <div className="bazar-field">
                  <label>Variantes (separadas por coma)</label>
                  <input
                    type="text"
                    value={prodDraft.variantsText}
                    onChange={(e) => setProdDraft((p) => ({ ...p, variantsText: e.target.value }))}
                    placeholder="Ej. S, M, L o Negro, Blanco"
                  />
                </div>
              </div>

              <div className="bazar-field">
                <label>Descripción corta</label>
                <textarea
                  rows={2}
                  value={prodDraft.description}
                  onChange={(e) => setProdDraft((p) => ({ ...p, description: e.target.value }))}
                />
              </div>

              <div className="bazar-toggles-row">
                <label className="bazar-checkbox">
                  <input
                    type="checkbox"
                    checked={prodDraft.is_featured}
                    onChange={(e) => setProdDraft((p) => ({ ...p, is_featured: e.target.checked }))}
                  />
                  <span>Destacar en portada del Bazar</span>
                </label>
                <label className="bazar-checkbox">
                  <input
                    type="checkbox"
                    checked={prodDraft.active}
                    onChange={(e) => setProdDraft((p) => ({ ...p, active: e.target.checked }))}
                  />
                  <span>Visible en tienda</span>
                </label>
              </div>

              <button type="submit" className="btn bazar-btn-sky bazar-btn-block">
                Guardar producto
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
