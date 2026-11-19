/**
 * Layout Components - Botón Hamburguesa con Panel Deslizante + Modal Local de Configuración y Controles
 * Stock Desk Application
 */
const LayoutComponents = {
  CONTROL_STORAGE_KEY: 'stockdesk_pos_controls_v1',
  _capturingControlId: null,
  _modalOpen: false,
  _modalTab: 'controls',

  DEFAULT_CONTROLS: [
    { id: 'pos.controls', group: 'Configuración StockDesk', label: 'Abrir Configuración y Controles', desc: 'Muestra los ajustes y atajos de StockDesk dentro de este modal.', defaultKey: 'Alt+M', action: () => LayoutComponents.openControlsModal('controls') },
    { id: 'pos.drawer', group: 'Navegación', label: 'Abrir / cerrar panel menú', desc: 'Despliega u oculta el menú lateral de navegación.', defaultKey: 'Alt+B', action: () => LayoutComponents.toggleDrawer() },
    { id: 'pos.sync', group: 'Sincronización', label: 'Sincronizar Madre ↔ Cajas', desc: 'Actualiza el catálogo y ventas pendientes en la nube.', defaultKey: 'Alt+Y', action: () => typeof StudioLexairCloud !== 'undefined' && StudioLexairCloud.manualSyncNow({ silent: false }) },
    { id: 'pos.dashboard', route: 'dashboard', group: 'Secciones POS', label: 'Ir a Inicio / Resumen', desc: 'Vista general de ventas del día y stock bajo.', defaultKey: 'Alt+R', action: () => Router.navigate('dashboard') },
    { id: 'pos.sales', route: 'sales', group: 'Secciones POS', label: 'Ir a Ventas / Caja', desc: 'Punto de venta rápido y emisión de tickets.', defaultKey: 'Alt+C', action: () => Router.navigate('sales') },
    { id: 'pos.products', route: 'products', group: 'Secciones POS', label: 'Ir a Productos', desc: 'Catálogo, precios y códigos de producto.', defaultKey: 'Alt+P', action: () => Router.navigate('products') },
    { id: 'pos.inventory', route: 'inventory', group: 'Secciones POS', label: 'Ir a Inventario', desc: 'Existencias, almacenes y movimientos Kardex.', defaultKey: 'Alt+I', action: () => Router.navigate('inventory') },
    { id: 'pos.reports', route: 'reports', group: 'Secciones POS', label: 'Ir a Reportes', desc: 'Métricas de ventas, balance y cierres.', defaultKey: 'Alt+O', action: () => Router.navigate('reports') },
    { id: 'pos.settings', route: 'settings', group: 'Secciones POS', label: 'Ir a Ajustes completos', desc: 'Moneda, IA, retención de historial y respaldos.', defaultKey: 'Alt+S', action: () => Router.navigate('settings') },
  ],

  isMobile: () => window.innerWidth < 769,

  _loadControlOverrides() {
    try {
      const raw = localStorage.getItem(this.CONTROL_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
      return {};
    }
  },

  _saveControlOverrides(map) {
    try {
      localStorage.setItem(this.CONTROL_STORAGE_KEY, JSON.stringify(map));
    } catch (_) {}
  },

  _normalizeCombo(combo) {
    if (!combo) return '';
    const parts = String(combo).split('+').map(p => p.trim()).filter(Boolean);
    let ctrl = false, alt = false, shift = false, main = '';
    for (const part of parts) {
      const low = part.toLowerCase();
      if (low === 'ctrl' || low === 'control' || low === 'cmd' || low === 'meta') ctrl = true;
      else if (low === 'alt' || low === 'option') alt = true;
      else if (low === 'shift') shift = true;
      else if (/^[a-z0-9]$/i.test(part)) main = part.toUpperCase();
      else if (/^f([2-9]|10)$/i.test(part)) main = part.toUpperCase();
    }
    if (!main) return '';
    const mods = [];
    if (ctrl) mods.push('Ctrl');
    if (alt) mods.push('Alt');
    if (shift) mods.push('Shift');
    if (!mods.length && !/^F([2-9]|10)$/.test(main)) return '';
    return [...mods, main].join('+');
  },

  _eventToCombo(e) {
    let main = '';
    const code = e.code || '';
    const k = (e.key || '').trim();
    if (/^Digit[0-9]$/.test(code)) main = code.slice(5);
    else if (/^Key[A-Z]$/.test(code)) main = code.slice(3);
    else if (/^[a-z0-9]$/i.test(k)) main = k.toUpperCase();
    else if (/^F([2-9]|10)$/i.test(k)) main = k.toUpperCase();
    if (!main) return '';
    const mods = [];
    if (e.ctrlKey || e.metaKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    const raw = [...mods, main].join('+');
    const forbidden = new Set(['F12', 'Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+A', 'Ctrl+S', 'Ctrl+U', 'Ctrl+R', 'Ctrl+W', 'Ctrl+T', 'Ctrl+N', 'Ctrl+P']);
    const norm = this._normalizeCombo(raw);
    if (!norm || forbidden.has(norm)) return '';
    return norm;
  },

  _canAccessRoute(route) {
    if (!route) return true;
    if (typeof Router !== 'undefined' && typeof Router.canAccessRoute === 'function') {
      return Router.canAccessRoute(route);
    }
    return true;
  },

  getResolvedControls() {
    const overrides = this._loadControlOverrides();
    const used = new Set();
    const assigned = {};
    const accessible = this.DEFAULT_CONTROLS.filter(c => this._canAccessRoute(c.route));
    for (const c of accessible) {
      const custom = this._normalizeCombo(overrides[c.id]);
      if (custom && !used.has(custom)) {
        assigned[c.id] = custom;
        used.add(custom);
      }
    }
    return accessible.map(c => {
      if (assigned[c.id]) {
        return { ...c, keyCombo: assigned[c.id], isCustom: assigned[c.id] !== c.defaultKey };
      }
      const keyCombo = !used.has(c.defaultKey) ? c.defaultKey : '';
      if (keyCombo) used.add(keyCombo);
      return { ...c, keyCombo, isCustom: false };
    });
  },

  handleKeydown(e) {
    if (this._capturingControlId) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        this._capturingControlId = null;
        this._renderControlsModalBody('Cambio cancelado.');
        return;
      }
      const combo = this._eventToCombo(e);
      if (!combo) {
        this._renderControlsModalBody('Usa Alt + letra/número (ej. Alt+Q) o tecla de función F2–F10.');
        return;
      }
      const overrides = this._loadControlOverrides();
      for (const id of Object.keys(overrides)) {
        if (overrides[id] === combo && id !== this._capturingControlId) delete overrides[id];
      }
      overrides[this._capturingControlId] = combo;
      this._saveControlOverrides(overrides);
      this._capturingControlId = null;
      this._renderControlsModalBody(`Control actualizado a ${combo}.`);
      return;
    }

    if (e.key === 'Escape') {
      const drawer = document.getElementById('sd-pos-drawer');
      if (drawer && drawer.classList.contains('is-open')) {
        this.closeDrawer();
        return;
      }
      if (this._modalOpen) {
        this.closeControlsModal();
        return;
      }
    }

    const target = e.target;
    const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable)) return;
    if (typeof App !== 'undefined' && !App.hasVerifiedLicense()) return;

    const combo = this._eventToCombo(e);
    if (!combo) return;
    const hit = this.getResolvedControls().find(c => c.keyCombo === combo);
    if (hit && typeof hit.action === 'function') {
      e.preventDefault();
      hit.action();
    }
  },

  // Helpers RBAC (siempre sincronizados con Router.DEFAULT_ROLES)
  _getRolePermissions(roleName) {
    const saved = Store.get(Store.KEYS.ROLES);
    const roles = Array.isArray(saved) && saved.length > 0
      ? saved
      : (typeof Router !== 'undefined' && Array.isArray(Router.DEFAULT_ROLES)
          ? Router.DEFAULT_ROLES
          : [
              { name: 'Administrador', permissions: ['all'] },
              { name: 'Gerente', permissions: ['products', 'inventory', 'sales', 'reports', 'users', 'settings', 'finance', 'security', 'suppliers', 'notifications', 'dashboards'] },
              { name: 'Cajero', permissions: ['sales', 'reports'] },
              { name: 'Inventario', permissions: ['products.view', 'products.edit', 'inventory', 'reports'] }
            ]);
    const role = roles.find(r => r.name === roleName);
    return role?.permissions || [];
  },

  _expandPermissions(perms = []) {
    const set = new Set(perms);
    if (set.has('all')) return ['all'];
    if (set.has('products')) {
      set.add('products.view');
      set.add('products.create');
      set.add('products.edit');
      set.add('products.delete');
    }
    if (set.has('sales')) set.add('sales.discount');
    return Array.from(set);
  },

  _hasAnyPermission(userPerms, required = []) {
    const perms = this._expandPermissions(userPerms || []);
    if (perms.includes('all')) return true;
    if (!required || required.length === 0) return true;
    return required.some(r => perms.includes(r));
  },

  logout() {
    let prevUser = null;
    try {
      prevUser = Store.get(Store.KEYS.USER);
      localStorage.removeItem(Store.KEYS.USER);
    } catch (_) {}
    Components.toast('Sesión cerrada', 'info');
    if (prevUser && prevUser.remoteStaff) {
      try { localStorage.removeItem('stockdesk_staff_auth'); } catch (_) {}
      if (typeof LicenciaPage !== 'undefined') LicenciaPage.mode = 'staff';
      Router.navigate('licencia');
      return;
    }
    Router.navigate('login');
  },

  _getLinksForCurrentUser() {
    const linksAll = [
      { id: 'dashboard', icon: 'home', label: 'Inicio', perms: ['sales', 'reports', 'products.view', 'inventory', 'finance'] },
      { id: 'sales', icon: 'cart', label: 'Ventas', perms: ['sales'] },
      { id: 'reports', icon: 'chart', label: 'Reportes', perms: ['reports', 'sales'] },
      { id: 'products', icon: 'package', label: 'Productos', perms: ['products.view', 'products'] },
      { id: 'inventory', icon: 'warehouse', label: 'Inventario', perms: ['inventory'] },
      { id: 'suppliers', icon: 'users', label: 'Proveedores', perms: ['suppliers'] },
      { id: 'finance', icon: 'dollar', label: 'Finanzas', perms: ['finance'] },
      { id: 'users', icon: 'users', label: 'Usuarios', perms: ['users'] },
      { id: 'notifications', icon: 'info', label: 'Notificaciones', perms: ['notifications'] },
      { id: 'customization', icon: 'star', label: 'Personalización', perms: ['settings'] },
      { id: 'security', icon: 'lock', label: 'Seguridad', perms: ['security'] },
      { id: 'settings', icon: 'settings', label: 'Ajustes', perms: ['settings'] },
      { id: 'dashboards', icon: 'chart', label: 'Dashboards', perms: ['dashboards'] },
      { id: 'catalog', icon: 'grid', label: 'Catálogo', perms: ['all'] },
      { id: 'guide', icon: 'brain', label: 'Guía', perms: [] }
    ];
    return linksAll.filter(l => this._canAccessRoute(l.id));
  },

  sidebar(activeRoute = 'dashboard') {
    const links = this._getLinksForCurrentUser();
    const activeItem = links.find(l => l.id === activeRoute);
    const canAdminPanel = this._canAccessRoute('settings') || this._canAccessRoute('users');
    const syncInfo = (typeof StudioLexairCloud !== 'undefined' && StudioLexairCloud.getSyncBadgeInfo)
      ? StudioLexairCloud.getSyncBadgeInfo()
      : { label: 'Nube activa', title: 'Sincronizar con Studio Lexair', state: 'idle' };

    return `
<header class="sd-pos-topbar">
  <div class="flex items-center gap-3 min-w-0">
    <button type="button" id="sd-pos-burger" class="sd-pos-burger"
            aria-label="Abrir panel de navegación" aria-expanded="false" aria-controls="sd-pos-drawer"
            title="Menú de StockDesk (Alt+B)"
            onclick="LayoutComponents.toggleDrawer()">
      ${Components.icons.menu}
    </button>
    <div class="flex items-center gap-2.5 min-w-0">
      <img src="/stockdesk/assets/icon-192.png" alt="Stock Desk" class="w-8 h-8 rounded-lg flex-shrink-0 shadow-sm object-cover">
      <div class="min-w-0 leading-tight">
        <span class="text-base md:text-lg font-bold gradient-text block truncate">Stock Desk</span>
        ${activeItem ? `<span class="text-[11px] text-slate-500 font-medium hidden sm:block truncate">${activeItem.label}</span>` : ''}
      </div>
    </div>
  </div>

  <div class="flex items-center gap-2">
    <button type="button" onclick="StudioLexairCloud && StudioLexairCloud.manualSyncNow({ silent: false })"
            data-sd-sync-pill data-sync-state="${syncInfo.state}" title="${syncInfo.title}"
            class="px-2.5 py-1.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200 text-[11px] font-semibold truncate max-w-[155px] hover:bg-orange-100 transition">
      ${syncInfo.label}
    </button>
    <button type="button" onclick="LayoutComponents.openControlsModal('controls')"
            title="Configuración y Controles locales de StockDesk (Alt+M)"
            class="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-orange-50 hover:border-orange-300 text-slate-700 text-xs font-semibold transition">
      ${Components.icons.settings.replace('w-5 h-5', 'w-4 h-4 text-orange-500')}
      <span>Controles</span>
    </button>
    ${canAdminPanel ? `
    <a href="/stockdesk/panel" target="_top"
       class="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
       title="Abrir Dashboard Administrativo StockDesk (Árbol y Tokens)">
      ${Components.icons.chart.replace('w-5 h-5', 'w-4 h-4')}
      <span>Dashboard</span>
    </a>` : ''}
  </div>
</header>

<div id="sd-pos-backdrop" class="sd-pos-backdrop" onclick="LayoutComponents.closeDrawer()" aria-hidden="true"></div>

<aside id="sd-pos-drawer" class="sd-pos-drawer" aria-label="Menú principal de StockDesk" aria-hidden="true">
  <div class="flex items-center justify-between px-4 py-3.5 border-b border-slate-100">
    <div class="flex items-center gap-2.5">
      <img src="/stockdesk/assets/icon-192.png" alt="Stock Desk" class="w-8 h-8 rounded-lg flex-shrink-0 object-cover">
      <div>
        <h2 class="text-base font-bold gradient-text leading-tight">Stock Desk</h2>
        <p class="text-[11px] text-slate-400 font-medium">Panel de navegación</p>
      </div>
    </div>
    <button type="button" onclick="LayoutComponents.closeDrawer()" aria-label="Cerrar panel de navegación"
            class="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition">
      ${Components.icons.close}
    </button>
  </div>

  <nav class="p-3 flex-1 overflow-y-auto">
    <ul class="space-y-1">
      ${links.map(link => `
        <li>
          <a href="#" onclick="LayoutComponents.closeDrawer(); Router.navigate('${link.id}'); return false;"
            class="sidebar-link flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-600 hover:bg-orange-50 hover:text-orange-600 transition ${activeRoute === link.id ? 'active font-semibold text-orange-700' : ''}">
            <span class="sidebar-icon flex-shrink-0">${Components.icons[link.icon]}</span>
            <span class="font-medium text-sm">${link.label}</span>
          </a>
        </li>
      `).join('')}
    </ul>
  </nav>

  <div class="p-3 border-t border-slate-100 space-y-1.5 bg-slate-50/70">
    <button type="button" onclick="StudioLexairCloud && StudioLexairCloud.manualSyncNow({ silent: false })"
      class="flex items-center gap-3 px-3.5 py-2 rounded-xl text-orange-700 bg-orange-50 hover:bg-orange-100 transition w-full text-left text-xs font-semibold">
      <span class="w-5 h-5 flex items-center justify-center font-bold">↻</span>
      <span data-sd-sync-pill data-sync-state="${syncInfo.state}" class="truncate">${syncInfo.label}</span>
    </button>
    ${canAdminPanel ? `
    <a href="/stockdesk/panel" target="_top"
      class="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-700 hover:bg-orange-50 hover:text-orange-600 transition w-full text-sm font-medium">
      ${Components.icons.chart}
      <span>Dashboard Administrativo</span>
    </a>` : ''}
    <button type="button" onclick="LayoutComponents.closeDrawer(); LayoutComponents.openControlsModal('controls')"
      class="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-700 bg-white border border-slate-200 hover:bg-orange-50 hover:border-orange-300 hover:text-orange-700 transition w-full text-left text-sm font-semibold">
      ${Components.icons.settings}
      <span>Configuración y Controles</span>
    </button>
    <button type="button" onclick="LayoutComponents.logout()"
      class="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-600 transition w-full text-left text-sm font-medium">
      ${Components.icons.logout}
      <span>Salir</span>
    </button>
  </div>
</aside>
`;
  },

  layout(content, activeRoute) {
    return `
<div class="min-h-screen bg-slate-50">
  ${this.sidebar(activeRoute)}
  <main class="app-main bg-slate-50">
    ${content}
  </main>
  ${this.bottomNav(activeRoute)}
</div>
`;
  },

  bottomNav(activeRoute) {
    const user = Store.get(Store.KEYS.USER);
    const perms = this._expandPermissions(this._getRolePermissions(user?.role || 'guest'));
    const tabs = [
      { id: 'dashboard', icon: 'home', label: 'Inicio', perms: ['sales', 'reports', 'products.view', 'inventory', 'finance'] },
      { id: 'sales', icon: 'cart', label: 'Ventas', perms: ['sales'] },
      { id: 'products', icon: 'package', label: 'Productos', perms: ['products.view', 'products'] },
      { id: 'reports', icon: 'chart', label: 'Reportes', perms: ['reports', 'sales'] }
    ].filter(tl => this._hasAnyPermission(perms, tl.perms));
    const items = tabs.map(tl => `
      <a href="#" onclick="Router.navigate('${tl.id}'); return false;" class="${activeRoute === tl.id ? 'activo' : ''}">
        ${Components.icons[tl.icon]}<span>${tl.label}</span>
      </a>`).join('');
    return `
<nav class="bottom-nav" aria-label="Navegación principal">
  ${items}
  <button type="button" onclick="LayoutComponents.toggleDrawer()">
    ${Components.icons.menu}<span>Menú</span>
  </button>
</nav>`;
  },

  openDrawer() {
    const drawer = document.getElementById('sd-pos-drawer');
    const backdrop = document.getElementById('sd-pos-backdrop');
    const burger = document.getElementById('sd-pos-burger');
    if (drawer) {
      drawer.classList.add('is-open');
      drawer.setAttribute('aria-hidden', 'false');
    }
    if (backdrop) backdrop.classList.add('is-open');
    if (burger) burger.setAttribute('aria-expanded', 'true');
  },

  closeDrawer() {
    const drawer = document.getElementById('sd-pos-drawer');
    const backdrop = document.getElementById('sd-pos-backdrop');
    const burger = document.getElementById('sd-pos-burger');
    if (drawer) {
      drawer.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
    }
    if (backdrop) backdrop.classList.remove('is-open');
    if (burger) burger.setAttribute('aria-expanded', 'false');
  },

  toggleDrawer() {
    const drawer = document.getElementById('sd-pos-drawer');
    if (drawer && drawer.classList.contains('is-open')) this.closeDrawer();
    else this.openDrawer();
  },

  toggleMobileMenu() {
    this.toggleDrawer();
  },

  openControlsModal(initialTab = 'controls') {
    this._modalTab = initialTab === 'settings' ? 'settings' : 'controls';
    this._capturingControlId = null;
    this._modalOpen = true;
    const container = document.getElementById('modal-container');
    if (!container) return;
    container.innerHTML = `
      <div id="sd-controls-modal" role="dialog" aria-modal="true" aria-label="Configuración y controles de StockDesk"
           class="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop animate-fade-in"
           onclick="if (event.target === this) LayoutComponents.closeControlsModal()">
        <div class="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden animate-scale-in"
             onclick="event.stopPropagation()">
          <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="w-8 h-8 rounded-lg bg-orange-500 text-white flex items-center justify-center">
                ${Components.icons.settings.replace('w-5 h-5', 'w-4 h-4')}
              </span>
              <div>
                <h2 class="text-base md:text-lg font-bold text-slate-900">Configuración y Controles · StockDesk</h2>
                <p class="text-xs text-slate-500">Ajustes propios del punto de venta sin salir de tu sesión</p>
              </div>
            </div>
            <button type="button" onclick="LayoutComponents.closeControlsModal()" aria-label="Cerrar modal"
                    class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition">
              ✕ Esc
            </button>
          </div>
          <div class="px-5 pt-3 flex gap-2 border-b border-slate-100 bg-slate-50/70" role="tablist">
            <button type="button" id="sd-tab-btn-controls" role="tab"
                    onclick="LayoutComponents.switchModalTab('controls')"
                    class="px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition">
              Controles y atajos
            </button>
            <button type="button" id="sd-tab-btn-settings" role="tab"
                    onclick="LayoutComponents.switchModalTab('settings')"
                    class="px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition">
              Apariencia y POS
            </button>
          </div>
          <div id="sd-controls-modal-body" class="p-5 overflow-y-auto flex-1 space-y-4"></div>
        </div>
      </div>
    `;
    this._renderControlsModalBody();
  },

  closeControlsModal() {
    this._modalOpen = false;
    this._capturingControlId = null;
    const modal = document.getElementById('sd-controls-modal');
    if (modal) modal.remove();
  },

  switchModalTab(tab) {
    this._modalTab = tab === 'settings' ? 'settings' : 'controls';
    this._capturingControlId = null;
    this._renderControlsModalBody();
  },

  startCaptureControl(id) {
    this._capturingControlId = this._capturingControlId === id ? null : id;
    this._renderControlsModalBody(this._capturingControlId ? 'Pulsa la nueva combinación (Esc para cancelar)…' : null);
  },

  resetAllControls() {
    try { localStorage.removeItem(this.CONTROL_STORAGE_KEY); } catch (_) {}
    this._capturingControlId = null;
    this._renderControlsModalBody('Controles restablecidos a su configuración original.');
  },

  setThemeColor(themeId) {
    const themes = {
      orange: { primary: '#f97316', secondary: '#ea580c' },
      blue: { primary: '#3b82f6', secondary: '#2563eb' },
      green: { primary: '#22c55e', secondary: '#16a34a' },
      purple: { primary: '#a855f7', secondary: '#9333ea' },
      red: { primary: '#ef4444', secondary: '#dc2626' },
      teal: { primary: '#14b8a6', secondary: '#0d9488' }
    };
    const chosen = themes[themeId] || themes.orange;
    Store.set('stockdesk_theme', themeId);
    document.documentElement.style.setProperty('--color-primary', chosen.primary);
    document.documentElement.style.setProperty('--color-secondary', chosen.secondary);
    Components.toast('Color de StockDesk actualizado', 'success');
    this._renderControlsModalBody('Color guardado en StockDesk.');
  },

  _renderControlsModalBody(feedback = null) {
    const body = document.getElementById('sd-controls-modal-body');
    const tabControls = document.getElementById('sd-tab-btn-controls');
    const tabSettings = document.getElementById('sd-tab-btn-settings');
    if (!body) return;

    const isControls = this._modalTab === 'controls';
    if (tabControls) {
      tabControls.className = isControls
        ? 'px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 border-orange-500 text-orange-600 bg-white'
        : 'px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 border-transparent text-slate-500 hover:text-slate-800';
      tabControls.setAttribute('aria-selected', String(isControls));
    }
    if (tabSettings) {
      tabSettings.className = !isControls
        ? 'px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 border-orange-500 text-orange-600 bg-white'
        : 'px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 border-transparent text-slate-500 hover:text-slate-800';
      tabSettings.setAttribute('aria-selected', String(!isControls));
    }

    const alertHtml = feedback
      ? `<div class="px-3.5 py-2.5 rounded-xl bg-orange-50 border border-orange-200 text-orange-800 text-xs font-semibold">${esc(feedback)}</div>`
      : '';

    if (isControls) {
      const resolved = this.getResolvedControls();
      const groups = new Map();
      for (const c of resolved) {
        const list = groups.get(c.group) || [];
        list.push(c);
        groups.set(c.group, list);
      }

      let groupsHtml = '';
      groups.forEach((list, groupName) => {
        groupsHtml += `
          <div>
            <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">${esc(groupName)}</p>
            <div class="space-y-2">
              ${list.map(ctrl => {
                const capturing = this._capturingControlId === ctrl.id;
                return `
                  <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border ${capturing ? 'border-orange-500 bg-orange-50' : 'border-slate-200 bg-slate-50/50'}">
                    <div class="min-w-0">
                      <p class="text-sm font-semibold text-slate-900">${esc(ctrl.label)}</p>
                      <p class="text-xs text-slate-500">${esc(ctrl.desc)}</p>
                    </div>
                    <div class="flex items-center gap-2">
                      <kbd class="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-xs font-mono font-semibold text-slate-700">
                        ${capturing ? 'Pulsa tecla…' : esc(ctrl.keyCombo || 'Sin asignar')}
                      </kbd>
                      <button type="button" onclick="LayoutComponents.runControlById('${ctrl.id}')"
                              class="px-2.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition">
                        Ejecutar
                      </button>
                      <button type="button" onclick="LayoutComponents.startCaptureControl('${ctrl.id}')"
                              class="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition">
                        ${capturing ? 'Cancelar' : 'Cambiar'}
                      </button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      });

      body.innerHTML = `
        ${alertHtml}
        <div class="flex items-center justify-between gap-2">
          <p class="text-xs text-slate-500">Todos los atajos funcionan dentro de StockDesk POS y se guardan localmente.</p>
          <button type="button" onclick="LayoutComponents.resetAllControls()"
                  class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition">
            Restablecer todos
          </button>
        </div>
        ${groupsHtml}
      `;
    } else {
      const currentTheme = Store.get('stockdesk_theme') || 'orange';
      const currentDevice = Store.device.get() || 'desktop';
      const swatches = [
        { id: 'orange', label: 'Naranja', hex: '#f97316' },
        { id: 'blue', label: 'Azul', hex: '#3b82f6' },
        { id: 'green', label: 'Verde', hex: '#22c55e' },
        { id: 'purple', label: 'Morado', hex: '#a855f7' },
        { id: 'red', label: 'Rojo', hex: '#ef4444' },
        { id: 'teal', label: 'Turquesa', hex: '#14b8a6' },
      ];
      body.innerHTML = `
        ${alertHtml}
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Color de tu StockDesk</p>
          <div class="grid grid-cols-3 sm:grid-cols-6 gap-2">
            ${swatches.map(sw => `
              <button type="button" onclick="LayoutComponents.setThemeColor('${sw.id}')"
                      class="p-2.5 rounded-xl border ${currentTheme === sw.id ? 'border-orange-500 ring-2 ring-orange-200 bg-orange-50' : 'border-slate-200 bg-white hover:bg-slate-50'} text-center transition">
                <span class="block w-6 h-6 rounded-full mx-auto mb-1" style="background:${sw.hex}"></span>
                <span class="text-[11px] font-semibold text-slate-700">${sw.label}</span>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="text-sm font-semibold text-slate-900">Dispositivo del POS</p>
            <p class="text-xs text-slate-500">El menú hamburguesa se adapta a PC, tablet y móvil.</p>
          </div>
          <select onchange="Store.device.set(this.value); Components.toast('Dispositivo actualizado', 'success');"
                  class="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700">
            <option value="desktop" ${currentDevice === 'desktop' ? 'selected' : ''}>Escritorio</option>
            <option value="tablet" ${currentDevice === 'tablet' ? 'selected' : ''}>Tablet</option>
            <option value="mobile" ${currentDevice === 'mobile' ? 'selected' : ''}>Móvil</option>
          </select>
        </div>
        ${this._canAccessRoute('settings') ? `
        <div class="flex flex-wrap gap-2">
          <button type="button" onclick="LayoutComponents.closeControlsModal(); Router.navigate('settings');"
                  class="px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition">
            Ir a Ajustes completos del POS
          </button>
          <button type="button" onclick="LayoutComponents.closeControlsModal(); Router.navigate('customization');"
                  class="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition">
            Personalización y Tickets
          </button>
        </div>` : ''}
      `;
    }
  },

  runControlById(id) {
    const hit = this.getResolvedControls().find(c => c.id === id);
    if (!hit) return;
    if (hit.id !== 'pos.controls') this.closeControlsModal();
    hit.action();
  }
};
