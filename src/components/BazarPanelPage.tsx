import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { Link, useNavigate } from 'react-router-dom';
import logoBazarInline from '../assets/logo-bazar-square-256.webp?inline';
import { whatsappLink } from '../content';
import { formatCup } from '../data/repo';
import { BAZAR_CATEGORIES, type BazarCategory } from '../data/solutions';
import {
  BAZ_ACTION_COSTS,
  BAZ_PER_BAZR_RATIO,
  BAZ_STARTER_TOKENS,
  BAZAR_ADMIN_EMAIL,
  BAZAR_BAZ_PACKAGES,
  BAZAR_COUNTRIES,
  BAZAR_CURRENCY_PRESETS,
  BAZAR_DAILY_RATE,
  BAZAR_RECHARGE_PACKAGES,
  BAZAR_STARTER_TOKENS,
  BAZAR_STORE_STYLES,
  BAZAR_UNIT_REF_PRICE,
  CUBA_PROVINCES,
  adminSetBazarWallets,
  compressBazarImage,
  consumeBazarBaz,
  deleteBazarProduct,
  deleteStoreCategory,
  fetchMerchantBusinesses,
  fetchMerchantStoreData,
  formatBaz,
  formatBazr,
  formatTokenRefMoney,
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
  type BazarBillingInfo,
  type BazarBusiness,
  type BazarCreditEntry,
  type BazarCurrencyEntry,
  type BazarNotificationPrefs,
  type BazarOrder,
  type BazarOrderStatus,
  type BazarProduct,
  type BazarSocials,
  type BazarStoreCategory,
  type BazarStoreStyle,
} from '../lib/bazar';
import { getSupabase } from '../lib/supabase';
import { bazarPath } from '../lib/bazarHost';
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

const LEDGER_LABELS: Record<BazarCreditEntry['kind'], string> = {
  bono_prueba: 'Bono inicial BAZR',
  bono_baz: 'Bono BAZ acumulado (1:10)',
  recarga: 'Compra acumulativa BAZR',
  recarga_baz: 'Compra acumulativa BAZ',
  consumo_diario: 'Permanencia diaria (-100 BAZR)',
  consumo_baz: 'Uso / Herramienta BAZ',
  ajuste_admin: 'Ajuste administrador',
  referido: 'Referido',
  solicitud_recarga: 'Orden de compra de tokens',
};

const ACCENT_PRESETS = ['#0ea5e9', '#0284c7', '#16a34a', '#7c3aed', '#e11d48', '#0f172a'] as const;

function WeeklyMiniChart({
  title,
  totalValue,
  avgLabel,
  points,
  color = '#0284c7',
}: {
  title: string;
  totalValue: number;
  avgLabel: string;
  points: number[];
  color?: string;
}) {
  const days = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const maxVal = Math.max(1, ...points);
  const coords = points.map((v, i) => {
    const x = 16 + (i * 268) / Math.max(1, points.length - 1);
    const y = 94 - (v / maxVal) * 72;
    return { x, y };
  });
  const polyline = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `16,96 ${polyline} 284,96`;

  return (
    <section className="bazar-panel-card bazar-chart-card">
      <div className="bazar-chart-card__head">
        <div>
          <span className="bazar-chart-card__title">{title}</span>
          <strong className="bazar-chart-card__num">{totalValue}</strong>
        </div>
        <span className="bazar-chart-card__avg">{avgLabel}</span>
      </div>

      <svg viewBox="0 0 300 118" className="bazar-chart-svg" role="img" aria-label={title}>
        {[22, 46, 70, 96].map((y) => (
          <line key={y} x1="12" y1={y} x2="288" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" strokeWidth="1" />
        ))}
        <polygon points={area} fill={color} opacity="0.12" />
        <polyline points={polyline} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((p, idx) => (
          <g key={days[idx]}>
            <circle cx={p.x} cy={p.y} r="3.4" fill="#ffffff" stroke={color} strokeWidth="2" />
            <text x={p.x} y="112" textAnchor="middle" fill="#64748b" fontSize="9">{days[idx]}</text>
          </g>
        ))}
      </svg>
    </section>
  );
}

export function BazarPanelPage() {
  useBazarHead('Panel de Negocio · Bazar');
  const navigate = useNavigate();

  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState('');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [businesses, setBusinesses] = useState<BazarBusiness[]>([]);
  const [activeBizId, setActiveBizId] = useState<string>('');
  const [tab, setTab] = useState<PanelTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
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
    setAdminBazrInput(String(Math.round(Number(biz.bazr_credits ?? biz.credits_cup ?? 70))));
    setAdminBazInput(String(Math.round(Number(biz.baz_credits ?? 850))));
  }, [biz]);

  const spendBaz = async (amount: number, action: string, note: string) => {
    if (!biz || amount <= 0) return;
    const currentBaz = Number(biz.baz_credits ?? 0);
    if (currentBaz < amount) {
      throw new Error(`Saldo BAZ insuficiente (tienes ${formatBaz(currentBaz)}, requiere ${amount} BAZ). Recarga en Créditos.`);
    }
    const updatedBiz = await consumeBazarBaz(biz.id, amount, action, note);
    setBusinesses((prev) => prev.map((b) => (b.id === updatedBiz.id ? updatedBiz : b)));
  };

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
      await spendBaz(BAZ_ACTION_COSTS.save_info, 'save_info', 'Actualización de ficha / ajustes del negocio');
      const updated = await updateBazarBusiness(biz.id, {
        ...infoForm,
        socials_json: socials,
        billing_json: billingInfo,
        notifications_json: notifPrefs,
      });
      setBusinesses((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      await reloadStoreData(biz.id);
      flash('ok', `Cambios guardados (-${BAZ_ACTION_COSTS.save_info} BAZ).`);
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
      await spendBaz(BAZ_ACTION_COSTS.save_currency, 'save_currency', 'Actualización de monedas y tasas');
      const updated = await updateBazarBusiness(biz.id, {
        currencies_json: normalized,
        currency: def?.code || 'CUP',
        usd_rate: usd ? Number(usd.rate_to_cup) : Number(infoForm.usd_rate || 0),
      });
      setBusinesses((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setCurrenciesList(resolveBusinessCurrencies(updated));
      await reloadStoreData(biz.id);
      flash('ok', `Monedas y tasas guardadas (-${BAZ_ACTION_COSTS.save_currency} BAZ).`);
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
      await spendBaz(BAZ_ACTION_COSTS.save_category, 'save_category', `Categoría: ${catName.trim()}`);
      await saveStoreCategory(biz.id, {
        id: editingCat?.id,
        name: catName.trim(),
        active: true,
        sort_order: editingCat ? editingCat.sort_order : categories.length,
      });
      setCatName('');
      setEditingCat(null);
      await reloadStoreData(biz.id);
      flash('ok', `Categoría guardada (-${BAZ_ACTION_COSTS.save_category} BAZ).`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'No se pudo guardar.');
    }
  };

  // ---------- Productos ----------
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [prodSearch, setProdSearch] = useState('');
  const [stockSearch, setStockSearch] = useState('');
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
      await spendBaz(BAZ_ACTION_COSTS.save_product, 'save_product', `Producto: ${prodDraft.title.trim()}`);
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
      flash('ok', `Producto publicado (-${BAZ_ACTION_COSTS.save_product} BAZ).`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Error guardando producto.');
    }
  };

  // ---------- Mercado y compra acumulativa de tokens BAZR / BAZ ----------
  const [rechargeWallet, setRechargeWallet] = useState<'bazr' | 'baz'>('bazr');
  const [rechargeAmount, setRechargeAmount] = useState('3000');
  const [rechargeCycle, setRechargeCycle] = useState('tokens_3000');
  const [rechargeMethod, setRechargeMethod] = useState<'Transfermóvil' | 'EnZona' | 'Efectivo'>('Transfermóvil');
  const [rechargeNote, setRechargeNote] = useState('');
  const [requestingRecharge, setRequestingRecharge] = useState(false);

  const [adminBazrInput, setAdminBazrInput] = useState('75000');
  const [adminBazInput, setAdminBazInput] = useState('750000');
  const [savingAdminWallets, setSavingAdminWallets] = useState(false);

  const handleRequestRecharge = async (e: FormEvent) => {
    e.preventDefault();
    if (!biz) return;
    const amount = Number(rechargeAmount);
    if (!Number.isFinite(amount) || amount < 100) {
      flash('err', 'La cantidad mínima de compra es 100 tokens.');
      return;
    }
    setRequestingRecharge(true);
    try {
      const estPay = rechargeWallet === 'bazr'
        ? formatTokenRefMoney(amount * BAZAR_UNIT_REF_PRICE)
        : formatTokenRefMoney(amount * 0.08333);
      const bonusTxt = rechargeWallet === 'bazr' ? ` + ${(amount * BAZ_PER_BAZR_RATIO).toLocaleString('es-ES')} BAZ` : '';
      const note = `${amount.toLocaleString('es-ES')} ${rechargeWallet.toUpperCase()}${bonusTxt} (${estPay}) · ${rechargeMethod}${rechargeNote.trim() ? ` · ${rechargeNote.trim()}` : ''}`;
      const entry = await requestBazarRecharge(biz.id, amount, rechargeCycle, note, rechargeWallet);
      await reloadStoreData(biz.id);
      flash('ok', `Orden ${entry.reference} creada (${amount.toLocaleString('es-ES')} ${rechargeWallet.toUpperCase()}). Envíala por WhatsApp para acreditarla.`);
      setRechargeNote('');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'No pudimos registrar la compra.');
    } finally {
      setRequestingRecharge(false);
    }
  };

  const handleAdminSetWallets = async (e: FormEvent) => {
    e.preventDefault();
    if (!biz) return;
    const nextBazr = Math.max(0, Number(adminBazrInput || 0));
    const nextBaz = Math.max(0, Number(adminBazInput || 0));
    setSavingAdminWallets(true);
    try {
      const updated = await adminSetBazarWallets(biz.id, nextBazr, nextBaz, 'Ajuste directo admin desde Panel Bazar');
      setBusinesses((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      await reloadStoreData(biz.id);
      flash('ok', `Billeteras actualizadas: ${formatBazr(nextBazr)} y ${formatBaz(nextBaz)}.`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'No pudimos actualizar las billeteras.');
    } finally {
      setSavingAdminWallets(false);
    }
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

  const filteredProds = products.filter((p) => {
    const t = prodSearch.trim().toLowerCase();
    return !t || `${p.title} ${p.bazar_category} ${p.description}`.toLowerCase().includes(t);
  });
  const filteredStockProds = products.filter((p) => {
    const t = stockSearch.trim().toLowerCase();
    return !t || `${p.title} ${p.bazar_category}`.toLowerCase().includes(t);
  });

  const downloadStockCsv = async () => {
    try {
      await spendBaz(BAZ_ACTION_COSTS.export_csv, 'export_csv', `Exportación CSV (${filteredStockProds.length} productos)`);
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
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `inventario-${biz.slug}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      await reloadStoreData(biz.id);
      flash('ok', `CSV descargado (-${BAZ_ACTION_COSTS.export_csv} BAZ).`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'No pudimos descargar el CSV.');
    }
  };

  const isAdminOwner = userEmail?.toLowerCase() === BAZAR_ADMIN_EMAIL;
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
        { id: 'billing', label: 'Billeteras (BAZR / BAZ)', icon: 'creditCard' },
        { id: 'account-notifications', label: 'Notificaciones', icon: 'bell' },
        { id: 'account-security', label: 'Cambiar contraseña', icon: 'lock' },
      ],
    },
  ];

  const activeNavLabel =
    tab === 'dashboard'
      ? 'Panel general'
      : navGroups.flatMap((g) => g.items).find((i) => i.id === tab)?.label ?? 'Panel';

  const rechargeDaysEst = rechargeWallet === 'baz'
    ? 0
    : Math.max(0, Math.floor((Number(rechargeAmount) || 0) / perm.dailyRateBazr));
  const coveragePct = Math.min(100, Math.max(4, Math.round((perm.daysLeft / 30) * 100)));

  const visitsWeek = [0, 0, 0, 0, Math.floor(biz.views_count * 0.2), Math.floor(biz.views_count * 0.35), biz.views_count];
  const ordersWeek = [0, 0, 0, 0, 0, Math.floor(orders.length * 0.4), orders.length || biz.orders_count];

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
      <aside className={`bazar-panel-sidebar ${sidebarOpen ? 'is-open' : ''}`}>
        <div className="bazar-panel-brand">
          <Link to={bazarPath('/')} className="bazar-brand-pill" title="Ir al directorio Bazar">
            <img src={logoBazarInline} alt="" width={34} height={34} className="bazar-brand-pill__img" />
            <div className="bazar-panel-brand__text">
              <strong>Bazar</strong>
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

        <div className={`bazar-perm-card is-${perm.tone}`}>
          <div className="bazar-perm-card__top">
            <span className="bazar-token-inline"><BazrTokenIcon size={16} /> Billetera BAZR</span>
            <span className="bazar-perm-badge">{perm.daysLeft}d</span>
          </div>
          <div className="bazar-perm-card__amount">{formatBazr(perm.bazrCredits)}</div>
          <p className="bazar-perm-card__meta">{perm.dailyRateBazr} BAZR/día · Vence {perm.activeUntilFormatted}</p>

          <div className="bazar-dual-baz-row">
            <span className="bazar-token-inline"><BazTokenIcon size={15} /> BAZ Uso/Agente</span>
            <strong>{formatBaz(perm.bazCredits)}</strong>
          </div>

          <button
            type="button"
            className="btn bazar-btn-sky btn--small bazar-btn-block"
            onClick={() => {
              setTab('billing');
              setSidebarOpen(false);
            }}
          >
            {isAdminOwner ? 'Mercado / Admin' : 'Comprar tokens'}
          </button>
        </div>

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
              title={`Permanencia diaria (${perm.dailyRateBazr} BAZR/día)`}
            >
              <BazrTokenIcon size={15} />
              <span>{formatBazr(perm.bazrCredits)} · {perm.daysLeft}d</span>
            </button>
            <button
              type="button"
              className="bazar-bal-pill is-baz"
              onClick={() => setTab('agent')}
              title="Tokens BAZ acumulativos de uso y Modo Agente"
            >
              <BazTokenIcon size={15} />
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

              <div className="bazar-dash-grid">
                <WeeklyMiniChart
                  title="Resumen de visitas (Última semana)"
                  totalValue={biz.views_count}
                  avgLabel={`Promedio: ${(biz.views_count / 7).toFixed(1)} / día`}
                  points={visitsWeek}
                  color="#0284c7"
                />
                <WeeklyMiniChart
                  title="Pedidos e interacción"
                  totalValue={orders.length || biz.orders_count}
                  avgLabel={`Promedio: ${((orders.length || biz.orders_count) / 7).toFixed(1)} / día`}
                  points={ordersWeek}
                  color="#16a34a"
                />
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
                        <label className="btn btn--ghost btn--small">
                          Subir logo
                          <input type="file" accept="image/*" hidden onChange={(e) => void handleImageUpload(e, 'logo_url')} />
                        </label>
                        {infoForm.logo_url !== 'none' && (
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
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
                        <label className="btn btn--ghost btn--small">
                          Subir portada
                          <input type="file" accept="image/*" hidden onChange={(e) => void handleImageUpload(e, 'cover_url')} />
                        </label>
                        {infoForm.cover_url && (
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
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
                    <label>Etiqueta / Especialidad visible (opcional)</label>
                    <input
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

                {/* Contactos con banderas */}
                <h3 className="bazar-form-subhead">Contactos del negocio</h3>
                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label>Para recibir pedidos</label>
                    <div className="bazar-phone-input">
                      <span className="bazar-phone-prefix">
                        <CountryFlagIcon code={selectedDialCountry.code} size={18} />
                        <strong>{selectedDialCountry.dial}</strong>
                      </span>
                      <input
                        type="tel"
                        value={infoForm.orders_phone ?? ''}
                        onChange={(e) => setInfoForm((p) => ({ ...p, orders_phone: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="bazar-field">
                    <label>Contacto vía WhatsApp</label>
                    <div className="bazar-phone-input">
                      <span className="bazar-phone-prefix">
                        <CountryFlagIcon code={selectedDialCountry.code} size={18} />
                        <strong>{selectedDialCountry.dial}</strong>
                      </span>
                      <input
                        type="tel"
                        value={infoForm.whatsapp_phone ?? ''}
                        onChange={(e) => setInfoForm((p) => ({ ...p, whatsapp_phone: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>

                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label>Contacto para llamadas</label>
                    <div className="bazar-phone-input">
                      <span className="bazar-phone-prefix">
                        <CountryFlagIcon code={selectedDialCountry.code} size={18} />
                        <strong>{selectedDialCountry.dial}</strong>
                      </span>
                      <input
                        type="tel"
                        value={infoForm.calls_phone ?? ''}
                        onChange={(e) => setInfoForm((p) => ({ ...p, calls_phone: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="bazar-field">
                    <label>Email de contacto</label>
                    <input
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
                    <label>Web principal</label>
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
                    <span>Visible en Bazar</span>
                  </label>
                </div>

                <div className="bazar-form-actions">
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo}>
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
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo}>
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
                    disabled={savingInfo}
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
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo}>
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
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo}>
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

          {/* 6. PRODUCTOS */}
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
                      {p.image_url ? (
                        <img src={p.image_url} alt={p.title} />
                      ) : biz.logo_url && biz.logo_url !== 'none' ? (
                        <img src={biz.logo_url} alt={p.title} />
                      ) : (
                        <div className="bazar-admin-prod-placeholder" aria-hidden="true">
                          <Icon name="shopbag" size={26} />
                        </div>
                      )}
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

          {/* 9. MERCADO DE TOKENS Y BILLETERAS ACUMULATIVAS: BAZR + BAZ */}
          {tab === 'billing' && (() => {
            const qty = Math.max(0, Number(rechargeAmount) || 0);
            const estPayMoney = rechargeWallet === 'bazr'
              ? qty * BAZAR_UNIT_REF_PRICE
              : qty * 0.083333;
            const estBazBonus = rechargeWallet === 'bazr' ? qty * BAZ_PER_BAZR_RATIO : 0;
            const estDays = rechargeWallet === 'bazr' ? Math.floor(qty / Math.max(1, perm.dailyRateBazr)) : 0;

            return (
              <div className="bazar-panel-section">
                <div className="bazar-kpi-grid">
                  <div className="bazar-kpi-card">
                    <span className="bazar-token-inline"><BazrTokenIcon size={17} /> Billetera BAZR (Acumulativa)</span>
                    <strong className={`is-${perm.tone}`}>{formatBazr(perm.bazrCredits)}</strong>
                    <small>{perm.daysLeft} días de visibilidad · {perm.dailyRateBazr} BAZR/día</small>
                  </div>
                  <div className="bazar-kpi-card">
                    <span className="bazar-token-inline"><BazTokenIcon size={17} /> Billetera BAZ (Acumulativa)</span>
                    <strong className="is-baz-val">{formatBaz(perm.bazCredits)}</strong>
                    <small>Sin caducidad · 1 BAZR comprado = +{BAZ_PER_BAZR_RATIO} BAZ</small>
                  </div>
                  <div className="bazar-kpi-card">
                    <span>Cobertura estimada</span>
                    <strong>{perm.activeUntilFormatted}</strong>
                    <div className="bazar-perm-progress">
                      <span style={{ width: `${coveragePct}%` }} />
                    </div>
                  </div>
                  <div className="bazar-kpi-card">
                    <span>Cotización de referencia</span>
                    <strong>{formatTokenRefMoney(BAZAR_UNIT_REF_PRICE)} / BAZR</strong>
                    <small>3,000 BAZR = 30 días ($2,500) + 30,000 BAZ</small>
                  </div>
                </div>

                {/* Mesa / Cotización estilo Trading */}
                <section className="bazar-panel-card bazar-token-ticker">
                  <div className="bazar-token-ticker__left">
                    <div className="bazar-token-ticker__pair">
                      <BazrTokenIcon size={34} />
                      <div>
                        <div className="bazar-token-ticker__name">
                          <strong>BAZR</strong>
                          <span>Token de Permanencia · Bazar</span>
                        </div>
                        <div className="bazar-token-ticker__rate">
                          <strong>{formatTokenRefMoney(BAZAR_UNIT_REF_PRICE)}</strong>
                          <span className="bazar-pill-green">-16.7% bajo par 1:1</span>
                        </div>
                      </div>
                    </div>

                    <div className="bazar-token-ticker__metrics">
                      <div>
                        <small>Referencia 3,000 BAZR</small>
                        <strong>$2,500 (30 días)</strong>
                      </div>
                      <div>
                        <small>Consumo diario tienda</small>
                        <strong>{BAZAR_DAILY_RATE} BAZR / día</strong>
                      </div>
                      <div>
                        <small>Bono automático BAZ</small>
                        <strong className="bazar-token-inline"><BazTokenIcon size={15} /> 1 BAZR = {BAZ_PER_BAZR_RATIO} BAZ</strong>
                      </div>
                      <div>
                        <small>Bienvenida inicial</small>
                        <strong>{BAZAR_STARTER_TOKENS} BAZR + {BAZ_STARTER_TOKENS.toLocaleString('es-ES')} BAZ</strong>
                      </div>
                    </div>
                  </div>

                  <div className="bazar-token-ticker__chart" aria-label="Tendencia de tasa BAZR">
                    <div className="bazar-token-ticker__chart-head">
                      <span>Tasa BAZR (unidad &lt; 1.00)</span>
                      <strong>0.8333 / BAZR</strong>
                    </div>
                    <svg viewBox="0 0 240 68" className="bazar-ticker-svg" role="img" aria-label="Gráfico tasa BAZR">
                      <defs>
                        <linearGradient id="bazrTickerFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="rgba(14,165,233,0.28)" />
                          <stop offset="100%" stopColor="rgba(14,165,233,0)" />
                        </linearGradient>
                      </defs>
                      <line x1="0" y1="14" x2="240" y2="14" stroke="#e2e8f0" strokeDasharray="3 3" />
                      <line x1="0" y1="38" x2="240" y2="38" stroke="#e2e8f0" strokeDasharray="3 3" />
                      <polygon
                        points="4,48 38,44 74,40 110,42 146,31 182,27 216,22 236,20 236,66 4,66"
                        fill="url(#bazrTickerFill)"
                      />
                      <polyline
                        fill="none"
                        stroke="#0284c7"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points="4,48 38,44 74,40 110,42 146,31 182,27 216,22 236,20"
                      />
                      <circle cx="236" cy="20" r="3.5" fill="#0ea5e9" stroke="#ffffff" strokeWidth="1.5" />
                    </svg>
                  </div>
                </section>

                {isAdminOwner && (
                  <form onSubmit={handleAdminSetWallets} className="bazar-panel-card bazar-admin-wallet-box">
                    <div className="bazar-panel-subhead">
                      <div>
                        <h2>Control directo de tokens (Admin Bazar)</h2>
                        <p className="bazar-muted-note">Como cuenta administradora puedes ajustar ambos tokens acumulativos al instante.</p>
                      </div>
                      <span className="bazar-pill-green">Admin verificado</span>
                    </div>

                    <div className="bazar-field-row" style={{ marginTop: 10 }}>
                      <div className="bazar-field">
                        <label htmlFor="admin-bazr-input" className="bazar-token-inline">
                          <BazrTokenIcon size={16} /> Saldo BAZR (100/día)
                        </label>
                        <input
                          id="admin-bazr-input"
                          type="number"
                          min="0"
                          step="1"
                          value={adminBazrInput}
                          onChange={(e) => setAdminBazrInput(e.target.value)}
                        />
                      </div>
                      <div className="bazar-field">
                        <label htmlFor="admin-baz-input" className="bazar-token-inline">
                          <BazTokenIcon size={16} /> Saldo BAZ (uso y Modo Agente)
                        </label>
                        <input
                          id="admin-baz-input"
                          type="number"
                          min="0"
                          step="1"
                          value={adminBazInput}
                          onChange={(e) => setAdminBazInput(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="bazar-form-actions" style={{ marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn btn--ghost btn--small"
                        onClick={() => {
                          setAdminBazrInput('75000');
                          setAdminBazInput('750000');
                        }}
                      >
                        Base 75,000 / 750,000
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--small"
                        onClick={() => {
                          setAdminBazrInput('150000');
                          setAdminBazInput('1500000');
                        }}
                      >
                        150,000 / 1,500,000
                      </button>
                      <button type="submit" className="btn bazar-btn-sky btn--small" disabled={savingAdminWallets}>
                        {savingAdminWallets ? 'Actualizando...' : 'Aplicar saldos ahora'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="bazar-panel-card">
                  <div className="bazar-panel-subhead">
                    <div>
                      <h2>Comprar tokens acumulativos</h2>
                      <p className="bazar-muted-note">Cada compra suma directo a tus saldos BAZR y BAZ.</p>
                    </div>
                    <div className="bazar-store-cats">
                      <button
                        type="button"
                        className={rechargeWallet === 'bazr' ? 'is-active' : ''}
                        onClick={() => {
                          setRechargeWallet('bazr');
                          setRechargeAmount('3000');
                          setRechargeCycle('tokens_3000');
                        }}
                      >
                        <BazrTokenIcon size={16} /> Comprar BAZR (+10x BAZ)
                      </button>
                      <button
                        type="button"
                        className={rechargeWallet === 'baz' ? 'is-active' : ''}
                        onClick={() => {
                          setRechargeWallet('baz');
                          setRechargeAmount('30000');
                          setRechargeCycle('tokens_baz');
                        }}
                      >
                        <BazTokenIcon size={16} /> Comprar BAZ directo
                      </button>
                    </div>
                  </div>

                  {rechargeWallet === 'bazr' ? (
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
                              <strong className="bazar-token-inline"><BazrTokenIcon size={18} /> {pk.label}</strong>
                              {pk.badge && <span className="bazar-pill-sky">{pk.badge}</span>}
                            </div>
                            <div className="bazar-pack-card__price">{formatTokenRefMoney(pk.priceRef)}</div>
                            <small className="bazar-pack-card__bonus">
                              <BazTokenIcon size={14} /> +{pk.bazBonus.toLocaleString('es-ES')} BAZ incluidos · +{pk.daysAdded} días
                            </small>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="bazar-pack-grid">
                      {BAZAR_BAZ_PACKAGES.map((pk) => {
                        const selected = Number(rechargeAmount) === pk.amountBaz;
                        return (
                          <button
                            key={pk.id}
                            type="button"
                            className={`bazar-pack-card ${selected ? 'is-active' : ''}`}
                            onClick={() => {
                              setRechargeAmount(String(pk.amountBaz));
                              setRechargeCycle('tokens_baz');
                            }}
                          >
                            <div className="bazar-pack-card__top">
                              <strong className="bazar-token-inline"><BazTokenIcon size={18} /> {pk.label}</strong>
                              {pk.badge && <span className="bazar-pill-sky">{pk.badge}</span>}
                            </div>
                            <div className="bazar-pack-card__price">{formatTokenRefMoney(pk.priceRef)}</div>
                            <small>Acumulativo · Herramientas y Modo Agente Pro</small>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Calculadora / Resumen en tiempo real */}
                  <div className="bazar-trade-summary">
                    <div>
                      <span>Recibes en Billetera</span>
                      <strong className="bazar-token-inline">
                        {rechargeWallet === 'bazr' ? <BazrTokenIcon size={17} /> : <BazTokenIcon size={17} />}
                        +{qty.toLocaleString('es-ES')} {rechargeWallet.toUpperCase()}
                      </strong>
                    </div>
                    {rechargeWallet === 'bazr' && (
                      <>
                        <div>
                          <span>Bonus BAZ (1:10 acumulativo)</span>
                          <strong className="bazar-token-inline is-baz-val">
                            <BazTokenIcon size={17} /> +{estBazBonus.toLocaleString('es-ES')} BAZ
                          </strong>
                        </div>
                        <div>
                          <span>Cobertura estimada</span>
                          <strong>+{estDays} días ({BAZAR_DAILY_RATE} BAZR/día)</strong>
                        </div>
                      </>
                    )}
                    <div>
                      <span>Total estimado ({rechargeWallet === 'bazr' ? '$0.8333 / BAZR' : 'pack directo'})</span>
                      <strong className="is-ok">{formatTokenRefMoney(estPayMoney)}</strong>
                    </div>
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
                        <label>
                          {rechargeWallet === 'bazr'
                            ? `Cantidad de BAZR (+${rechargeDaysEst} días · +${estBazBonus.toLocaleString('es-ES')} BAZ)`
                            : 'Cantidad de BAZ acumulativos'}
                        </label>
                        <input
                          type="number"
                          min="100"
                          step="1"
                          required
                          value={rechargeAmount}
                          onChange={(e) => {
                            setRechargeAmount(e.target.value);
                            setRechargeCycle(rechargeWallet === 'bazr' ? 'tokens_custom' : 'tokens_baz');
                          }}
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
                        {requestingRecharge
                          ? 'Generando orden...'
                          : `Comprar ${qty.toLocaleString('es-ES')} ${rechargeWallet.toUpperCase()}`}
                      </button>
                      <a
                        href={whatsappLink(
                          `Hola Studio Lexair, quiero comprar ${qty.toLocaleString('es-ES')} ${rechargeWallet.toUpperCase()}${rechargeWallet === 'bazr' ? ` (+${estBazBonus.toLocaleString('es-ES')} BAZ)` : ''} por ${formatTokenRefMoney(estPayMoney)} vía ${rechargeMethod} para "${biz.name}" (/${biz.slug}).`,
                        )}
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
                  <h2>Historial acumulativo de BAZR y BAZ</h2>
                  {ledger.length === 0 ? (
                    <p className="bazar-muted-note">Sin movimientos todavía.</p>
                  ) : (
                    <div className="bazar-table-list">
                      {ledger.map((l) => {
                        const isBaz = l.wallet === 'baz' || l.kind === 'bono_baz' || l.kind === 'consumo_baz' || l.kind === 'recarga_baz';
                        const unit = isBaz ? 'BAZ' : 'BAZR';
                        return (
                          <div key={l.id} className="bazar-table-row">
                            <div>
                              <strong className="bazar-token-inline">
                                {isBaz ? <BazTokenIcon size={16} /> : <BazrTokenIcon size={16} />}
                                <span className={`bazar-wallet-tag ${isBaz ? 'is-baz' : 'is-bazr'}`}>{unit}</span>
                                <span>{LEDGER_LABELS[l.kind] || l.kind} · {l.reference}</span>
                              </strong>
                              <small>{new Date(l.created_at).toLocaleDateString('es-ES')} · {l.status} {l.note ? `· ${l.note}` : ''}</small>
                            </div>
                            <div className="bazar-ledger-amt">
                              <strong className={l.amount_cup >= 0 ? 'is-ok' : 'is-paused'}>
                                {l.amount_cup >= 0 ? '+' : ''}{Number(l.amount_cup).toLocaleString('es-ES')} {unit}
                              </strong>
                              <small>Saldo: {Number(l.balance_after_cup).toLocaleString('es-ES')} {unit}</small>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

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
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo}>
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
                  <button type="submit" className="btn bazar-btn-sky" disabled={savingInfo}>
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

      {prodModalOpen && (
        <div className="bazar-modal-backdrop" onClick={() => setProdModalOpen(false)}>
          <div className="bazar-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="bazar-modal-head">
              <h2>{prodDraft.id ? 'Editar producto' : 'Nuevo producto'}</h2>
              <button type="button" onClick={() => setProdModalOpen(false)}>×</button>
            </div>

            <form onSubmit={handleSaveProduct} className="bazar-form">
              <div className="bazar-upload-preview is-cover">
                {prodDraft.image_url ? (
                  <img src={prodDraft.image_url} alt="Vista previa" />
                ) : biz.logo_url && biz.logo_url !== 'none' ? (
                  <img src={biz.logo_url} alt="Vista previa" />
                ) : (
                  <div className="bazar-cover-fallback" style={{ background: 'linear-gradient(135deg, #0ea5e9, #0c4a6e)' }}>
                    <Icon name="shopbag" size={24} />
                    <span>Sin foto aún</span>
                  </div>
                )}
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
                Guardar producto · {BAZ_ACTION_COSTS.save_product} BAZ
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
