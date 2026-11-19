/**
 * Store Module - State Management with LocalStorage
 * Stock Desk Application
 *
 * VERSIÓN CORREGIDA 2026-07-28
 * - Restaura archivo truncado (causa pantalla blanca)
 * - Añade isObject faltante
 * - Completa ticket_config con showUnitPrice y showPayment
 * - Mejora init() para no pisar configs
 */

function isObject(item) {
  return (item && typeof item === 'object' && !Array.isArray(item));
}

const Store = {
  KEYS: {
    PRODUCTS: 'stockdesk_products',
    SALES: 'stockdesk_sales',
    USER: 'stockdesk_user',
    SETTINGS: 'stockdesk_settings',
    DEVICE: 'stockdesk_device',
    WAREHOUSES: 'stockdesk_warehouses',
    TRANSFERS: 'stockdesk_transfers',
    INVENTORY_COUNTS: 'stockdesk_inventory_counts',
    INVENTORY_ADJUSTMENTS: 'stockdesk_adjustments',
    KARDEX: 'stockdesk_kardex',
    KITS: 'stockdesk_kits',
    TRANSACTIONS: 'stockdesk_transactions',
    EXPENSES: 'stockdesk_expenses',
    PAYROLL: 'stockdesk_payroll',
    BUDGETS: 'stockdesk_budgets',
    SECURITY: 'stockdesk_security',
    SECURITY_LOGS: 'stockdesk_security_logs',
    SECURITY_BACKUPS: 'stockdesk_backups',
    SECURITY_SESSIONS: 'stockdesk_sessions',
    NOTIFICATIONS: 'stockdesk_notifications',
    CHANNELS: 'stockdesk_channels',
    ALERT_CONFIG: 'stockdesk_alert_config',
    SUPPLIERS: 'stockdesk_suppliers',
    PURCHASE_ORDERS: 'stockdesk_purchase_orders',
    CUSTOM_FIELDS: 'stockdesk_custom_fields',
    CATEGORIES: 'stockdesk_categories',
    TICKET_CONFIG: 'stockdesk_ticket_config',
    THEME: 'stockdesk_theme',
    CUSTOM_COLORS: 'stockdesk_custom_colors',
    USERS: 'stockdesk_users',
    ROLES: 'stockdesk_roles',
    SHIFTS: 'stockdesk_shifts',
    REGISTERS: 'stockdesk_registers',
    AUDIT_LOGS: 'stockdesk_audit_logs',
    SECURITY_ACCESS: 'stockdesk_security_access',
    SECURITY_PROTECTION: 'stockdesk_security_protection',
    SECURITY_THREATS: 'stockdesk_security_threats'
  },

  DEFAULTS: {
    settings: {
      businessName: 'Mi Negocio',
      currency: 'USD',
      sidebarCollapsed: false,
      logRetention: 30,
      logo: null
    },
    warehouses: [{ id: 1, name: 'Almacén Principal', location: 'Principal', isDefault: true }],
    security: {
      twoFactorEnabled: false,
      lockOnFailure: true,
      encryptionEnabled: false,
      autoBackup: false,
      backupFrequency: 'daily',
      backupRetention: 30,
      sessionTimeout: 60
    },
    security_access: {
      ipWhitelistEnabled: false,
      ips: [],
      scheduleEnabled: false,
      startTime: '08:00',
      endTime: '18:00',
      geoBlockEnabled: false
    },
    security_threats: {
      bruteForceProtection: true,
      maxAttempts: 5,
      wafEnabled: false,
      sqlInjectionCheck: false,
      xssProtection: true
    },
    security_protection: {
      dataMasking: false,
      secureDeletion: false,
      encryptionLevel: 'standard'
    },
    channels: { email: false, sms: false, whatsapp: false, push: true },
    alert_config: {
      lowStock: { enabled: false, threshold: 10 },
      dailySummary: { enabled: false, time: '18:00' },
      newSale: { enabled: false, minAmount: 100 },
      pendingPayments: { enabled: false }
    },
    ticket_config: {
      showLogo: true,
      showDate: true,
      showCashier: true,
      showCustomer: false,
      autoPrint: false,
      showUnitPrice: true,
      showPayment: true,
      header: 'Stock Desk',
      footer: 'Gracias por su compra',
      width: '80mm'
    }
  },

  // ── Integridad v2.1 (2026-10-08) ─────────────────────────────────────────
  // Contador monotónico persistente: los ids NUNCA se reciclan, aunque se
  // borre el último elemento. Corrige el defecto D-02 de la auditoría.
  SEQ_KEY: 'stockdesk_seq',

  _nextId(entidad) {
    const seq = this.get(this.SEQ_KEY) || {};
    const origen = {
      products: this.KEYS.PRODUCTS,
      sales: this.KEYS.SALES,
      kardex: this.KEYS.KARDEX,
      transactions: this.KEYS.TRANSACTIONS,
      payroll: this.KEYS.PAYROLL
    }[entidad];
    const lista = origen ? (this.get(origen) || []) : [];
    const maxExistente = Array.isArray(lista)
      ? lista.reduce((m, x) => Math.max(m, Number(x && x.id) || 0), 0)
      : 0;
    const base = Math.max(Number(seq[entidad]) || 0, maxExistente);
    seq[entidad] = base + 1;
    this.set(this.SEQ_KEY, seq);
    return seq[entidad];
  },

  // Transacción sobre localStorage: snapshot de las claves tocadas y
  // restauración completa si algo falla a mitad. Es lo más cerca que se
  // puede estar de ACID sin base de datos real; la v2 nativa usará SQLite.
  _transact(claves, fn) {
    const backup = claves.map(k => [k, localStorage.getItem(k)]);
    try {
      return fn();
    } catch (e) {
      backup.forEach(([k, v]) => {
        if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
      });
      throw e;
    }
  },

  // Ningún error de integridad vuelve a tragarse en silencio (defecto M-01).
  _reportar(tipo, detalle, error) {
    console.error(`[StockDesk·integridad] ${tipo}`, detalle, error || '');
    try {
      if (Store.security && Store.security.addLog) {
        Store.security.addLog(`Integridad: ${tipo} ${JSON.stringify(detalle || {})}`, 'security');
      }
    } catch (e) { /* sin doble fallo */ }
    if (typeof Components !== 'undefined' && Components.toast) {
      Components.toast(`Aviso de integridad: ${tipo}`, 'warning', 5000);
    }
  },

  init() {
    // Inicializar keys listas como [] si faltan (excepto objetos de config)
    Object.values(this.KEYS).forEach(key => {
      if (!localStorage.getItem(key)) {
        const isExcluded = [
          this.KEYS.SETTINGS,
          this.KEYS.SECURITY,
          this.KEYS.SECURITY_ACCESS,
          this.KEYS.SECURITY_THREATS,
          this.KEYS.SECURITY_PROTECTION,
          this.KEYS.CHANNELS,
          this.KEYS.ALERT_CONFIG,
          this.KEYS.TICKET_CONFIG,
          this.KEYS.ROLES,
          this.KEYS.THEME,
          this.KEYS.CUSTOM_COLORS
        ].includes(key);
        if (!isExcluded && !this._getDefaultForKey(key)) {
          this.set(key, []);
        }
      }
    });

    // Safe load defaults (deep merge para no borrar datos existentes)
    this._safeLoad(this.KEYS.SETTINGS, this.DEFAULTS.settings);
    this._safeLoad(this.KEYS.WAREHOUSES, this.DEFAULTS.warehouses);
    this._safeLoad(this.KEYS.SECURITY, this.DEFAULTS.security);
    this._safeLoad(this.KEYS.SECURITY_ACCESS, this.DEFAULTS.security_access);
    this._safeLoad(this.KEYS.SECURITY_THREATS, this.DEFAULTS.security_threats);
    this._safeLoad(this.KEYS.SECURITY_PROTECTION, this.DEFAULTS.security_protection);
    this._safeLoad(this.KEYS.CHANNELS, this.DEFAULTS.channels);
    this._safeLoad(this.KEYS.ALERT_CONFIG, this.DEFAULTS.alert_config);
    this._safeLoad(this.KEYS.TICKET_CONFIG, this.DEFAULTS.ticket_config);
    this.cleanupLogs();
  },

  _getDefaultForKey(storageKey) {
    if (storageKey === this.KEYS.SETTINGS) return this.DEFAULTS.settings;
    if (storageKey === this.KEYS.SECURITY) return this.DEFAULTS.security;
    return null;
  },

  _safeLoad(key, defaults) {
    const current = this.get(key);
    if (current === null || current === undefined) {
      this.set(key, defaults);
      return;
    }
    if (Array.isArray(defaults)) {
      if (!Array.isArray(current) || current.length === 0) {
        this.set(key, defaults);
      }
      return;
    }
    if (typeof defaults === 'object' && !Array.isArray(defaults)) {
      const merged = this._deepMerge(defaults, current);
      this.set(key, merged);
    }
  },

  _deepMerge(target, source) {
    const output = Object.assign({}, target);
    if (isObject(target) && isObject(source)) {
      Object.keys(source).forEach(k => {
        if (isObject(source[k])) {
          if (!(k in target)) output[k] = source[k];
          else output[k] = this._deepMerge(target[k], source[k]);
        } else {
          output[k] = source[k];
        }
      });
    }
    return output;
  },

  cleanupLogs() {
    const settings = this.get(this.KEYS.SETTINGS) || {};
    const retentionDays = parseInt(settings.logRetention) || 30;
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
    [this.KEYS.SECURITY_LOGS, this.KEYS.AUDIT_LOGS].forEach(key => {
      const logs = this.get(key) || [];
      if (Array.isArray(logs) && logs.length > 0) {
        const clean = logs.filter(l => new Date(l.date) >= cutoffDate);
        if (clean.length !== logs.length) this.set(key, clean);
      }
    });
  },

  get(key) {
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : null;
    } catch (e) {
      console.error(`Store.get error (${key}):`, e);
      return null;
    }
  },

  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      if (typeof StudioLexairCloud !== 'undefined' && typeof StudioLexairCloud.notifyLocalMutation === 'function') {
        StudioLexairCloud.notifyLocalMutation(key);
      }
      return true;
    } catch (e) {
      console.error(`Store.set error (${key}):`, e);
      if (e.name === 'QuotaExceededError') {
        if (typeof Components !== 'undefined' && Components.toast) {
          Components.toast('Memoria llena. Borra historial antiguo.', 'warning', 5000);
        } else {
          alert('Memoria llena. Borra historial antiguo.');
        }
      }
      return false;
    }
  },

  device: {
    get() { return Store.get(Store.KEYS.DEVICE); },
    set(device) { Store.set(Store.KEYS.DEVICE, device); }
  },

  products: {
    // Las listas públicas excluyen las bajas lógica; el historial las conserva.
    getAll() {
      return (Store.get(Store.KEYS.PRODUCTS) || []).filter(p => !p.deletedAt && p.active !== false);
    },
    getAllConBajas() { return Store.get(Store.KEYS.PRODUCTS) || []; },
    getById(id) { return this.getAllConBajas().find(p => p.id === id); },
    getByWarehouse(warehouseId) { return this.getAll().filter(p => p.warehouseId === warehouseId); },
    add(product) {
      const reg = Store._transact([Store.KEYS.PRODUCTS, Store.KEYS.KARDEX], () => {
        const products = this.getAllConBajas();
        const newId = Store._nextId('products');
        const nowIso = new Date().toISOString();
        const fp = (typeof StudioLexairCloud !== 'undefined' && StudioLexairCloud.getDeviceFingerprint)
          ? StudioLexairCloud.getDeviceFingerprint().slice(0, 12)
          : 'local';
        const syncUid = product.sync_uid || `prod-${fp}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        const prevKxLen = (Store.kardex.getAll() || []).length;
        const newProduct = {
          ...product,
          id: newId,
          sync_uid: syncUid,
          warehouseId: product.warehouseId || 1,
          barcode: product.barcode || '',
          sku: product.sku || `SKU-${newId}`,
          lot: product.lot || '',
          expirationDate: product.expirationDate || '',
          serialNumbers: product.serialNumbers || [],
          unitOfMeasure: product.unitOfMeasure || 'unidad',
          minStock: product.minStock || 5,
          active: true,
          stockEditedAt: nowIso,
          updatedAt: nowIso,
          createdAt: nowIso
        };
        products.push(newProduct);
        Store.set(Store.KEYS.PRODUCTS, products);
        Store.kardex.add(newId, 'entrada', product.stock || 0, 'Stock inicial');
        const allKx = Store.kardex.getAll() || [];
        return { product: newProduct, kardexEntries: allKx.slice(prevKxLen) };
      });
      if (typeof StudioLexairCloud !== 'undefined' && typeof StudioLexairCloud.notifyChildCatalogOp === 'function') {
        StudioLexairCloud.notifyChildCatalogOp({
          op: 'upsert_product',
          product: reg.product,
          kardexEntries: reg.kardexEntries
        });
      }
      return reg.product;
    },
    update(id, data) {
      const reg = Store._transact([Store.KEYS.PRODUCTS, Store.KEYS.KARDEX], () => {
        const products = this.getAllConBajas();
        const index = products.findIndex(p => p.id === id);
        if (index === -1) return null;
        const oldStock = products[index].stock || 0;
        if (data.stock !== undefined && (data.stock < 0 || !Number.isFinite(data.stock))) {
          throw new Error(`Stock inválido para ${products[index].name || id}: ${data.stock}`);
        }
        const nowIso = new Date().toISOString();
        const stockChanged = data.stock !== undefined && data.stock !== oldStock;
        const prevKxLen = (Store.kardex.getAll() || []).length;
        const existingUid = products[index].sync_uid || `prod-id-${id}`;
        products[index] = {
          ...products[index],
          ...data,
          sync_uid: data.sync_uid || existingUid,
          updatedAt: nowIso,
          ...(stockChanged ? { stockEditedAt: nowIso } : {})
        };
        Store.set(Store.KEYS.PRODUCTS, products);
        if (stockChanged) {
          const diff = data.stock - oldStock;
          Store.kardex.add(id, diff > 0 ? 'entrada' : 'salida', Math.abs(diff), 'Ajuste manual');
        }
        const allKx = Store.kardex.getAll() || [];
        return { product: products[index], kardexEntries: allKx.slice(prevKxLen) };
      });
      if (!reg) return null;
      if (typeof StudioLexairCloud !== 'undefined' && typeof StudioLexairCloud.notifyChildCatalogOp === 'function') {
        StudioLexairCloud.notifyChildCatalogOp({
          op: 'upsert_product',
          product: reg.product,
          kardexEntries: reg.kardexEntries
        });
      }
      return reg.product;
    },
    // Baja lógica (defecto D-04): el producto sale de todas las listas pero su
    // historial de kardex, ventas y kits queda intacto y referenciable.
    delete(id) {
      const products = this.getAllConBajas();
      const index = products.findIndex(p => p.id === id);
      if (index === -1) return false;
      const nowIso = new Date().toISOString();
      products[index].sync_uid = products[index].sync_uid || `prod-id-${id}`;
      products[index].deletedAt = nowIso;
      products[index].updatedAt = nowIso;
      products[index].active = false;
      Store.set(Store.KEYS.PRODUCTS, products);
      Store._reportar('baja-logica', { id, nombre: products[index].name });
      if (typeof StudioLexairCloud !== 'undefined' && typeof StudioLexairCloud.notifyChildCatalogOp === 'function') {
        StudioLexairCloud.notifyChildCatalogOp({
          op: 'upsert_product',
          product: products[index],
          kardexEntries: []
        });
      }
      return true;
    },
    // Defecto D-01: ya no se puede vender más de lo que hay. El kardex anota
    // exactamente lo que se movió, porque si no hay movimiento no hay anotación.
    updateStock(id, quantity, reason = 'Venta') {
      const products = this.getAll();
      const index = products.findIndex(p => p.id === id);
      if (index === -1) return null;
      const disponible = products[index].stock || 0;
      const qty = Number(quantity) || 0;
      if (qty <= 0) throw new Error(`Cantidad inválida para ${products[index].name || id}: ${qty}`);
      if (qty > disponible) {
        const e = new Error(`Stock insuficiente: ${products[index].name || id} tiene ${disponible} y se piden ${qty}`);
        e.codigo = 'stock-insuficiente';
        Store._reportar('stock-insuficiente', { id, disponible, pedido: qty });
        throw e;
      }
      return Store._transact([Store.KEYS.PRODUCTS, Store.KEYS.KARDEX], () => {
        products[index].stock = disponible - qty;
        Store.set(Store.KEYS.PRODUCTS, products);
        Store.kardex.add(id, 'salida', qty, reason);
        return products[index];
      });
    },
    search(query) {
      const q = (query || '').toLowerCase();
      return this.getAll().filter(p =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.barcode && p.barcode.includes(q)) ||
        (p.sku && p.sku.toLowerCase().includes(q))
      );
    }
  },

  warehouses: {
    getAll() { return Store.get(Store.KEYS.WAREHOUSES) || []; },
    getById(id) { return this.getAll().find(w => w.id === id); },
    add(warehouse) {
      const warehouses = this.getAll();
      const newId = warehouses.length > 0 ? Math.max(...warehouses.map(w => w.id)) + 1 : 1;
      warehouses.push({ ...warehouse, id: newId });
      Store.set(Store.KEYS.WAREHOUSES, warehouses);
      return { ...warehouse, id: newId };
    },
    update(id, data) {
      const warehouses = this.getAll();
      const index = warehouses.findIndex(w => w.id === id);
      if (index !== -1) {
        warehouses[index] = { ...warehouses[index], ...data };
        Store.set(Store.KEYS.WAREHOUSES, warehouses);
        return warehouses[index];
      }
      return null;
    },
    delete(id) {
      Store.set(Store.KEYS.WAREHOUSES, this.getAll().filter(w => w.id !== id));
      return true;
    }
  },

  transfers: {
    getAll() { return Store.get(Store.KEYS.TRANSFERS) || []; },
    add(transfer) {
      const transfers = this.getAll();
      const newTransfer = { id: Date.now(), date: new Date().toISOString(), status: 'completed', ...transfer };
      transfers.push(newTransfer);
      Store.set(Store.KEYS.TRANSFERS, transfers);
      return newTransfer;
    }
  },

  kardex: {
    getAll() { return Store.get(Store.KEYS.KARDEX) || []; },
    getByProduct(productId) { return this.getAll().filter(k => k.productId === productId); },
    add(productId, type, quantity, reason) {
      const entries = this.getAll();
      const product = Store.products.getById(productId);
      const fp = (typeof StudioLexairCloud !== 'undefined' && StudioLexairCloud.getDeviceFingerprint)
        ? StudioLexairCloud.getDeviceFingerprint().slice(0, 12)
        : 'local';
      entries.push({
        id: Store._nextId('kardex'),
        sync_uid: `kx-${fp}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        productId,
        productName: product?.name || 'Producto',
        type,
        quantity,
        reason,
        balance: product?.stock || 0,
        date: new Date().toISOString()
      });
      Store.set(Store.KEYS.KARDEX, entries);
    },
    // Saldo teórico según el libro de movimientos.
    saldo(productId) {
      return this.getAll().filter(k => k.productId === productId)
        .reduce((a, k) => a + (k.type === 'entrada' ? k.quantity : -k.quantity), 0);
    },
    // Reconciliación stock físico contra kardex. Por defecto solo informa;
    // con {corregir:true} ajusta el kardex al stock y deja el movimiento
    // documentado con su motivo.
    reconciliar(opts = {}) {
      const diffs = [];
      Store.products.getAllConBajas().forEach(p => {
        const saldo = this.saldo(p.id);
        const stock = p.stock || 0;
        if (saldo !== stock) {
          diffs.push({ id: p.id, nombre: p.name || '', stock, saldoKardex: saldo, diferencia: stock - saldo });
        }
      });
      if (!opts.corregir || diffs.length === 0) return diffs;
      diffs.forEach(d => {
        if (d.diferencia > 0) this.add(d.id, 'entrada', d.diferencia, 'Reconciliación: kardex ajustado al stock físico');
        else this.add(d.id, 'salida', -d.diferencia, 'Reconciliación: kardex ajustado al stock físico');
      });
      Store._reportar('reconciliacion', { corregidos: diffs.length });
      return [];
    }
  },

  inventoryCounts: {
    getAll() { return Store.get(Store.KEYS.INVENTORY_COUNTS) || []; },
    add(count) {
      const counts = this.getAll();
      counts.push({ id: Date.now(), date: new Date().toISOString(), ...count });
      Store.set(Store.KEYS.INVENTORY_COUNTS, counts);
    }
  },

  kits: {
    getAll() { return Store.get(Store.KEYS.KITS) || []; },
    add(kit) {
      const kits = this.getAll();
      const newId = kits.length > 0 ? Math.max(...kits.map(k => k.id)) + 1 : 1;
      kits.push({ ...kit, id: newId });
      Store.set(Store.KEYS.KITS, kits);
      return { ...kit, id: newId };
    },
    delete(id) {
      Store.set(Store.KEYS.KITS, this.getAll().filter(k => k.id !== id));
      return true;
    }
  },

  sales: {
    getAll() { return Store.get(Store.KEYS.SALES) || []; },
    getById(id) { return this.getAll().find(s => s.id === id); },
    add(sale) {
      return Store._transact([Store.KEYS.SALES, Store.KEYS.TRANSACTIONS, Store.KEYS.SHIFTS], () => {
        const sales = this.getAll();
        const fp = (typeof StudioLexairCloud !== 'undefined' && StudioLexairCloud.getDeviceFingerprint)
          ? StudioLexairCloud.getDeviceFingerprint().slice(0, 12)
          : 'local';
        const lic = (typeof StudioLexairCloud !== 'undefined') ? (Store.get(StudioLexairCloud.LICENSE_KEY) || {}) : {};
        const syncUid = sale.sync_uid || `${fp}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        const newSale = {
          id: Store._nextId('sales'),
          date: new Date().toISOString(),
          sync_uid: syncUid,
          deviceLabel: lic.deviceName || (lic.roleScope === 'machine' ? 'Caja hija' : 'Máquina Madre'),
          ...sale
        };
        sales.push(newSale);
        Store.set(Store.KEYS.SALES, sales);
        Store.transactions.add({
          sync_uid: `tx-${syncUid}`,
          type: 'income',
          category: 'Ventas',
          amount: sale.total,
          description: `Venta #${newSale.id}`
        });
        const shifts = Store.get(Store.KEYS.SHIFTS) || [];
        const openIdx = shifts.findIndex(s => s.status === 'open');
        if (openIdx !== -1) {
          shifts[openIdx].sales = (shifts[openIdx].sales || 0) + (sale.total || 0);
          Store.set(Store.KEYS.SHIFTS, shifts);
        }
        return newSale;
      });
    },
    getByDateRange(startDate, endDate) {
      return this.getAll().filter(s => {
        const saleDate = new Date(s.date);
        return saleDate >= startDate && saleDate <= endDate;
      });
    },
    getTodaySales() {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      return this.getByDateRange(today, tomorrow);
    }
  },

  // Venta atómica (fase 1): valida TODO el carrito antes de tocar nada y
  // registra venta + stock + kardex + contabilidad + turno en una sola
  // transacción. O queda completa, o no queda nada.
  ventas: {
    registrar({ items = [], subtotal, discount = 0, total = 0, customer, paymentMethod = 'cash', paidAmount, change = 0 } = {}) {
      if (!items.length) throw new Error('No se puede registrar una venta sin artículos');
      for (const it of items) {
        const p = Store.products.getById(it.id);
        const qty = Number(it.qty ?? it.quantity) || 0;
        if (!p) throw new Error(`La venta referencia un producto que no existe (id ${it.id})`);
        if (p.deletedAt) throw new Error(`«${p.name}» está dado de baja: no se puede vender`);
        if (qty <= 0) throw new Error(`Cantidad inválida para «${p.name}»: ${qty}`);
        if (qty > (p.stock || 0)) {
          const e = new Error(`Stock insuficiente: «${p.name}» tiene ${p.stock || 0} y se piden ${qty}`);
          e.codigo = 'stock-insuficiente';
          throw e;
        }
      }
      const regResult = Store._transact(
        [Store.KEYS.PRODUCTS, Store.KEYS.SALES, Store.KEYS.KARDEX, Store.KEYS.TRANSACTIONS, Store.KEYS.SHIFTS],
        () => {
          const prevKardexLen = (Store.kardex.getAll() || []).length;
          const prevTxLen = (Store.transactions.getAll() || []).length;
          const sale = Store.sales.add({
            items: items.map(i => ({ id: i.id, name: i.name, qty: Number(i.qty ?? i.quantity) || 0, price: i.price })),
            subtotal, discount, total, customer, paymentMethod, paidAmount, change
          });
          items.forEach(it => {
            Store.products.updateStock(it.id, Number(it.qty ?? it.quantity) || 0, `Venta #${sale.id}`);
          });
          const allKardex = Store.kardex.getAll() || [];
          const allTx = Store.transactions.getAll() || [];
          return {
            sale,
            transaction: allTx[prevTxLen] || null,
            kardexEntries: allKardex.slice(prevKardexLen)
          };
        }
      );
      if (typeof StudioLexairCloud !== 'undefined' && typeof StudioLexairCloud.notifyChildSale === 'function') {
        StudioLexairCloud.notifyChildSale({
          sale: regResult.sale,
          items,
          transaction: regResult.transaction,
          kardexEntries: regResult.kardexEntries
        });
      }
      return regResult.sale;
    }
  },

  transactions: {
    getAll() { return Store.get(Store.KEYS.TRANSACTIONS) || []; },
    add(transaction) {
      const transactions = this.getAll();
      const fp = (typeof StudioLexairCloud !== 'undefined' && StudioLexairCloud.getDeviceFingerprint)
        ? StudioLexairCloud.getDeviceFingerprint().slice(0, 12)
        : 'local';
      const syncUid = (transaction && transaction.sync_uid)
        || `tx-${fp}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      transactions.push({ id: Date.now(), date: new Date().toISOString(), sync_uid: syncUid, ...transaction });
      Store.set(Store.KEYS.TRANSACTIONS, transactions);
    },
    getByType(type) { return this.getAll().filter(t => t.type === type); },
    getByDateRange(start, end) {
      return this.getAll().filter(t => {
        const date = new Date(t.date);
        return date >= new Date(start) && date <= new Date(end);
      });
    }
  },

  expenses: {
    getAll() { return Store.get(Store.KEYS.EXPENSES) || []; },
    add(expense) {
      const expenses = this.getAll();
      const newExpense = { id: Date.now(), date: new Date().toISOString(), ...expense };
      expenses.push(newExpense);
      return Store._transact([Store.KEYS.EXPENSES, Store.KEYS.TRANSACTIONS], () => {
        Store.set(Store.KEYS.EXPENSES, expenses);
        Store.transactions.add({ type: 'expense', category: expense.category, amount: expense.amount, description: expense.description });
        return newExpense;
      });
    }
  },

  payroll: {
    getAll() { return Store.get(Store.KEYS.PAYROLL) || []; },
    getEmployees() { return this.getAll().filter(p => p.type === 'employee'); },
    getPayments() { return this.getAll().filter(p => p.type === 'payment'); },
    addEmployee(employee) {
      const payroll = this.getAll();
      const newId = payroll.length > 0 ? Math.max(...payroll.map(p => p.id)) + 1 : 1;
      payroll.push({ id: newId, type: 'employee', ...employee });
      Store.set(Store.KEYS.PAYROLL, payroll);
    },
    addPayment(payment) {
      Store._transact([Store.KEYS.PAYROLL, Store.KEYS.TRANSACTIONS], () => {
        const payroll = this.getAll();
        payroll.push({ id: Store._nextId('payroll'), type: 'payment', date: new Date().toISOString(), ...payment });
        Store.set(Store.KEYS.PAYROLL, payroll);
        Store.transactions.add({ type: 'expense', category: 'Nómina', amount: payment.amount, description: `Pago a ${payment.employeeName}` });
      });
    }
  },

  budgets: {
    getAll() { return Store.get(Store.KEYS.BUDGETS) || []; },
    add(budget) {
      const budgets = this.getAll();
      const newId = budgets.length > 0 ? Math.max(...budgets.map(b => b.id)) + 1 : 1;
      budgets.push({ id: newId, ...budget });
      Store.set(Store.KEYS.BUDGETS, budgets);
    },
    update(id, data) {
      const budgets = this.getAll();
      const index = budgets.findIndex(b => b.id === id);
      if (index !== -1) {
        budgets[index] = { ...budgets[index], ...data };
        Store.set(Store.KEYS.BUDGETS, budgets);
      }
    }
  },

  settings: {
    get() { return Store.get(Store.KEYS.SETTINGS) || {}; },
    update(data) {
      const settings = this.get();
      Store.set(Store.KEYS.SETTINGS, { ...settings, ...data });
    }
  },

  security: {
    get() { return Store.get(Store.KEYS.SECURITY) || Store.DEFAULTS.security; },
    update(data) {
      const security = this.get();
      Store.set(Store.KEYS.SECURITY, { ...security, ...data });
    },
    getLogs() { return Store.get(Store.KEYS.SECURITY_LOGS) || []; },
    addLog(event, type = 'general') {
      const logs = this.getLogs();
      logs.push({
        id: Date.now(),
        event,
        type,
        date: new Date().toISOString(),
        ip: '192.168.1.' + Math.floor(Math.random() * 255),
        device: Store.device.get() || 'desktop'
      });
      Store.set(Store.KEYS.SECURITY_LOGS, logs.slice(-500));
    },
    clearLogs() { Store.set(Store.KEYS.SECURITY_LOGS, []); },
    getBackups() { return Store.get(Store.KEYS.SECURITY_BACKUPS) || []; },
    addBackup(backup) {
      const backups = this.getBackups();
      backups.push(backup);
      Store.set(Store.KEYS.SECURITY_BACKUPS, backups.slice(-20));
    },
    deleteBackup(id) {
      Store.set(Store.KEYS.SECURITY_BACKUPS, this.getBackups().filter(b => b.id !== id));
    },
    getSessions() {
      return Store.get(Store.KEYS.SECURITY_SESSIONS) || [
        { id: '1', device: 'Chrome - Windows', ip: '192.168.1.100', lastActive: new Date().toISOString() }
      ];
    },
    removeSession(id) {
      Store.set(Store.KEYS.SECURITY_SESSIONS, this.getSessions().filter(s => s.id !== id));
    },
    closeAllSessions() { Store.set(Store.KEYS.SECURITY_SESSIONS, []); }
  }
};
