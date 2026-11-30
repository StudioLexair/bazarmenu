import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { Link, useNavigate } from 'react-router-dom';
import logoBazarInline from '../assets/logo-bazar-square-256.webp?inline';
import { whatsappLink } from '../content';
import { formatCup } from '../data/repo';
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
  resolveBusinessCurrencies,
  saveBazarProduct,
  saveStoreCategory,
  signOutBazarMerchant,
  updateBazarBusiness,
  updateBazarOrderStatus,
  updateBazarPassword,
  type BazarBusiness,
  type BazarCreditEntry,
  type BazarCurrencyEntry,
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

const LEDGER_LABELS: Record<BazarCreditEntry['kind'], string> = {
  bono_prueba: 'Bono inicial',
  recarga: 'Recarga acreditada',
  consumo_diario: 'Consumo diario',
  ajuste_admin: 'Ajuste',
  referido: 'Referido',
  solicitud_recarga: 'Solicitud',
};

export function BazarPanelPage() {
  useBazarHead('Panel de Negocio · Bazar Studio Lexair');
  const navigate = useNavigate();

  const [authChecked, setAuthChecked] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [businesses, setBusinesses] = useState<BazarBusiness[]>([]);
  const [activeBizId, setActiveBizId] = useState<string>('');
  const [tab, setTab] = useState<PanelTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [categories, setCategories] = useState<BazarStoreCategory[]>([]);
  const [products, setProducts] = useState<BazarProduct[]>([]);
  const [orders, setOrders] = useState<BazarOrder[]>([]);
  const [ledger, setLedger] = useState<BazarCreditEntry[]>([]);
  const [loadingStore, setLoadingStore] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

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

  // Genera QR del enlace público de la tienda para compartir rápido desde Resumen
  useEffect(() => {
    if (!biz) return;
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://studiolexair.ddns.net';
    const url = biz.catalog_mode === 'external' && biz.external_url ? biz.external_url : `${origin}/bazar/tienda/${biz.slug}`;
    QRCode.toDataURL(url, { width: 160, margin: 1, color: { dark: '#0369a1', light: '#ffffff' } })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [biz]);

  // ---------- Info del negocio & Monedas ----------
  const [infoForm, setInfoForm] = useState<Partial<BazarBusiness>>({});
  const [currenciesList, setCurrenciesList] = useState<BazarCurrencyEntry[]>([]);
  const [newCurCode, setNewCurCode] = useState('');
  const [newCurSymbol, setNewCurSymbol] = useState('$');
  const [newCurName, setNewCurName] = useState('');
  const [newCurRate, setNewCurRate] = useState('');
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
    setCurrenciesList(resolveBusinessCurrencies(biz));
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
      flash('ok', 'Datos del negocio guardados.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Error al guardar.');
    } finally {
      setSavingInfo(false);
    }
  };

  const saveCurrenciesConfig = async (nextList: BazarCurrencyEntry[]) => {
    if (!biz) return;
    const def = nextList.find((c) => c.is_default) ?? nextList[0];
    const usd = nextList.find((c) => c.code === 'USD' && c.active);
    setSavingInfo(true);
    try {
      const updated = await updateBazarBusiness(biz.id, {
        currencies_json: nextList,
        currency: def?.code || 'CUP',
        usd_rate: usd ? Number(usd.rate_to_cup) : Number(infoForm.usd_rate || 0),
      });
      setBusinesses((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setCurrenciesList(resolveBusinessCurrencies(updated));
      flash('ok', 'Monedas y tasas actualizadas.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'No se pudieron guardar las monedas.');
    } finally {
      setSavingInfo(false);
    }
  };

  const handleAddCurrency = async (e: FormEvent) => {
    e.preventDefault();
    const code = newCurCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    const rate = Number(newCurRate);
    if (code.length < 2) {
      flash('err', 'Escribe un código válido de moneda (ej. EUR, MLC, ZELLE).');
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      flash('err', 'La tasa de cambio en CUP debe ser mayor que 0.');
      return;
    }
    if (currenciesList.some((c) => c.code === code)) {
      flash('err', `La moneda ${code} ya existe. Puedes editar su tasa arriba.`);
      return;
    }
    const next: BazarCurrencyEntry[] = [
      ...currenciesList,
      {
        code,
        symbol: newCurSymbol.trim() || '$',
        name: newCurName.trim() || code,
        rate_to_cup: rate,
        active: true,
        is_default: false,
      },
    ];
    setCurrenciesList(next);
    setNewCurCode('');
    setNewCurName('');
    setNewCurRate('');
    await saveCurrenciesConfig(next);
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
  const [rechargeMethod, setRechargeMethod] = useState<'Transfermóvil' | 'EnZona' | 'Efectivo'>('Transfermóvil');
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
      const note = `${rechargeMethod}${rechargeNote.trim() ? ` · ${rechargeNote.trim()}` : ''}`;
      const entry = await requestBazarRecharge(biz.id, amount, rechargeCycle, note);
      await reloadStoreData(biz.id);
      flash('ok', `Solicitud ${entry.reference} creada. Envíala por WhatsApp para acreditarla.`);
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
              <Link to="/bazar/registro" className="btn btn--ghost">Registrar negocio</Link>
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
            <p>Tu sesión ({userEmail}) está activa. Crea ahora tu primera tienda.</p>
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
  const fullStoreUrl =
    typeof window !== 'undefined'
      ? (storeHref.startsWith('http') ? storeHref : `${window.location.origin}${storeHref}`)
      : `https://studiolexair.ddns.net${storeHref}`;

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

  const activeNavLabel = navItems.flatMap((g) => g.items).find((i) => i.id === tab)?.label ?? 'Panel';
  const rechargeDaysEst = Math.max(0, Math.floor((Number(rechargeAmount) || 0) / perm.dailyRateCup));
  const coveragePct = Math.min(100, Math.max(4, Math.round((perm.daysLeft / 30) * 100)));

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      setSidebarOpen((o) => !o);
    } else {
      setSidebarCollapsed((c) => !c);
    }
  };

  return (
    <div className={`bazar-market bazar-panel-shell ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
      {sidebarOpen && <div className="bazar-panel-backdrop" onClick={() => setSidebarOpen(false)} aria-hidden="true" />}

      {/* Sidebar izquierdo desplegable / colapsable */}
      <aside className={`bazar-panel-sidebar ${sidebarOpen ? 'is-open' : ''}`}>
        <div className="bazar-panel-brand">
          <Link to="/bazar" className="bazar-brand-pill" title="Ir al directorio Bazar">
            <img src={logoBazarInline} alt="" width={34} height={34} className="bazar-brand-pill__img" />
            <div className="bazar-panel-brand__text">
              <strong>Bazar Lexair</strong>
              <small>Panel de comercio</small>
            </div>
          </Link>
          <button type="button" className="bazar-panel-close" onClick={() => setSidebarOpen(false)} aria-label="Cerrar menú">×</button>
        </div>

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
              <div className="bazar-panel-bizname__meta">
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

        <div className={`bazar-perm-card is-${perm.tone}`}>
          <div className="bazar-perm-card__top">
            <span>Saldo</span>
            <span className="bazar-perm-badge">{perm.daysLeft}d</span>
          </div>
          <div className="bazar-perm-card__amount">{formatMoneyCup(perm.creditsCup)}</div>
          <p className="bazar-perm-card__meta">Vence {perm.activeUntilFormatted}</p>
          <button
            type="button"
            className="btn bazar-btn-sky btn--small bazar-btn-block"
            onClick={() => {
              setTab('billing');
              setSidebarOpen(false);
            }}
          >
            Recargar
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
                  title={it.label}
                  className={`bazar-panel-nav__btn ${tab === it.id ? 'is-active' : ''}`}
                  onClick={() => {
                    setTab(it.id);
                    setSidebarOpen(false);
                  }}
                >
                  <Icon name={it.icon} size={17} />
                  <span>{it.label}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="bazar-panel-foot">
          <Link to="/bazar" className="bazar-panel-foot__link">← Directorio Bazar</Link>
          <button
            type="button"
            className="bazar-panel-foot__logout"
            onClick={() => signOutBazarMerchant().then(() => navigate('/bazar/acceder'))}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Zona derecha: Topbar fija con botón hamburguesa + contenido centrado */}
      <div className="bazar-panel-workspace">
        <header className="bazar-panel-topbar">
          <div className="bazar-panel-topbar__left">
            <button
              type="button"
              className="bazar-burger-btn"
              onClick={handleToggleSidebar}
              aria-label={sidebarCollapsed ? 'Expandir menú lateral' : 'Encoger o desplegar menú lateral'}
              title="Desplegar / encoger panel"
            >
              <Icon name="menu" size={20} />
            </button>
            <div className="bazar-panel-topbar__crumb">
              <strong>{activeNavLabel}</strong>
              <span>{biz.name}</span>
            </div>
          </div>

          <div className="bazar-panel-topbar__right">
            <button
              type="button"
              className={`bazar-bal-pill is-${perm.tone}`}
              onClick={() => setTab('billing')}
              title="Ver créditos de permanencia"
            >
              {formatMoneyCup(perm.creditsCup)} · {perm.daysLeft}d
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={openNewProduct}>
              + Producto
            </button>
            <a href={storeHref} target="_blank" rel="noopener noreferrer" className="btn bazar-btn-sky btn--small">
              Ver tienda <Icon name="external" size={13} />
            </a>
          </div>
        </header>

        <main className="bazar-panel-main">
          {toast && (
            <div className={`bazar-toast is-${toast.kind}`} role="status">
              {toast.text}
            </div>
          )}

          {tab === 'dashboard' && (
            <div className="bazar-panel-section">
              <div className="bazar-kpi-grid">
                <div className="bazar-kpi-card">
                  <span>Saldo de permanencia</span>
                  <strong className={`is-${perm.tone}`}>{formatMoneyCup(perm.creditsCup)}</strong>
                  <small>{perm.daysLeft} días · {perm.dailyRateCup.toFixed(2)} CUP/día</small>
                </div>
                <div className="bazar-kpi-card">
                  <span>Catálogo activo</span>
                  <strong>{products.filter((p) => p.active).length} productos</strong>
                  <small>{categories.length} categorías · {products.filter((p) => p.is_featured).length} en portada</small>
                </div>
                <div className="bazar-kpi-card">
                  <span>Pedidos</span>
                  <strong>{orders.length || biz.orders_count}</strong>
                  <small>{orders.filter((o) => o.status === 'pendiente').length} pendientes por atender</small>
                </div>
                <div className="bazar-kpi-card">
                  <span>Visitas</span>
                  <strong>{biz.views_count}</strong>
                  <small>{biz.is_listed ? 'Visible en /bazar' : 'Oculto en /bazar'}</small>
                </div>
              </div>

              <div className="bazar-dash-grid">
                {/* Tarjeta QR + Compartir */}
                <section className="bazar-panel-card bazar-share-card">
                  <h2>Tu vitrina para compartir</h2>
                  <div className="bazar-share-card__body">
                    {qrDataUrl && <img src={qrDataUrl} alt="QR de tu tienda" width={128} height={128} className="bazar-qr-img" />}
                    <div className="bazar-share-card__links">
                      <code className="bazar-share-url">{fullStoreUrl}</code>
                      <div className="bazar-row-actions">
                        <button
                          type="button"
                          className="btn bazar-btn-sky btn--small"
                          onClick={() => {
                            navigator.clipboard?.writeText(fullStoreUrl);
                            setCopiedLink(true);
                            window.setTimeout(() => setCopiedLink(false), 2000);
                          }}
                        >
                          <Icon name="copy" size={14} /> {copiedLink ? 'Enlace copiado' : 'Copiar enlace'}
                        </button>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(`Mira nuestro catálogo online de ${biz.name}: ${fullStoreUrl}`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn--ghost btn--small"
                        >
                          <Icon name="whatsapp" size={14} /> Compartir
                        </a>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Acciones rápidas */}
                <section className="bazar-panel-card">
                  <h2>Accesos rápidos</h2>
                  <div className="bazar-checklist">
                    <button type="button" onClick={openNewProduct} className={products.length > 0 ? 'is-done' : ''}>
                      <strong>Publicar nuevo producto</strong>
                      <span>{products.length} en catálogo →</span>
                    </button>
                    <button type="button" onClick={() => setTab('info')} className={biz.logo_url ? 'is-done' : ''}>
                      <strong>Logo, portada y ubicación en mapa</strong>
                      <span>{biz.logo_url ? 'Configurado' : 'Completar →'}</span>
                    </button>
                    <button type="button" onClick={() => setTab('currency')}>
                      <strong>Monedas aceptadas ({currenciesList.filter((c) => c.active).length})</strong>
                      <span>Configurar →</span>
                    </button>
                    <button type="button" onClick={() => setTab('billing')} className={!perm.isPaused ? 'is-done' : ''}>
                      <strong>Créditos de permanencia</strong>
                      <span>{perm.daysLeft} días →</span>
                    </button>
                  </div>
                </section>
              </div>
            </div>
          )}

          {tab === 'info' && (
            <div className="bazar-panel-section">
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
                    placeholder="Qué vendes, horarios de entrega o métodos de pago..."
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
                    <span>Entrega a domicilio</span>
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
                    <span>Visible en /bazar</span>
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
              <div className="bazar-panel-card">
                <h2>Monedas configuradas en tu tienda</h2>
                <p className="bazar-muted-note">Tus clientes podrán cambiar entre las monedas activas al instante.</p>

                <div className="bazar-table-list" style={{ marginTop: 12 }}>
                  {currenciesList.map((cur, idx) => (
                    <div key={cur.code} className="bazar-cur-row">
                      <div className="bazar-cur-row__id">
                        <strong>{cur.code} ({cur.symbol})</strong>
                        <small>{cur.name}</small>
                      </div>
                      <label className="bazar-cur-rate">
                        <span>1 {cur.code} =</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          disabled={cur.code === 'CUP'}
                          value={cur.rate_to_cup}
                          onChange={(e) => {
                            const val = Math.max(0.01, Number(e.target.value || 1));
                            setCurrenciesList((prev) =>
                              prev.map((c, i) => (i === idx ? { ...c, rate_to_cup: val } : c)),
                            );
                          }}
                        />
                        <span>CUP</span>
                      </label>
                      <div className="bazar-row-actions">
                        <button
                          type="button"
                          className={`btn btn--small ${cur.is_default ? 'bazar-btn-sky' : 'btn--ghost'}`}
                          onClick={() => {
                            const next = currenciesList.map((c, i) => ({
                              ...c,
                              is_default: i === idx,
                              active: i === idx ? true : c.active,
                            }));
                            setCurrenciesList(next);
                            void saveCurrenciesConfig(next);
                          }}
                        >
                          {cur.is_default ? 'Principal' : 'Hacer principal'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          disabled={cur.is_default}
                          onClick={() => {
                            const next = currenciesList.map((c, i) =>
                              i === idx ? { ...c, active: !c.active } : c,
                            );
                            setCurrenciesList(next);
                            void saveCurrenciesConfig(next);
                          }}
                        >
                          {cur.active ? 'Activa' : 'Oculta'}
                        </button>
                        {cur.code !== 'CUP' && (
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
                            onClick={() => {
                              const next = currenciesList.filter((_, i) => i !== idx);
                              setCurrenciesList(next);
                              void saveCurrenciesConfig(next);
                            }}
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="bazar-form-actions" style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn bazar-btn-sky"
                    disabled={savingInfo}
                    onClick={() => void saveCurrenciesConfig(currenciesList)}
                  >
                    Guardar tasas
                  </button>
                </div>
              </div>

              <form onSubmit={handleAddCurrency} className="bazar-panel-card bazar-form">
                <h2>+ Crear otra moneda (EUR, MLC, Zelle, etc.)</h2>
                <div className="bazar-cur-add-grid">
                  <div className="bazar-field">
                    <label>Código *</label>
                    <input
                      type="text"
                      required
                      maxLength={8}
                      value={newCurCode}
                      onChange={(e) => setNewCurCode(e.target.value.toUpperCase())}
                      placeholder="Ej. MLC"
                    />
                  </div>
                  <div className="bazar-field">
                    <label>Símbolo *</label>
                    <input
                      type="text"
                      required
                      maxLength={4}
                      value={newCurSymbol}
                      onChange={(e) => setNewCurSymbol(e.target.value)}
                      placeholder="$"
                    />
                  </div>
                  <div className="bazar-field">
                    <label>Nombre *</label>
                    <input
                      type="text"
                      required
                      value={newCurName}
                      onChange={(e) => setNewCurName(e.target.value)}
                      placeholder="Ej. Moneda Libremente Convertible"
                    />
                  </div>
                  <div className="bazar-field">
                    <label>Equivalencia en CUP *</label>
                    <input
                      type="number"
                      required
                      min="0.01"
                      step="0.01"
                      value={newCurRate}
                      onChange={(e) => setNewCurRate(e.target.value)}
                      placeholder="Ej. 320"
                    />
                  </div>
                </div>
                <div className="bazar-form-actions">
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo}>
                    + Añadir moneda a mi tienda
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === 'promotions' && (
            <div className="bazar-panel-section">
              <form onSubmit={saveBusinessInfo} className="bazar-panel-card bazar-form">
                <h2>Banner y avisos en tienda</h2>
                <div className="bazar-field">
                  <label>Cintillo superior de tu tienda</label>
                  <input
                    type="text"
                    value={infoForm.marquee_text ?? ''}
                    onChange={(e) => setInfoForm((p) => ({ ...p, marquee_text: e.target.value }))}
                    placeholder="Ej. ¡Envío gratis en Santa Clara en compras mayores a 10.000 CUP!"
                  />
                </div>
                <div className="bazar-form-actions">
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo}>
                    Guardar aviso
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === 'categories' && (
            <div className="bazar-panel-section">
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
              <div className="bazar-panel-toolbar bazar-panel-toolbar--row">
                <input
                  type="search"
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder="Buscar producto..."
                  className="bazar-search-plain"
                />
                <button type="button" className="btn bazar-btn-sky btn--small" onClick={openNewProduct}>
                  + Nuevo producto
                </button>
              </div>

              {loadingStore ? (
                <p>Cargando productos...</p>
              ) : filteredProds.length === 0 ? (
                <section className="bazar-empty-state">
                  <div className="bazar-empty-state__icon"><Icon name="shopbag" size={30} /></div>
                  <h2>Todavía no hay datos aquí</h2>
                  <p>Agrega tu primer producto con foto, precio y categoría.</p>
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
                          {p.is_featured && <span className="bazar-pill-green">Portada</span>}
                          {!p.active && <span className="bazar-pill-muted">Oculto</span>}
                        </div>
                        <strong>{p.title}</strong>
                        <p className="bazar-product-card__price">
                          {formatCup(Number(p.price_cup))}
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
              <div className="bazar-panel-card">
                {products.length === 0 ? (
                  <p className="bazar-muted-note">Agrega productos para controlar su inventario aquí.</p>
                ) : (
                  <div className="bazar-table-list">
                    {products.map((p) => (
                      <div key={p.id} className="bazar-table-row">
                        <div>
                          <strong>{p.title}</strong>
                          <small>{formatCup(Number(p.price_cup))}</small>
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
              {orders.length === 0 ? (
                <section className="bazar-empty-state">
                  <div className="bazar-empty-state__icon"><Icon name="basket" size={30} /></div>
                  <h2>Todavía no hay datos aquí</h2>
                  <p>Cuando recibas un pedido desde tu tienda, aparecerá aquí automáticamente.</p>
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
                            {it.qty}x {it.title} — {formatCup(it.qty * it.priceCup)}
                          </li>
                        ))}
                      </ul>
                      <div className="bazar-order-foot">
                        <strong>Total: {formatCup(Number(o.total_cup))}</strong>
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
              <div className="bazar-kpi-grid">
                <div className="bazar-kpi-card">
                  <span>Saldo disponible</span>
                  <strong className={`is-${perm.tone}`}>{formatMoneyCup(perm.creditsCup)}</strong>
                  <small>{perm.daysLeft} días de cobertura</small>
                </div>
                <div className="bazar-kpi-card">
                  <span>Consumo diario</span>
                  <strong>{perm.dailyRateCup.toFixed(2)} CUP/día</strong>
                  <small>Equivale a {formatCup(Math.round(perm.dailyRateCup * 30))}/mes</small>
                </div>
                <div className="bazar-kpi-card">
                  <span>Activo hasta</span>
                  <strong>{perm.activeUntilFormatted}</strong>
                  <div className="bazar-perm-progress">
                    <span style={{ width: `${coveragePct}%` }} />
                  </div>
                </div>
              </div>

              <div className="bazar-panel-card">
                <div className="bazar-panel-subhead">
                  <h2>Recargar créditos de permanencia</h2>
                  <span className="bazar-pill-sky">+{rechargeDaysEst} días estimados</span>
                </div>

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
                        <div className="bazar-pack-card__price">{formatCup(pk.amountCup)}</div>
                        <small>+{pk.daysAdded} días de visibilidad</small>
                      </button>
                    );
                  })}
                </div>

                <form onSubmit={handleRequestRecharge} className="bazar-form" style={{ marginTop: 18 }}>
                  <div className="bazar-field">
                    <label>Vía de pago</label>
                    <div className="bazar-store-cats">
                      {(['Transfermóvil', 'EnZona', 'Efectivo'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={rechargeMethod === m ? 'is-active' : ''}
                          onClick={() => setRechargeMethod(m)}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bazar-field-row">
                    <div className="bazar-field">
                      <label>Monto en CUP (recibes +{rechargeDaysEst} días)</label>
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
                      <label>No. de operación / Nota (opcional)</label>
                      <input
                        type="text"
                        value={rechargeNote}
                        onChange={(e) => setRechargeNote(e.target.value)}
                        placeholder="Últimos dígitos o detalle"
                      />
                    </div>
                  </div>

                  <div className="bazar-form-actions">
                    <button type="submit" className="btn bazar-btn-sky" disabled={requestingRecharge}>
                      {requestingRecharge ? 'Generando...' : 'Generar solicitud'}
                    </button>
                    <a
                      href={whatsappLink(`Hola Studio Lexair, quiero recargar ${rechargeAmount} CUP (${rechargeMethod}) para "${biz.name}" (/bazar/tienda/${biz.slug}).`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn--ghost"
                    >
                      <Icon name="whatsapp" size={14} /> Enviar comprobante
                    </a>
                  </div>
                </form>
              </div>

              <div className="bazar-panel-card">
                <h2>Movimientos</h2>
                {ledger.length === 0 ? (
                  <p className="bazar-muted-note">Sin movimientos todavía.</p>
                ) : (
                  <div className="bazar-table-list">
                    {ledger.map((l) => (
                      <div key={l.id} className="bazar-table-row">
                        <div>
                          <strong>{LEDGER_LABELS[l.kind] || l.kind} · {l.reference}</strong>
                          <small>{new Date(l.created_at).toLocaleDateString('es-ES')} · {l.status} {l.note ? `· ${l.note}` : ''}</small>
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
              <div className="bazar-panel-card bazar-form">
                <div>
                  <h2>Cuenta y seguridad</h2>
                  <p className="bazar-muted-note">Sesión: <strong>{userEmail}</strong></p>
                </div>
                <div className="bazar-field">
                  <label htmlFor="bz-new-pass">Nueva contraseña (mínimo 8 caracteres)</label>
                  <input
                    id="bz-new-pass"
                    type="password"
                    minLength={8}
                    autoComplete="new-password"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder="Escribe una contraseña nueva..."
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
      </div>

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
                  <label>Precio en CUP *</label>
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
