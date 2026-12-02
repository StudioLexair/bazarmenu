import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { backfillThumbnails } from '../lib/bazarThumbBackfill';
import QRCode from 'qrcode';
import { Link, useNavigate } from 'react-router-dom';
import logoBazarInline from '../assets/logo-bazar-square-256.webp?inline';
import { formatCup } from '../lib/formatCup';
import { useBazarOperation } from '../lib/useBazarOperation';
import { BAZAR_CATEGORIES, type BazarCategory } from '../data/bazarCategories';
import {
  BAZ_ACTION_COSTS,
  BAZAR_COUNTRIES,
  BAZAR_CURRENCY_PRESETS,
  BAZAR_STORE_STYLES,
  CUBA_PROVINCES,
  applyBazarPaidChanges,
  deleteBazarProduct,
  deleteStoreCategory,
  fetchMerchantBusinesses,
  fetchMerchantStoreData,
  saveBazarProductThumbs,
  formatBaz,
  formatBazr,
  permanenceSummary,
  productChangeSet,
  publicStoreUrl,
  resolveBusinessCurrencies,
  adjustBazarStock,
  signOutBazarMerchant,
  updateBazarOrderStatus,
  updateBazarPassword,
  type BazarBillingInfo,
  type BazarBusiness,
  type BazarCreditEntry,
  type BazarCurrencyEntry,
  type BazarNotificationPrefs,
  type BazarOrder,
  type BazarOrderStatus,
  type BazarPaidAction,
  type BazarPaidChanges,
  type BazarPaidResult,
  type BazarProduct,
  type BazarSocials,
  type BazarStoreCategory,
  type BazarStoreStyle,
} from '../lib/bazar';
import { getSupabase } from '../lib/supabase';
import { bazarPath } from '../lib/bazarHost';
import { useBazarProductDraft, type BazarProductDraft } from '../lib/useBazarProductDraft';
import { BazarPhotoUpload } from './BazarPhotoUpload';
import { makeBazarThumbnail } from '../lib/bazarImages';
import { BazarDialog } from './BazarDialog';
import { BazarProducts } from './BazarProducts';
import { BazarTokenLabel } from './BazarTokenLabel';
import { useBazarFocusScope } from '../lib/useBazarFocusScope';
import { BazarWallet } from './BazarWallet';
import { BazarAgentPanel } from './BazarAgentPanel';
import { useBazarHead } from './BazarChrome';
import { BazarMapPicker } from './BazarMapPicker';
import {
  BazTokenIcon,
  BazrTokenIcon,
  CountryFlagIcon,
  CountryFlagSelect,
  CurrencyBadgeIcon,
} from './BazarVisualControls';
import { BazarIcon as Icon } from './BazarIcon';

type PanelTab =
  | 'dashboard'
  | 'info'
  | 'schedule'
  | 'currency'
  | 'promotions'
  | 'agent'
  | 'categories'
  | 'products'
  | 'stock'
  | 'orders'
  | 'billing'
  | 'account-billing'
  | 'account-notifications'
  | 'account-security';

type NavGroupId = 'settings' | 'catalog' | 'sales' | 'account';

const REG_CATS = BAZAR_CATEGORIES.filter((c) => c.id !== 'Todos') as readonly {
  id: Exclude<BazarCategory, 'Todos'>;
  label: string;
  icon: string;
}[];

const ACCENT_PRESETS = ['#0ea5e9', '#0284c7', '#16a34a', '#7c3aed', '#e11d48', '#0f172a'] as const;

export function BazarPanelPage() {
  useBazarHead('Panel de Negocio · Bazar');
  const navigate = useNavigate();

  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState('');
  const [userId, setUserId] = useState('');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [businesses, setBusinesses] = useState<BazarBusiness[]>([]);
  const [activeBizId, setActiveBizId] = useState<string>('');
  const [tab, setTab] = useState<PanelTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const [isNarrowPanel, setIsNarrowPanel] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 900);
  useBazarFocusScope(sidebarOpen, sidebarRef, () => setSidebarOpen(false), '.bazar-panel-close');
  useEffect(() => {
    const resize = () => { const narrow = window.innerWidth <= 900; setIsNarrowPanel(narrow); if (!narrow) setSidebarOpen(false); };
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<NavGroupId, boolean>>({
    settings: true,
    catalog: true,
    sales: false,
    account: true,
  });

  const [categories, setCategories] = useState<BazarStoreCategory[]>([]);
  const [products, setProducts] = useState<BazarProduct[]>([]);
  const [orders, setOrders] = useState<BazarOrder[]>([]);
  const [ledger, setLedger] = useState<BazarCreditEntry[]>([]);
  const [loadingStore, setLoadingStore] = useState(false);
  const [refreshingStore, setRefreshingStore] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const flash = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const loadBusinesses = useCallback(async () => {
    setAuthError('');
    setAuthChecked(false);
    try {
      const sb = getSupabase();
      if (!sb) { setUserEmail(null); return; }
      const { data, error } = await sb.auth.getUser();
      if (!data.user) {
        if (error && error.name !== 'AuthSessionMissingError') throw error;
        setUserEmail(null);
        return;
      }
      setUserId(data.user.id);
      setUserEmail(data.user.email ?? '');
      const list = await fetchMerchantBusinesses();
      setBusinesses(list);
      if (list.length > 0) {
        setActiveBizId((prev) => (prev && list.some((b) => b.id === prev) ? prev : list[0].id));
      }
    } catch {
      setAuthError('No pudimos validar tu sesión o cargar tu negocio. Comprueba tu conexión y vuelve a intentarlo.');
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    void loadBusinesses();
  }, [loadBusinesses]);

  const biz = useMemo(
    () => businesses.find((b) => b.id === activeBizId) ?? businesses[0] ?? null,
    [businesses, activeBizId],
  );

  const deletingLock = useRef(new Set<string>());
  const [deletingProducts, setDeletingProducts] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<{ product: BazarProduct; businessId: string } | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const loadedBusiness = useRef<string | null>(null);
  const activeBusinessRef = useRef(biz?.id);
  activeBusinessRef.current = biz?.id;
  const storeRefreshVersion = useRef(0);
  const reloadStoreData = useCallback(async (businessId: string) => {
    const version = ++storeRefreshVersion.current;
    const initial = loadedBusiness.current !== businessId;
    if (initial) setLoadingStore(true);
    else setRefreshingStore(true);
    try {
      const data = await fetchMerchantStoreData(businessId);
      if (activeBusinessRef.current !== businessId || version !== storeRefreshVersion.current) return;
      loadedBusiness.current = businessId;
      setCategories(data.categories);
      setProducts(data.products);
      setOrders(data.orders);
      setLedger(data.ledger);
    } finally {
      if (activeBusinessRef.current === businessId && version === storeRefreshVersion.current) { setLoadingStore(false); setRefreshingStore(false); }
    }
  }, []);

  useEffect(() => {
    if (biz?.id) void reloadStoreData(biz.id).catch(() => flash('err', 'No pudimos actualizar los datos. Inténtalo de nuevo.'));
  }, [biz?.id, reloadStoreData, flash]);

  // P4: lists show ≤ 20 KB thumbnails. The owner's browser derives missing ones from existing photos (free, no BAZ);
  // original images are never modified. L-05: every pending product is processed, failed saves are retried and,
  // if they still fail, released so the next data reload retries them; undecodable photos are not retried.
  const thumbAttempted = useRef(new Set<string>());
  const thumbRunning = useRef(false);
  useEffect(() => {
    const businessId = biz?.id;
    if (!businessId || thumbRunning.current) return;
    if (!products.some(p => p.image_url && !p.thumb_url && !thumbAttempted.current.has(p.id))) return;
    thumbRunning.current = true;
    void backfillThumbnails(products, thumbAttempted.current, {
      make: makeBazarThumbnail,
      save: (items) => saveBazarProductThumbs(businessId, items),
    }).then((byId) => {
      if (byId.size && activeBusinessRef.current === businessId) setProducts(prev => prev.map(p => byId.has(p.id) ? { ...p, thumb_url: byId.get(p.id) } : p));
    }).catch((error: unknown) => {
      // Non-blocking: the storefront keeps showing the full photo until a thumbnail exists.
      console.warn('Bazar: miniaturas pendientes', error instanceof Error ? error.message : error);
    }).finally(() => { thumbRunning.current = false; });
  }, [biz?.id, products]);

  useEffect(() => {
    if (!biz) return;
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://bazarmenu.pages.dev';
    const url = biz.catalog_mode === 'external' && biz.external_url ? biz.external_url : `${origin}/${biz.slug}`;
    QRCode.toDataURL(url, { width: 168, margin: 1, color: { dark: '#0369a1', light: '#ffffff' } })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [biz]);

  // ---------- Info del negocio, Redes, Facturación, Notificaciones & Monedas ----------
  const [infoForm, setInfoForm] = useState<Partial<BazarBusiness>>({});
  const [catQuery, setCatQuery] = useState('');
  const [showAllCats, setShowAllCats] = useState(false);

  const [currenciesList, setCurrenciesList] = useState<BazarCurrencyEntry[]>([]);
  const [newCurCode, setNewCurCode] = useState('');
  const [newCurSymbol, setNewCurSymbol] = useState('$');
  const [newCurName, setNewCurName] = useState('');
  const [newCurRate, setNewCurRate] = useState('');

  const [socials, setSocials] = useState<BazarSocials>({});
  const [billingInfo, setBillingInfo] = useState<BazarBillingInfo>({});
  const [notifPrefs, setNotifPrefs] = useState<BazarNotificationPrefs>({
    new_order: true,
    low_credit: true,
    weekly_summary: false,
  });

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
      calls_phone: biz.calls_phone || biz.orders_phone,
      phone_country: biz.phone_country || '+53',
      contact_email: biz.contact_email,
      delivery_enabled: biz.delivery_enabled,
      pickup_enabled: biz.pickup_enabled,
      schedule_text: biz.schedule_text,
      currency: biz.currency,
      usd_rate: Number(biz.usd_rate) || 0,
      marquee_text: biz.marquee_text,
      accent_color: biz.accent_color || '#0ea5e9',
      specialty_badge: biz.specialty_badge || '',
      store_style: biz.store_style || 'clasico',
      is_listed: biz.is_listed,
    });
    setCurrenciesList(resolveBusinessCurrencies(biz));
    setSocials(biz.socials_json ?? {});
    setBillingInfo(biz.billing_json ?? {});
    setNotifPrefs({
      new_order: biz.notifications_json?.new_order !== false,
      low_credit: biz.notifications_json?.low_credit !== false,
      weekly_summary: Boolean(biz.notifications_json?.weekly_summary),
    });
  }, [biz]);

  // Paid change + BAZ debit run in one server transaction: a failed change is never charged,
  // and a retry of the same intent reuses its operation id (no double debit).
  const paidOperation = useBazarOperation();
  const runPaid = async (action: BazarPaidAction, changes: BazarPaidChanges, note: string): Promise<BazarPaidResult> => {
    if (!biz) throw new Error('Selecciona un negocio.');
    const cost = BAZ_ACTION_COSTS[action];
    const currentBaz = Number(biz.baz_credits ?? 0);
    if (currentBaz < cost) {
      throw new Error(`Saldo BAZ insuficiente (tienes ${formatBaz(currentBaz)}, requiere ${cost} BAZ). Recarga en Créditos.`);
    }
    const result = await applyBazarPaidChanges(biz.id, action, paidOperation.idFor({ business: biz.id, action, changes }), changes, note);
    paidOperation.settle();
    const updated = result.business;
    if (updated) setBusinesses((prev) => prev.map((b) => (b.id === updated.id ? { ...b, ...updated } : b)));
    return result;
  };
  const chargedLabel = (result: BazarPaidResult) => (result.replayed ? 'ya estaba aplicado, sin nuevo cobro' : `-${result.costBaz} BAZ`);

  const [logoBusy, setLogoBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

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
    if (!biz || logoBusy || coverBusy || savingInfo) return;
    setSavingInfo(true);
    try {
      const result = await runPaid('save_info', {
        business: { ...infoForm, socials_json: socials, billing_json: billingInfo, notifications_json: notifPrefs },
      }, 'Actualización de ficha / ajustes del negocio');
      await reloadStoreData(biz.id);
      flash('ok', `Cambios guardados (${chargedLabel(result)}).`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Error al guardar.');
    } finally {
      setSavingInfo(false);
    }
  };

  const saveCurrenciesConfig = async (nextList: BazarCurrencyEntry[]) => {
    if (!biz) return;
    const active = nextList.filter((c) => c.active);
    const def = active.find((c) => c.is_default) ?? active[0] ?? nextList[0];
    const normalized = nextList.map((c) => ({ ...c, is_default: c.code === def?.code }));
    const usd = normalized.find((c) => c.code === 'USD' && c.active);
    setSavingInfo(true);
    try {
      const result = await runPaid('save_currency', {
        business: {
          currencies_json: normalized,
          currency: def?.code || 'CUP',
          usd_rate: usd ? Number(usd.rate_to_cup) : Number(infoForm.usd_rate || 0),
        },
      }, 'Actualización de monedas y tasas');
      if (result.business) setCurrenciesList(resolveBusinessCurrencies(result.business));
      await reloadStoreData(biz.id);
      flash('ok', `Monedas y tasas guardadas (${chargedLabel(result)}).`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'No se pudieron guardar las monedas.');
    } finally {
      setSavingInfo(false);
    }
  };

  const togglePresetCurrency = (preset: (typeof BAZAR_CURRENCY_PRESETS)[number]) => {
    const exists = currenciesList.find((c) => c.code === preset.code);
    let next: BazarCurrencyEntry[];
    if (exists) {
      if (exists.is_default) {
        flash('err', 'No puedes desactivar la moneda predeterminada.');
        return;
      }
      next = currenciesList.map((c) => (c.code === preset.code ? { ...c, active: !c.active } : c));
    } else {
      next = [...currenciesList, { ...preset, active: true, is_default: false }];
    }
    setCurrenciesList(next);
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
      flash('err', 'La tasa en CUP debe ser mayor que 0.');
      return;
    }
    if (currenciesList.some((c) => c.code === code)) {
      flash('err', `La moneda ${code} ya está en tu lista.`);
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
      const set = { name: catName.trim(), active: true, sort_order: editingCat ? editingCat.sort_order : categories.length };
      const result = await runPaid('save_category', { categories: [editingCat ? { id: editingCat.id, set } : { set }] }, `Categoría: ${catName.trim()}`);
      setCatName('');
      setEditingCat(null);
      await reloadStoreData(biz.id);
      flash('ok', `Categoría guardada (${chargedLabel(result)}).`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'No se pudo guardar.');
    }
  };

  // ---------- Productos ----------
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [stockSearch, setStockSearch] = useState('');
  const [prodDraft, setProdDraft] = useState<BazarProductDraft>({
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

  const draftScope = `${userId}:${biz?.id ?? ''}`;
  const productDraft = useBazarProductDraft(prodDraft, setProdDraft, prodModalOpen, draftScope);
  useEffect(() => { setProdModalOpen(false); }, [draftScope]);

  const openNewProduct = () => {
    if (!biz || !userId) return;
    productDraft.begin({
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
    }, userId, biz.id);
    setProdModalOpen(true);
  };

  const openEditProduct = (p: BazarProduct) => {
    if (!biz || !userId) return;
    productDraft.begin({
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
    }, userId, biz.id);
    setProdModalOpen(true);
  };

  const productSaveLock = useRef(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!biz || photoBusy || productDraft.pending || !prodDraft.title.trim() || productSaveLock.current) return;
    productSaveLock.current = true; setSavingProduct(true);
    try {
      // price_cup is always stored in CUP; storefront converts it with the store's rates.
      const set = productChangeSet({
        title: prodDraft.title,
        description: prodDraft.description,
        store_category_id: prodDraft.store_category_id || null,
        bazar_category: prodDraft.bazar_category,
        price_cup: Number(prodDraft.price_cup || 0),
        compare_price_cup: prodDraft.compare_price_cup ? Number(prodDraft.compare_price_cup) : null,
        stock_qty: prodDraft.stock_qty === '' ? null : Number(prodDraft.stock_qty),
        variants: prodDraft.variantsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        image_url: prodDraft.image_url,
        is_featured: prodDraft.is_featured,
        active: prodDraft.active,
      });
      const result = await runPaid('save_product', { products: [prodDraft.id ? { id: prodDraft.id, set } : { set }] }, `Producto: ${prodDraft.title.trim()}`);
      productDraft.clear();
      setProdModalOpen(false);
      await reloadStoreData(biz.id);
      flash('ok', `Producto publicado (${chargedLabel(result)}).`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Error guardando producto.');
    } finally { productSaveLock.current = false; setSavingProduct(false); }
  };

  // ---------- Cambio de contraseña ----------
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');

  if (!authChecked) {
    return (
      <div className="bazar-market bazar-panel-shell">
        <aside className="bazar-panel-sidebar bazar-skel-sidebar" aria-hidden="true">
          <div className="bazar-panel-brand">
            <div className="bazar-brand-pill">
              <img src={logoBazarInline} alt="" width={34} height={34} className="bazar-brand-pill__img" />
              <div className="bazar-panel-brand__text">
                <strong>Bazar</strong>
                <small>Panel de comercio</small>
              </div>
            </div>
          </div>
          <div className="bazar-skel-block is-tall" />
          <div className="bazar-skel-block" />
          <div className="bazar-skel-block" />
          <div className="bazar-skel-block" />
          <div className="bazar-skel-block" />
        </aside>
        <div className="bazar-panel-workspace">
          <header className="bazar-panel-topbar">
            <div className="bazar-panel-topbar__left">
              <span className="bazar-loader-ring" aria-hidden="true" />
              <div className="bazar-panel-topbar__crumb">
                <strong>Cargando tu panel de comercio...</strong>
                <span>Sincronizando catálogo y billeteras BAZR / BAZ</span>
              </div>
            </div>
            <div className="bazar-panel-topbar__right">
              <span className="bazar-skel-pill" />
              <span className="bazar-skel-pill" />
            </div>
          </header>
          <main className="bazar-panel-main">
            <div className="bazar-kpi-grid" aria-hidden="true">
              <div className="bazar-panel-card bazar-skel-kpi" />
              <div className="bazar-panel-card bazar-skel-kpi" />
              <div className="bazar-panel-card bazar-skel-kpi" />
              <div className="bazar-panel-card bazar-skel-kpi" />
            </div>
            <div className="bazar-dash-grid" aria-hidden="true">
              <div className="bazar-panel-card bazar-skel-chart" />
              <div className="bazar-panel-card bazar-skel-chart" />
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (authError) {
    return <div className="bazar-market"><main className="container" style={{ padding: 48 }}>
      <section className="bazar-empty-state" role="alert"><h2>No se pudo cargar el panel</h2>
        <p>{authError}</p><button type="button" className="btn bazar-btn-sky" onClick={() => void loadBusinesses()}>Reintentar</button>
      </section></main></div>;
  }

  if (!userEmail) {
    return (
      <div className="bazar-market">
        <div className="container" style={{ padding: '48px 0' }}>
          <section className="bazar-empty-state">
            <div className="bazar-empty-state__icon"><Icon name="lock" size={34} /></div>
            <h2>Inicia sesión para entrar a tu panel</h2>
            <p>Accede con el correo y contraseña con los que registraste tu negocio en Bazar.</p>
            <div className="bazar-empty-state__actions">
              <Link to={bazarPath('/acceder')} className="btn bazar-btn-sky">Acceder a mi cuenta</Link>
              <Link to={bazarPath('/registro')} className="btn btn--ghost">Registrar negocio</Link>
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
              <Link to={bazarPath('/registro')} className="btn bazar-btn-sky">+ Crear mi primer negocio</Link>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => signOutBazarMerchant().then(() => navigate(bazarPath('/acceder')))}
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
      : `https://bazarmenu.pages.dev${storeHref}`;

  const filteredStockProds = products.filter((p) => {
    const t = stockSearch.trim().toLowerCase();
    return !t || `${p.title} ${p.bazar_category}`.toLowerCase().includes(t);
  });

  const downloadStockCsv = async () => {
    try {
      const rows = [
        ['Producto', 'Categoria', 'Precio CUP', 'Stock', 'Estado'],
        ...filteredStockProds.map((p) => [
          `"${p.title.replace(/"/g, '""')}"`,
          `"${(p.bazar_category || '').replace(/"/g, '""')}"`,
          String(Number(p.price_cup || 0)),
          p.stock_qty === null ? 'Ilimitado' : String(p.stock_qty),
          p.active ? 'Visible' : 'Oculto',
        ]),
      ];
      const csv = rows.map((r) => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      // The file is ready before charging; it is only delivered after the debit succeeds.
      const result = await runPaid('export_csv', {}, `Exportación CSV (${filteredStockProds.length} productos · ${csv.length} bytes)`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `inventario-${biz.slug}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      await reloadStoreData(biz.id);
      flash('ok', `CSV descargado (${chargedLabel(result)}).`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'No pudimos descargar el CSV.');
    }
  };

  const activeCategoryChoices = infoForm.categories ?? [];
  const filteredBazarCategories = REG_CATS.filter((c) => {
    const q = catQuery.trim().toLowerCase();
    return !q || c.label.toLowerCase().includes(q);
  });
  const visibleBazarCategories = catQuery.trim() || showAllCats
    ? filteredBazarCategories
    : filteredBazarCategories.slice(0, 14);

  const selectedDialCountry = BAZAR_COUNTRIES.find((c) => c.name === (infoForm.country ?? 'Cuba')) ?? BAZAR_COUNTRIES[0];
  const activeCurrencies = currenciesList.filter((c) => c.active);
  const baseCurrencyCode = currenciesList.find((c) => c.is_default)?.code || 'CUP';

  const navGroups: {
    id: NavGroupId;
    label: string;
    icon: string;
    items: { id: PanelTab; label: string; icon: string; pro?: boolean }[];
  }[] = [
    {
      id: 'settings',
      label: 'Ajustes del negocio',
      icon: 'settings',
      items: [
        { id: 'info', label: 'Info del negocio', icon: 'store' },
        { id: 'schedule', label: 'Horarios', icon: 'clock' },
        { id: 'currency', label: 'Moneda y tasas', icon: 'wallet' },
        { id: 'promotions', label: 'Banner y avisos', icon: 'megaphone' },
        { id: 'agent', label: 'Modo Agente', icon: 'sparkle', pro: true },
      ],
    },
    {
      id: 'catalog',
      label: 'Gestión del catálogo',
      icon: 'grid',
      items: [
        { id: 'categories', label: 'Categorías', icon: 'grid' },
        { id: 'products', label: 'Productos', icon: 'shopbag' },
        { id: 'stock', label: 'Inventario / Stock', icon: 'database' },
      ],
    },
    {
      id: 'sales',
      label: 'Ventas',
      icon: 'basket',
      items: [
        { id: 'orders', label: `Pedidos (${orders.filter((o) => o.status === 'pendiente').length})`, icon: 'basket' },
      ],
    },
    {
      id: 'account',
      label: 'Cuenta y seguridad',
      icon: 'shield',
      items: [
        { id: 'account-billing', label: 'Datos de facturación', icon: 'file' },
        { id: 'billing', label: 'Billetera', icon: 'creditCard' },
        { id: 'account-notifications', label: 'Notificaciones', icon: 'bell' },
        { id: 'account-security', label: 'Cambiar contraseña', icon: 'lock' },
      ],
    },
  ];

  const activeNavLabel =
    tab === 'dashboard'
      ? 'Panel general'
      : navGroups.flatMap((g) => g.items).find((i) => i.id === tab)?.label ?? 'Panel';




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

      {/* Sidebar izquierdo desplegable tipo acordeón */}
      <aside ref={sidebarRef} id="bazar-merchant-sidebar" className={`bazar-panel-sidebar ${sidebarOpen ? 'is-open' : ''}`} role={sidebarOpen ? 'dialog' : undefined} aria-modal={sidebarOpen ? true : undefined} aria-label={sidebarOpen ? 'Menú del negocio' : undefined}>
        <div className="bazar-panel-brand">
          <Link to={bazarPath('/')} className="bazar-brand-pill" title="Ir al directorio Bazar">
            <img src={logoBazarInline} alt="" width={34} height={34} className="bazar-brand-pill__img" />
            <div className="bazar-panel-brand__text">
              <strong>Bazar</strong>
              <small>Panel de comercio</small>
            </div>
          </Link>
          <button type="button" className="bazar-panel-close" onClick={() => setSidebarOpen(false)} aria-label="Cerrar menú"><Icon name="close" size={20}/></button>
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
              {biz.logo_url !== 'none' ? (
                <img src={biz.logo_url || '/brand/logo-bazar-192.png'} alt="" width={32} height={32} />
              ) : (
                <span className="bazar-biz-initial">{biz.name.slice(0, 2).toUpperCase()}</span>
              )}
              <div className="bazar-panel-bizname__meta">
                <strong>{biz.name}</strong>
                <span>/{biz.slug}</span>
              </div>
            </div>
          )}

          <div className="bazar-panel-bizlinks">
            <a href={storeHref} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--small">
              Ver tienda <Icon name="external" size={12} />
            </a>
            <Link to={bazarPath('/registro')} className="btn btn--ghost btn--small">+ Otro</Link>
          </div>
        </div>

        <button type="button" className={`bazar-wallet-shortcut ${tab === 'billing' ? 'is-active' : ''}`} onClick={() => { setTab('billing'); setSidebarOpen(false); }}>
          <span className="bazar-wallet-shortcut__coins"><BazrTokenIcon size={28}/><BazTokenIcon size={28}/></span>
          <span>Mi billetera</span><Icon name="arrow" size={18}/>
        </button>

        <nav className="bazar-panel-nav" aria-label="Menú del panel">
          <button
            type="button"
            title="Panel general"
            className={`bazar-panel-nav__btn bazar-panel-nav__btn--top ${tab === 'dashboard' ? 'is-active' : ''}`}
            onClick={() => {
              setTab('dashboard');
              setSidebarOpen(false);
            }}
          >
            <Icon name="home" size={17} />
            <span>Panel general</span>
          </button>

          {navGroups.map((grp) => {
            const isExpanded = openGroups[grp.id];
            const hasActiveChild = grp.items.some((i) => i.id === tab);
            return (
              <div key={grp.id} className="bazar-panel-accordion">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  className={`bazar-panel-accordion__trigger ${hasActiveChild ? 'has-active' : ''}`}
                  onClick={() => {
                    if (sidebarCollapsed) {
                      setSidebarCollapsed(false);
                      setOpenGroups((prev) => ({ ...prev, [grp.id]: true }));
                    } else {
                      setOpenGroups((prev) => ({ ...prev, [grp.id]: !prev[grp.id] }));
                    }
                  }}
                >
                  <span className="bazar-panel-accordion__lbl">
                    <Icon name={grp.icon} size={17} />
                    <span>{grp.label}</span>
                  </span>
                  <span className={`bazar-panel-accordion__chev ${isExpanded ? 'is-open' : ''}`}>
                    <Icon name="chevronDown" size={15} />
                  </span>
                </button>

                {isExpanded && !sidebarCollapsed && (
                  <div className="bazar-panel-accordion__body">
                    {grp.items.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        className={`bazar-panel-nav__btn is-sub ${tab === it.id ? 'is-active' : ''}`}
                        onClick={() => {
                          setTab(it.id);
                          setSidebarOpen(false);
                        }}
                      >
                        <Icon name={it.icon} size={15} />
                        <span>{it.label}</span>
                        {it.pro && <span className="bazar-pro-tag">PRO</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="bazar-panel-foot">
          <Link to={bazarPath('/')} className="bazar-panel-foot__link">← Directorio Bazar</Link>
          <button
            type="button"
            className="bazar-panel-foot__logout"
            onClick={() => signOutBazarMerchant().then(() => navigate(bazarPath('/acceder')))}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Área derecha */}
      <div className="bazar-panel-workspace">
        <header className="bazar-panel-topbar">
          <div className="bazar-panel-topbar__left">
            <button
              type="button"
              className="bazar-burger-btn"
              onClick={handleToggleSidebar}
              aria-controls="bazar-merchant-sidebar"
              aria-expanded={isNarrowPanel ? sidebarOpen : !sidebarCollapsed}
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
              aria-label="Abrir billetera BAZR"
              title={`Permanencia diaria (${perm.dailyRateBazr} BAZR/día)`}
            >
              <BazrTokenIcon size={22} />
              <span>{formatBazr(perm.bazrCredits)} · {perm.daysLeft}d</span>
            </button>
            <button
              type="button"
              className="bazar-bal-pill is-baz"
              onClick={() => setTab('billing')}
              aria-label="Abrir billetera BAZ"
              title="Abrir billetera BAZ"
            >
              <BazTokenIcon size={22} />
              <span>{formatBaz(perm.bazCredits)}</span>
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setTab('agent')}>
              <Icon name="sparkle" size={13} /> Modo Agente
            </button>
            <a href={storeHref} target="_blank" rel="noopener noreferrer" className="btn bazar-btn-sky btn--small">
              Ver tienda <Icon name="external" size={13} />
            </a>
          </div>
        </header>

        <main className="bazar-panel-main">
          {refreshingStore && <div className="bazar-inline-refresh" role="status"><span className="bazar-loader-ring" aria-hidden="true"/> Actualizando</div>}
          {toast && (
            <div className={`bazar-toast is-${toast.kind}`} role="status">
              {toast.text}
            </div>
          )}

          {/* 1. RESUMEN / PANEL GENERAL */}
          {tab === 'dashboard' && (
            <div className="bazar-panel-section">
              <div className="bazar-quick-strip">
                <span className="bazar-quick-strip__lbl">Acciones rápidas</span>
                <div className="bazar-quick-strip__btns">
                  <button type="button" className="btn bazar-btn-sky btn--small" onClick={openNewProduct}>
                    + Nuevo producto
                  </button>
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => setTab('agent')}>
                    <Icon name="sparkle" size={14} /> Modo Agente (Pro)
                  </button>
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => setTab('categories')}>
                    + Nueva categoría
                  </button>
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => setTab('currency')}>
                    Monedas ({activeCurrencies.length})
                  </button>
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => setTab('billing')}>
                    Billeteras ({formatBazr(perm.bazrCredits)})
                  </button>
                </div>
              </div>

              <div className="bazar-kpi-grid">
                <div className="bazar-kpi-card">
                  <span>Visitas totales</span>
                  <strong>{biz.views_count}</strong>
                  <small>{biz.is_listed ? 'Vitrina visible en Bazar' : 'Oculta del directorio'}</small>
                </div>
                <div className="bazar-kpi-card">
                  <span>Pedidos recibidos</span>
                  <strong>{orders.length || biz.orders_count}</strong>
                  <small>{orders.filter((o) => o.status === 'pendiente').length} pendientes por atender</small>
                </div>
                <div className="bazar-kpi-card">
                  <span className="bazar-token-inline"><BazrTokenIcon size={16} /> Permanencia (BAZR)</span>
                  <strong className={`is-${perm.tone}`}>{formatBazr(perm.bazrCredits)}</strong>
                  <small>{perm.daysLeft} días · {perm.dailyRateBazr} BAZR/día</small>
                </div>
                <div className="bazar-kpi-card">
                  <span className="bazar-token-inline"><BazTokenIcon size={16} /> Uso y Agente (BAZ)</span>
                  <strong className="is-baz-val">{formatBaz(perm.bazCredits)}</strong>
                  <small>{products.filter((p) => p.active).length} productos · estilo {biz.store_style || 'clasico'}</small>
                </div>
              </div>

              <section className="bazar-panel-card bazar-share-card">
                <h2>Tu vitrina para compartir (/{biz.slug})</h2>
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
                        <Icon name="whatsapp" size={14} /> Compartir por WhatsApp
                      </a>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* 2. INFO DEL NEGOCIO */}
          {tab === 'info' && (
            <div className="bazar-panel-section">
              <form onSubmit={saveBusinessInfo} className="bazar-panel-card bazar-form">
                <div className="bazar-media-uploads">
                  <div className="bazar-upload-box">
                    <label>Imagen del perfil (Logo)</label>
                    <div className="bazar-upload-preview is-logo">
                      {infoForm.logo_url === 'none' ? (
                        <span className="bazar-no-logo-box">Sin logo</span>
                      ) : (
                        <img src={infoForm.logo_url || '/brand/logo-bazar-192.png'} alt="Logo del negocio" />
                      )}
                      <div className="bazar-row-actions">
                        <BazarPhotoUpload key={`logo-${biz.id}`} label="Subir logo" maxSide={768} maxChars={180000} disabled={savingInfo} onBusy={setLogoBusy} onReady={url => setInfoForm(p => ({ ...p, logo_url: url }))}/>
                        {infoForm.logo_url !== 'none' && (
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
                            disabled={logoBusy || savingInfo}
                            onClick={() => {
                              setInfoForm((p) => ({ ...p, logo_url: 'none' }));
                              flash('ok', 'Logo quitado. Pulsa "Guardar cambios" para confirmar.');
                            }}
                          >
                            Quitar logo
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="bazar-upload-box">
                    <label>Imagen de portada</label>
                    <div className="bazar-upload-preview is-cover">
                      {infoForm.cover_url ? (
                        <img src={infoForm.cover_url} alt="Portada del negocio" />
                      ) : (
                        <div
                          className="bazar-cover-fallback"
                          style={{ background: `linear-gradient(135deg, ${infoForm.accent_color || '#0284c7'}, #0c4a6e)` }}
                        >
                          <Icon name="store" size={24} />
                          <span>Portada limpia sin foto</span>
                        </div>
                      )}
                      <div className="bazar-row-actions">
                        <BazarPhotoUpload key={`cover-${biz.id}`} label="Subir portada" maxSide={1920} maxChars={320000} disabled={savingInfo} onBusy={setCoverBusy} onReady={url => setInfoForm(p => ({ ...p, cover_url: url }))}/>
                        {infoForm.cover_url && (
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
                            disabled={coverBusy || savingInfo}
                            onClick={() => setInfoForm((p) => ({ ...p, cover_url: '' }))}
                          >
                            Quitar foto
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bazar-field">
                  <label>Diseño visual de vitrina (puedes cambiarlo también en Modo Agente)</label>
                  <div className="bazar-style-picker-grid">
                    {BAZAR_STORE_STYLES.map((st) => {
                      const active = (infoForm.store_style || 'clasico') === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          className={`bazar-style-chip ${active ? 'is-active' : ''}`}
                          onClick={() => setInfoForm((p) => ({ ...p, store_style: st.id as BazarStoreStyle }))}
                        >
                          <span className="bazar-style-chip__dot" style={{ background: st.accent }} />
                          <div>
                            <strong>{st.label}</strong>
                            <small>{st.tagline}</small>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label htmlFor="bz-info-name">Nombre del negocio *</label>
                    <input
                      id="bz-info-name"
                      type="text"
                      required
                      value={infoForm.name ?? ''}
                      onChange={(e) => setInfoForm((p) => ({ ...p, name: e.target.value }))}
                    />
                  </div>
                  <div className="bazar-field">
                    <label htmlFor="bz-info-catalog_mode">Modo de catálogo</label>
                    <select
                      id="bz-info-catalog_mode"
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
                    <label htmlFor="bz-info-external_url">Enlace de tu tienda externa</label>
                    <input
                      id="bz-info-external_url"
                      type="url"
                      value={infoForm.external_url ?? ''}
                      onChange={(e) => setInfoForm((p) => ({ ...p, external_url: e.target.value }))}
                      placeholder="https://..."
                    />
                  </div>
                )}

                {/* Categorías con buscador e iconos + Personalización */}
                <div className="bazar-field">
                  <div className="bazar-field-toprow">
                    <label>Categorías en el Bazar ({activeCategoryChoices.length} / 3)</label>
                    <div className="bazar-cat-search-mini">
                      <Icon name="search" size={13} />
                      <input
                        type="search"
                        value={catQuery}
                        onChange={(e) => setCatQuery(e.target.value)}
                        placeholder="Filtrar categorías..."
                      />
                    </div>
                  </div>
                  <div className="bazar-tag-picker">
                    {visibleBazarCategories.map((c) => {
                      const selected = activeCategoryChoices.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`bazar-tag-chip ${selected ? 'is-active' : ''}`}
                          onClick={() => toggleCategoryTag(c.id)}
                        >
                          <Icon name={c.icon} size={13} />
                          <span>{c.label}</span>
                        </button>
                      );
                    })}
                    {!catQuery.trim() && filteredBazarCategories.length > 14 && (
                      <button
                        type="button"
                        className="bazar-tag-chip"
                        onClick={() => setShowAllCats((v) => !v)}
                      >
                        {showAllCats ? 'Ver menos' : `+ Ver todas (${filteredBazarCategories.length})`}
                      </button>
                    )}
                  </div>
                </div>

                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label htmlFor="bz-info-specialty_badge">Etiqueta / Especialidad visible (opcional)</label>
                    <input
                      id="bz-info-specialty_badge"
                      type="text"
                      maxLength={40}
                      value={infoForm.specialty_badge ?? ''}
                      onChange={(e) => setInfoForm((p) => ({ ...p, specialty_badge: e.target.value }))}
                      placeholder="Ej. Entregas 24h · Precios mayoristas"
                    />
                  </div>
                  <div className="bazar-field">
                    <label>Color de acento de tu vitrina</label>
                    <div className="bazar-color-presets">
                      {ACCENT_PRESETS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Elegir color ${hex}`}
                          className={`bazar-color-dot ${(infoForm.accent_color || '#0ea5e9') === hex ? 'is-active' : ''}`}
                          style={{ background: hex }}
                          onClick={() => setInfoForm((p) => ({ ...p, accent_color: hex }))}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="bazar-field">
                  <label htmlFor="bz-info-description">Descripción del negocio</label>
                  <textarea
                      id="bz-info-description"
                      rows={3}
                    value={infoForm.description ?? ''}
                    onChange={(e) => setInfoForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Qué vendes, horarios de entrega o métodos de pago..."
                  />
                </div>

                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label>País</label>
                    <CountryFlagSelect
                      value={infoForm.country ?? 'Cuba'}
                      onChange={(val) => {
                        const m = BAZAR_COUNTRIES.find((c) => c.name === val);
                        setInfoForm((p) => ({
                          ...p,
                          country: val,
                          phone_country: m?.dial ?? p.phone_country,
                        }));
                      }}
                    />
                  </div>
                  <div className="bazar-field">
                    <label htmlFor="bz-info-province">Provincia / Estado</label>
                    {(infoForm.country ?? 'Cuba') === 'Cuba' ? (
                      <select
                      id="bz-info-province"
                      value={infoForm.province ?? 'Villa Clara'}
                        onChange={(e) => setInfoForm((p) => ({ ...p, province: e.target.value }))}
                      >
                        {CUBA_PROVINCES.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                      id="bz-info-province"
                      type="text"
                        value={infoForm.province ?? ''}
                        onChange={(e) => setInfoForm((p) => ({ ...p, province: e.target.value }))}
                      />
                    )}
                  </div>
                </div>

                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label htmlFor="bz-info-municipality">Municipio / Zona</label>
                    <input
                      id="bz-info-municipality"
                      type="text"
                      value={infoForm.municipality ?? ''}
                      onChange={(e) => setInfoForm((p) => ({ ...p, municipality: e.target.value }))}
                    />
                  </div>
                  <div className="bazar-field">
                    <label htmlFor="bz-info-address">Dirección exacta</label>
                    <input
                      id="bz-info-address"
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

                {/* Contactos con banderas */}
                <h3 className="bazar-form-subhead">Contactos del negocio</h3>
                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label htmlFor="bz-info-orders_phone">Para recibir pedidos</label>
                    <div className="bazar-phone-input">
                      <span className="bazar-phone-prefix">
                        <CountryFlagIcon code={selectedDialCountry.code} size={18} />
                        <strong>{selectedDialCountry.dial}</strong>
                      </span>
                      <input
                      id="bz-info-orders_phone"
                      type="tel"
                        value={infoForm.orders_phone ?? ''}
                        onChange={(e) => setInfoForm((p) => ({ ...p, orders_phone: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="bazar-field">
                    <label htmlFor="bz-info-whatsapp_phone">Contacto vía WhatsApp</label>
                    <div className="bazar-phone-input">
                      <span className="bazar-phone-prefix">
                        <CountryFlagIcon code={selectedDialCountry.code} size={18} />
                        <strong>{selectedDialCountry.dial}</strong>
                      </span>
                      <input
                      id="bz-info-whatsapp_phone"
                      type="tel"
                        value={infoForm.whatsapp_phone ?? ''}
                        onChange={(e) => setInfoForm((p) => ({ ...p, whatsapp_phone: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>

                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label htmlFor="bz-info-calls_phone">Contacto para llamadas</label>
                    <div className="bazar-phone-input">
                      <span className="bazar-phone-prefix">
                        <CountryFlagIcon code={selectedDialCountry.code} size={18} />
                        <strong>{selectedDialCountry.dial}</strong>
                      </span>
                      <input
                      id="bz-info-calls_phone"
                      type="tel"
                        value={infoForm.calls_phone ?? ''}
                        onChange={(e) => setInfoForm((p) => ({ ...p, calls_phone: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="bazar-field">
                    <label htmlFor="bz-info-contact_email">Email de contacto</label>
                    <input
                      id="bz-info-contact_email"
                      type="email"
                      value={infoForm.contact_email ?? ''}
                      onChange={(e) => setInfoForm((p) => ({ ...p, contact_email: e.target.value }))}
                      placeholder="negocio@correo.com"
                    />
                  </div>
                </div>

                {/* Redes sociales */}
                <h3 className="bazar-form-subhead">Redes sociales (opcional)</h3>
                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label>Facebook</label>
                    <div className="bazar-slug-input">
                      <span className="bazar-slug-prefix">facebook.com/</span>
                      <input
                        type="text"
                        value={socials.facebook ?? ''}
                        onChange={(e) => setSocials((s) => ({ ...s, facebook: e.target.value }))}
                        placeholder="tu.pagina"
                      />
                    </div>
                  </div>
                  <div className="bazar-field">
                    <label>Instagram</label>
                    <div className="bazar-slug-input">
                      <span className="bazar-slug-prefix">instagram.com/</span>
                      <input
                        type="text"
                        value={socials.instagram ?? ''}
                        onChange={(e) => setSocials((s) => ({ ...s, instagram: e.target.value }))}
                        placeholder="tu.cuenta"
                      />
                    </div>
                  </div>
                </div>

                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label>Telegram</label>
                    <div className="bazar-slug-input">
                      <span className="bazar-slug-prefix">t.me/</span>
                      <input
                        type="text"
                        value={socials.telegram ?? ''}
                        onChange={(e) => setSocials((s) => ({ ...s, telegram: e.target.value }))}
                        placeholder="canal_o_usuario"
                      />
                    </div>
                  </div>
                  <div className="bazar-field">
                    <label>YouTube</label>
                    <div className="bazar-slug-input">
                      <span className="bazar-slug-prefix">youtube.com/</span>
                      <input
                        type="text"
                        value={socials.youtube ?? ''}
                        onChange={(e) => setSocials((s) => ({ ...s, youtube: e.target.value }))}
                        placeholder="@tucanal"
                      />
                    </div>
                  </div>
                </div>

                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label htmlFor="bz-info-website">Web principal</label>
                    <input
                      type="url"
                      value={socials.website ?? ''}
                      onChange={(e) => setSocials((s) => ({ ...s, website: e.target.value }))}
                      placeholder="https://tuweb.com"
                    />
                  </div>
                  <div className="bazar-field">
                    <label>Web adicional (opcional)</label>
                    <input
                      type="url"
                      value={socials.website2 ?? ''}
                      onChange={(e) => setSocials((s) => ({ ...s, website2: e.target.value }))}
                      placeholder="https://otraweb.com"
                    />
                  </div>
                </div>

                <div className="bazar-field">
                  <label htmlFor="bz-info-schedule_text">Horario de atención</label>
                  <input
                      id="bz-info-schedule_text"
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
                    <span>Visible en Bazar</span>
                  </label>
                </div>

                <div className="bazar-form-actions">
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo || logoBusy || coverBusy}>
                    {savingInfo ? 'Guardando...' : `Guardar cambios · ${BAZ_ACTION_COSTS.save_info} BAZ`}
                  </button>
                </div>
              </form>

              {/* Tarjeta de Actividad igual que elyerromenu */}
              <div className="bazar-panel-card bazar-activity-card">
                <h2>Actividad del negocio</h2>
                <div className="bazar-activity-row">
                  <div>
                    <strong className="is-mod">Última modificación</strong>
                    <span>{biz.name}</span>
                  </div>
                  <div className="bazar-activity-date">
                    <strong>Fecha</strong>
                    <span>{new Date(biz.updated_at).toLocaleString('es-ES')}</span>
                  </div>
                </div>
                <div className="bazar-activity-row">
                  <div>
                    <strong className="is-created">Creado por</strong>
                    <span>{biz.name}</span>
                  </div>
                  <div className="bazar-activity-date">
                    <strong>Fecha</strong>
                    <span>{new Date(biz.created_at).toLocaleString('es-ES')}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2B. HORARIOS DE ATENCIÓN */}
          {tab === 'schedule' && (
            <div className="bazar-panel-section">
              <form onSubmit={saveBusinessInfo} className="bazar-panel-card bazar-form">
                <div>
                  <h2>Horarios de atención y entrega</h2>
                  <p className="bazar-muted-note">El horario aparece visible en la cabecera de tu vitrina para informar a tus clientes.</p>
                </div>

                <div className="bazar-field">
                  <label>Plantillas rápidas</label>
                  <div className="bazar-tag-picker">
                    {[
                      'Lunes a Sábado · 9:00 AM - 6:00 PM',
                      'Todos los días · 8:00 AM - 8:00 PM',
                      'Lunes a Viernes · 9:00 AM - 5:00 PM',
                      'Abierto 24 horas (pedidos online)',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className={`bazar-tag-chip ${infoForm.schedule_text === preset ? 'is-active' : ''}`}
                        onClick={() => setInfoForm((p) => ({ ...p, schedule_text: preset }))}
                      >
                        <Icon name="clock" size={13} /> {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bazar-field">
                  <label>Horario personalizado visible en tu tienda</label>
                  <input
                      id="bz-info-schedule_text"
                      type="text"
                    value={infoForm.schedule_text ?? ''}
                    onChange={(e) => setInfoForm((p) => ({ ...p, schedule_text: e.target.value }))}
                    placeholder="Ej. Lunes a Domingo · 8:30 AM - 7:30 PM"
                  />
                </div>

                <div className="bazar-toggles-row">
                  <label className="bazar-checkbox">
                    <input
                      type="checkbox"
                      checked={Boolean(infoForm.delivery_enabled)}
                      onChange={(e) => setInfoForm((p) => ({ ...p, delivery_enabled: e.target.checked }))}
                    />
                    <span>Realizamos entrega a domicilio</span>
                  </label>
                  <label className="bazar-checkbox">
                    <input
                      type="checkbox"
                      checked={Boolean(infoForm.pickup_enabled)}
                      onChange={(e) => setInfoForm((p) => ({ ...p, pickup_enabled: e.target.checked }))}
                    />
                    <span>Recogida presencial en tienda</span>
                  </label>
                </div>

                <div className="bazar-form-actions">
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo || logoBusy || coverBusy}>
                    {savingInfo ? 'Guardando...' : `Guardar horario · ${BAZ_ACTION_COSTS.save_schedule} BAZ`}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 3. MONEDA Y TASAS CON LOGOS DE 18 MONEDAS */}
          {tab === 'currency' && (
            <div className="bazar-panel-section">
              <div className="bazar-panel-card">
                <h2>Catálogo visual de monedas públicas</h2>
                <p className="bazar-muted-note">Activa las divisas que aceptas en tu tienda; tus clientes verán cada logo y podrán convertir precios al instante.</p>

                <div className="bazar-currency-presets">
                  {BAZAR_CURRENCY_PRESETS.map((preset) => {
                    const entry = currenciesList.find((c) => c.code === preset.code);
                    const isOn = Boolean(entry?.active);
                    return (
                      <button
                        key={preset.code}
                        type="button"
                        className={`bazar-cur-preset-card ${isOn ? 'is-active' : ''}`}
                        onClick={() => togglePresetCurrency(preset)}
                      >
                        <CurrencyBadgeIcon code={preset.code} size={28} />
                        <div className="bazar-cur-preset-card__meta">
                          <strong>{preset.code}</strong>
                          <small>{preset.name}</small>
                        </div>
                        <span className={`bazar-cur-check ${isOn ? 'is-on' : ''}`}>
                          {isOn ? '✓' : '+'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bazar-panel-card">
                <div className="bazar-panel-subhead">
                  <h2>Tasas de cambio y moneda predeterminada</h2>
                  <span className="bazar-pill-sky">Principal: {baseCurrencyCode}</span>
                </div>

                <div className="bazar-table-list" style={{ marginTop: 12 }}>
                  {currenciesList.map((cur, idx) => (
                    <div key={cur.code} className="bazar-cur-row">
                      <div className="bazar-cur-row__brand">
                        <CurrencyBadgeIcon code={cur.code} size={28} />
                        <div className="bazar-cur-row__id">
                          <strong>{cur.code} ({cur.symbol})</strong>
                          <small>{cur.name}</small>
                        </div>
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
                          {cur.is_default ? 'Predeterminada' : 'Hacer principal'}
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
                          {cur.active ? 'Visible' : 'Oculta'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="bazar-form-actions" style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn bazar-btn-sky"
                    disabled={savingInfo || logoBusy || coverBusy}
                    onClick={() => void saveCurrenciesConfig(currenciesList)}
                  >
                    Guardar configuración de monedas · {BAZ_ACTION_COSTS.save_currency} BAZ
                  </button>
                </div>
              </div>

              <form onSubmit={handleAddCurrency} className="bazar-panel-card bazar-form">
                <h2>+ Crear moneda personalizada</h2>
                <div className="bazar-cur-add-grid">
                  <div className="bazar-field">
                    <label>Código *</label>
                    <input
                      type="text"
                      required
                      maxLength={8}
                      value={newCurCode}
                      onChange={(e) => setNewCurCode(e.target.value.toUpperCase())}
                      placeholder="Ej. TROP"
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
                      placeholder="Ej. TropiPay EUR"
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
                      placeholder="Ej. 960"
                    />
                  </div>
                </div>
                <div className="bazar-form-actions">
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo || logoBusy || coverBusy}>
                    + Añadir moneda personalizada
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 4. BANNER Y AVISOS */}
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
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo || logoBusy || coverBusy}>
                    Guardar aviso · {BAZ_ACTION_COSTS.save_promo} BAZ
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 4B. MODO AGENTE (PRO) */}
          {tab === 'agent' && (
            <div className="bazar-panel-section">
              <BazarAgentPanel
                biz={biz}
                products={products}
                onBusinessUpdated={(updated) => {
                  setBusinesses((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
                }}
                onReloadStore={reloadStoreData}
                onFlash={flash}
                onGoRecharge={() => setTab('billing')}
              />
            </div>
          )}

          {/* 5. CATEGORÍAS INTERNAS */}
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
                  {editingCat ? `Actualizar categoría · ${BAZ_ACTION_COSTS.save_category} BAZ` : `+ Añadir categoría · ${BAZ_ACTION_COSTS.save_category} BAZ`}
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
                              try { await deleteStoreCategory(c.id); }
                              catch (err) { flash('err', err instanceof Error ? err.message : 'No pudimos borrar la categoría.'); }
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

          {tab === 'products' && <BazarProducts products={products} loading={loadingStore} busyIds={deletingProducts}
            onNew={openNewProduct} onEdit={openEditProduct}
            onDelete={product => { setDeleteError(''); setDeleteTarget({ product, businessId: biz.id }); }} />}

          {/* 7. INVENTARIO / STOCK */}
          {tab === 'stock' && (
            <div className="bazar-panel-section">
              <div className="bazar-panel-card">
                <p className="bazar-muted-note">
                  Controla existencias por producto, filtra por nombre y descarga o actualiza tu inventario al instante.
                </p>

                <div className="bazar-panel-toolbar bazar-panel-toolbar--row" style={{ marginTop: 12 }}>
                  <input
                    type="search"
                    value={stockSearch}
                    onChange={(e) => setStockSearch(e.target.value)}
                    placeholder="Buscar producto en inventario..."
                    className="bazar-search-plain"
                  />
                  <div className="bazar-row-actions">
                    <button
                      type="button"
                      className="btn btn--ghost btn--small"
                      onClick={() => void downloadStockCsv()}
                      disabled={filteredStockProds.length === 0}
                    >
                      <Icon name="download" size={14} /> Descargar CSV · {BAZ_ACTION_COSTS.export_csv} BAZ
                    </button>
                    <button
                      type="button"
                      className="btn bazar-btn-sky btn--small"
                      onClick={async () => {
                        await reloadStoreData(biz.id);
                        flash('ok', 'Inventario actualizado.');
                      }}
                    >
                      <Icon name="refresh" size={14} /> Actualizar
                    </button>
                  </div>
                </div>

                {filteredStockProds.length === 0 ? (
                  <section className="bazar-empty-state" style={{ marginTop: 14 }}>
                    <div className="bazar-empty-state__icon"><Icon name="shopbag" size={30} /></div>
                    <h2>Sin productos</h2>
                    <p>Para chequear tus existencias, agrega productos o toca el botón Actualizar.</p>
                  </section>
                ) : (
                  <div className="bazar-table-list" style={{ marginTop: 14 }}>
                    {filteredStockProds.map((p) => (
                      <div key={p.id} className="bazar-table-row">
                        <div>
                          <strong>{p.title}</strong>
                          <small>{p.bazar_category} · {formatCup(Number(p.price_cup))}</small>
                        </div>
                        <div className="bazar-row-actions">
                          <span>{p.stock_qty === null ? 'Ilimitado' : `${p.stock_qty} uds`}</span>
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
                            onClick={async () => {
                              try { await adjustBazarStock(p.id, -1, p.stock_qty === null ? 10 : undefined); }
                              catch (err) { flash('err', err instanceof Error ? err.message : 'No pudimos actualizar las existencias.'); }
                              await reloadStoreData(biz.id);
                            }}
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
                            onClick={async () => {
                              try { await adjustBazarStock(p.id, 1, p.stock_qty === null ? 1 : undefined); }
                              catch (err) { flash('err', err instanceof Error ? err.message : 'No pudimos actualizar las existencias.'); }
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

          {/* 8. PEDIDOS */}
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
                          disabled={o.status === 'cancelado'}
                          aria-label={`Estado del pedido de ${o.customer_name}`}
                          onChange={async (e) => {
                            const next = e.target.value as BazarOrderStatus;
                            if (next === 'cancelado' && !window.confirm('¿Cancelar este pedido? Las unidades reservadas vuelven al stock y no se puede reabrir.')) return;
                            try {
                              const r = await updateBazarOrderStatus(o.id, next);
                              if (r.restockedUnits > 0) flash('ok', `Pedido cancelado: ${r.restockedUnits} unidad(es) devueltas al stock.`);
                            } catch (err) {
                              flash('err', err instanceof Error ? err.message : 'No pudimos cambiar el estado del pedido.');
                            }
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

          {tab === 'billing' && <BazarWallet key={biz.id} business={biz} ledger={ledger}
            onBusiness={(updated) => setBusinesses(prev => prev.map(b => b.id === updated.id ? updated : b))}
            onRefresh={() => reloadStoreData(biz.id)} />}

          {/* 10A. CUENTA: DATOS DE FACTURACIÓN */}
          {tab === 'account-billing' && (
            <div className="bazar-panel-section">
              <form onSubmit={saveBusinessInfo} className="bazar-panel-card bazar-form">
                <div>
                  <h2>Datos de facturación y comprobantes</h2>
                  <p className="bazar-muted-note">Se usan para tus recibos de permanencia y comprobantes fiscales.</p>
                </div>
                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label>Nombre completo / Razón social</label>
                    <input
                      type="text"
                      value={billingInfo.legal_name ?? ''}
                      onChange={(e) => setBillingInfo((b) => ({ ...b, legal_name: e.target.value }))}
                      placeholder="Ej. Yolexis Pérez · Studio Lexair"
                    />
                  </div>
                  <div className="bazar-field">
                    <label>NIT / Carnet / Licencia TCP o MIPYME</label>
                    <input
                      type="text"
                      value={billingInfo.tax_id ?? ''}
                      onChange={(e) => setBillingInfo((b) => ({ ...b, tax_id: e.target.value }))}
                      placeholder="Opcional"
                    />
                  </div>
                </div>
                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label>Correo para recibos</label>
                    <input
                      type="email"
                      value={billingInfo.billing_email ?? userEmail}
                      onChange={(e) => setBillingInfo((b) => ({ ...b, billing_email: e.target.value }))}
                    />
                  </div>
                  <div className="bazar-field">
                    <label>Teléfono de contacto fiscal</label>
                    <input
                      type="tel"
                      value={billingInfo.billing_phone ?? ''}
                      onChange={(e) => setBillingInfo((b) => ({ ...b, billing_phone: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="bazar-field">
                  <label>Dirección de facturación</label>
                  <input
                    type="text"
                    value={billingInfo.billing_address ?? ''}
                    onChange={(e) => setBillingInfo((b) => ({ ...b, billing_address: e.target.value }))}
                    placeholder="Calle, municipio, provincia..."
                  />
                </div>
                <div className="bazar-form-actions">
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo || logoBusy || coverBusy}>
                    {savingInfo ? 'Guardando...' : 'Guardar datos de facturación'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 10B. CUENTA: NOTIFICACIONES */}
          {tab === 'account-notifications' && (
            <div className="bazar-panel-section">
              <form onSubmit={saveBusinessInfo} className="bazar-panel-card bazar-form">
                <div>
                  <h2>Notificaciones y alertas del comercio</h2>
                  <p className="bazar-muted-note">Configura qué avisos deseas recibir para gestionar tu tienda a tiempo.</p>
                </div>

                <label className="bazar-checkbox">
                  <input
                    type="checkbox"
                    checked={Boolean(notifPrefs.new_order)}
                    onChange={(e) => setNotifPrefs((n) => ({ ...n, new_order: e.target.checked }))}
                  />
                  <span>Alertas instantáneas cuando entre un nuevo pedido en tu tienda</span>
                </label>

                <label className="bazar-checkbox">
                  <input
                    type="checkbox"
                    checked={Boolean(notifPrefs.low_credit)}
                    onChange={(e) => setNotifPrefs((n) => ({ ...n, low_credit: e.target.checked }))}
                  />
                  <span>Aviso preventivo cuando queden 3 días o menos de saldo de permanencia</span>
                </label>

                <label className="bazar-checkbox">
                  <input
                    type="checkbox"
                    checked={Boolean(notifPrefs.weekly_summary)}
                    onChange={(e) => setNotifPrefs((n) => ({ ...n, weekly_summary: e.target.checked }))}
                  />
                  <span>Resumen semanal de visitas y ventas por correo</span>
                </label>

                <div className="bazar-form-actions">
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo || logoBusy || coverBusy}>
                    {savingInfo ? 'Guardando...' : 'Guardar preferencias'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 10C. CUENTA: SEGURIDAD Y CONTRASEÑA */}
          {tab === 'account-security' && (
            <div className="bazar-panel-section">
              <div className="bazar-panel-card bazar-form">
                <div>
                  <h2>Seguridad de tu cuenta</h2>
                  <p className="bazar-muted-note">Correo de acceso: <strong>{userEmail}</strong> · ID comercio: <code>{biz.id.slice(0, 8)}</code></p>
                </div>
                <div className="bazar-field-row">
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
                  <div className="bazar-field">
                    <label htmlFor="bz-confirm-pass">Confirmar contraseña</label>
                    <input
                      id="bz-confirm-pass"
                      type="password"
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPass}
                      onChange={(e) => setConfirmPass(e.target.value)}
                      placeholder="Repite la contraseña..."
                    />
                  </div>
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
                      if (newPass !== confirmPass) {
                        flash('err', 'Las contraseñas no coinciden.');
                        return;
                      }
                      try {
                        await updateBazarPassword(newPass);
                        setNewPass('');
                        setConfirmPass('');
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
                    onClick={() => signOutBazarMerchant().then(() => navigate(bazarPath('/acceder')))}
                  >
                    Cerrar sesión en este dispositivo
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {deleteTarget && <BazarDialog title="Borrar producto" destructive busy={deletingProducts.includes(deleteTarget.product.id)} onClose={() => setDeleteTarget(null)}>
        <div className="bazar-delete-symbol"><Icon name="trash" size={27}/></div>
        <p className="bazar-delete-name">{deleteTarget.product.title}</p>
        <p className="bazar-delete-note">Se quitará de tu catálogo. Esta acción no se puede deshacer.</p>
        {deleteError && <p className="bazar-form-err" role="alert">{deleteError}</p>}
        <div className="bazar-dialog-actions">
          <button type="button" className="btn btn--ghost" data-dialog-cancel disabled={deletingProducts.includes(deleteTarget.product.id)} onClick={() => setDeleteTarget(null)}>Cancelar</button>
          <button type="button" className="btn bazar-btn-danger" disabled={deletingProducts.includes(deleteTarget.product.id)} onClick={async () => {
            const target = deleteTarget;
            if (deletingLock.current.has(target.product.id)) return;
            if (activeBusinessRef.current !== target.businessId) { setDeleteTarget(null); return; }
            deletingLock.current.add(target.product.id); setDeletingProducts(prev => [...prev, target.product.id]); setDeleteError('');
            try {
              await deleteBazarProduct(target.product.id);
              if (activeBusinessRef.current === target.businessId) setProducts(prev => prev.filter(p => p.id !== target.product.id));
              setDeleteTarget(null); flash('ok', 'Producto eliminado.');
            } catch (err) { setDeleteError(err instanceof Error ? err.message : 'No pudimos borrarlo. Inténtalo de nuevo.'); }
            finally { deletingLock.current.delete(target.product.id); setDeletingProducts(prev => prev.filter(id => id !== target.product.id)); }
          }}>{deletingProducts.includes(deleteTarget.product.id) ? 'Borrando…' : 'Sí, borrar producto'}</button>
        </div>
      </BazarDialog>}

      {prodModalOpen && (
        <BazarDialog initialFocus={productDraft.pending ? ".bazar-draft-recovery button" : "#bz-product-title"} title={prodDraft.id ? 'Editar producto' : 'Nuevo producto'} onClose={() => setProdModalOpen(false)} busy={savingProduct}>

            {productDraft.pending && <div className="bazar-draft-recovery" role="region" aria-label="Borrador disponible">
              <strong>Tienes un borrador sin publicar</strong>
              <p>Guardado en este dispositivo. ¿Quieres recuperarlo?</p>
              <div><button type="button" className="btn bazar-btn-sky" onClick={productDraft.recover}>Recuperar borrador</button>
              <button type="button" className="btn btn--ghost" onClick={productDraft.discard}>Descartar borrador</button></div>
            </div>}
            <p className="bazar-draft-status" role="status">{productDraft.status}</p>
            <form onSubmit={handleSaveProduct} className="bazar-form">
              <fieldset className="bazar-product-fields" disabled={!!productDraft.pending || savingProduct}>
              <div className="bazar-upload-preview is-cover">
                {prodDraft.image_url ? (
                  <img src={prodDraft.image_url} alt="Vista previa" />
                ) : biz.logo_url && biz.logo_url !== 'none' ? (
                  <img src={biz.logo_url} alt="Vista previa" />
                ) : (
                  <div className="bazar-cover-fallback" style={{ background: 'linear-gradient(135deg, #eef5fa, #e2edf4)' }}>
                    <Icon name="shopbag" size={24} />
                    <span>Sin foto aún</span>
                  </div>
                )}
                <BazarPhotoUpload label="Foto del producto" maxSide={1400} maxChars={260000} disabled={savingProduct} onBusy={setPhotoBusy} onReady={url => setProdDraft(p => ({ ...p, image_url: url }))}/>
              </div>

              <div className="bazar-field">
                <label htmlFor="bz-product-title">Nombre del producto *</label>
                <input id="bz-product-title"
                  type="text"
                  required
                  value={prodDraft.title}
                  onChange={(e) => setProdDraft((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Ej. Tenis Nike Air Force, Cake de chocolate..."
                />
              </div>

              <div className="bazar-field-row">
                <div className="bazar-field">
                  <label htmlFor="bz-product-price">Precio en CUP *</label>
                  <input id="bz-product-price"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={prodDraft.price_cup}
                    onChange={(e) => setProdDraft((p) => ({ ...p, price_cup: e.target.value }))}
                  />
                </div>
                <div className="bazar-field">
                  <label htmlFor="bz-product-previous">Precio anterior (opcional)</label>
                  <input id="bz-product-previous"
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
                  <label htmlFor="bz-product-category">Categoría en tienda</label>
                  <select id="bz-product-category"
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
                  <label htmlFor="bz-product-bazar-category">Categoría en el Bazar</label>
                  <select id="bz-product-bazar-category"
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
                  <label htmlFor="bz-product-stock">Stock (vacío = ilimitado)</label>
                  <input id="bz-product-stock"
                    type="number"
                    min="0"
                    step="1"
                    value={prodDraft.stock_qty}
                    onChange={(e) => setProdDraft((p) => ({ ...p, stock_qty: e.target.value }))}
                    placeholder="Ilimitado"
                  />
                </div>
                <div className="bazar-field">
                  <label htmlFor="bz-product-variants">Variantes (separadas por coma)</label>
                  <input id="bz-product-variants"
                    type="text"
                    value={prodDraft.variantsText}
                    onChange={(e) => setProdDraft((p) => ({ ...p, variantsText: e.target.value }))}
                    placeholder="Ej. S, M, L o Negro, Blanco"
                  />
                </div>
              </div>

              <div className="bazar-field">
                <label htmlFor="bz-product-description">Descripción corta</label>
                <textarea id="bz-product-description"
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

              <button type="submit" className="btn bazar-btn-sky bazar-btn-block" disabled={savingProduct || photoBusy}>
                {photoBusy ? 'Preparando foto…' : savingProduct ? 'Guardando…' : <><Icon name="check" size={17}/> Guardar producto <span className="bazar-action-cost">{BAZ_ACTION_COSTS.save_product} <BazarTokenLabel code="BAZ" size={18}/></span></>}
              </button>
              </fieldset>
            </form>
        </BazarDialog>
      )}
    </div>
  );
}
