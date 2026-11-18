/**
 * Layout Components - Sidebar and Main Layout
 * Stock Desk Application
 */
const LayoutComponents = {
  isMobile: () => window.innerWidth < 769,

  // Helpers RBAC (local, basado en roles guardados)
  _getRolePermissions(roleName) {
    let roles = Store.get(Store.KEYS.ROLES);
    if (!roles || roles.length === 0) {
      roles = [
        { name: 'Administrador', permissions: ['all'] },
        { name: 'Gerente', permissions: ['products', 'inventory', 'sales', 'reports', 'users', 'settings', 'finance', 'security', 'suppliers', 'notifications', 'dashboards'] },
        { name: 'Cajero', permissions: ['sales', 'reports', 'notifications'] },
        { name: 'Inventario', permissions: ['products.view', 'products.edit', 'inventory', 'reports'] }
      ];
    }
    const role = roles.find(r => r.name === roleName);
    return role?.permissions || [];
  },

  _expandPermissions(perms = []) {
    const set = new Set(perms);
    if (set.has('all')) return ['all'];

    // compat: products => CRUD completo + view
    if (set.has('products')) {
      set.add('products.view');
      set.add('products.create');
      set.add('products.edit');
      set.add('products.delete');
    }

    // compat: sales => descuento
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
    try {
      localStorage.removeItem(Store.KEYS.USER);
    } catch (_) {}
    Components.toast('Sesión cerrada', 'info');
    Router.navigate('landing');
  },

  sidebar(activeRoute = 'dashboard') {
    const device = Store.device.get();
    const isMobile = device === 'mobile' || device === 'tablet';

    const user = Store.get(Store.KEYS.USER);
    const roleName = user?.role || 'guest';
    const perms = this._expandPermissions(this._getRolePermissions(roleName));

    // Menú base + permisos por item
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
      { id: 'dashboards', icon: 'chart', label: 'Dashboards', perms: ['dashboards', 'reports', 'sales', 'finance', 'inventory'] },
      { id: 'catalog', icon: 'grid', label: 'Catálogo', perms: ['all'] }, // solo admin/gerente normalmente
      { id: 'guide', icon: 'brain', label: 'Guía', perms: [] } // visible para todos los logueados
    ];

    const links = linksAll.filter(l => this._hasAnyPermission(perms, l.perms));
    const syncInfo = (typeof StudioLexairCloud !== 'undefined' && StudioLexairCloud.getSyncBadgeInfo)
      ? StudioLexairCloud.getSyncBadgeInfo()
      : { label: 'Nube activa', title: 'Sincronizar con Studio Lexair', state: 'idle' };

    return `
<header class="mobile-topbar fixed top-0 left-0 right-0 bg-white border-b border-slate-200 z-40 px-4 py-3 flex items-center justify-between gap-2">
  <button onclick="LayoutComponents.toggleMobileMenu()" class="p-2 rounded-lg hover:bg-slate-100">
    ${Components.icons.menu}
  </button>
  <h1 class="text-lg font-bold gradient-text">Stock Desk</h1>
  <button type="button" onclick="StudioLexairCloud && StudioLexairCloud.manualSyncNow({ silent: false })"
          data-sd-sync-pill data-sync-state="${syncInfo.state}" title="${syncInfo.title}"
          class="px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 border border-orange-200 text-[11px] font-semibold truncate max-w-[140px]">
    ${syncInfo.label}
  </button>
</header>

<div id="mobile-menu" class="mobile-menu fixed inset-0 z-50 bg-white">
  <div class="flex items-center justify-between p-4 border-b border-slate-100">
    <h1 class="text-xl font-bold gradient-text">Stock Desk</h1>
    <button onclick="LayoutComponents.toggleMobileMenu()" class="p-2 rounded-lg hover:bg-slate-100">
      ${Components.icons.close}
    </button>
  </div>

  <nav class="p-4 flex-1 overflow-y-auto max-h-[calc(100vh-180px)]">
    <ul class="space-y-2">
      ${links.map(link => `
        <li>
          <a href="#" onclick="LayoutComponents.toggleMobileMenu(); Router.navigate('${link.id}'); return false;"
            class="sidebar-link flex items-center gap-3 px-4 py-3 rounded-lg text-slate-600 hover:bg-orange-50 hover:text-orange-600 transition ${activeRoute === link.id ? 'active' : ''}">
            <span class="sidebar-icon">${Components.icons[link.icon]}</span>
            <span class="font-medium">${link.label}</span>
          </a>
        </li>
      `).join('')}
    </ul>
  </nav>

  <div class="absolute bottom-0 left-0 right-0 p-4 border-t border-slate-100 space-y-1">
    <a href="/stockdesk/panel" target="_top"
      class="flex items-center gap-3 px-4 py-2.5 rounded-lg text-orange-700 bg-orange-50 hover:bg-orange-100 transition w-full">
      ${Components.icons.chart}
      <span class="font-medium">Dashboard StockDesk</span>
    </a>
    <a href="/configuracion" target="_top"
      class="flex items-center gap-3 px-4 py-2.5 rounded-lg text-slate-600 hover:bg-orange-50 hover:text-orange-600 transition w-full">
      ${Components.icons.settings}
      <span class="font-medium">Controles y Plataforma</span>
    </a>
    <button onclick="LayoutComponents.logout()"
      class="flex items-center gap-3 px-4 py-3 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition w-full">
      ${Components.icons.logout}
      <span class="font-medium">Salir</span>
    </button>
  </div>
</div>

<aside class="sidebar-desktop w-16 hover:w-52 bg-white border-r border-slate-200 h-screen fixed left-0 top-0 flex flex-col transition-all duration-300 group z-30 overflow-hidden">
  <div class="p-4 border-b border-slate-100 flex items-center gap-3 min-w-max">
    <div class="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center flex-shrink-0">
      ${Components.icons.package.replace('w-5 h-5', 'w-5 h-5 text-white')}
    </div>
    <span class="text-lg font-bold gradient-text opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">Stock Desk</span>
  </div>

  <nav class="flex-1 p-2 overflow-y-auto">
    <ul class="space-y-1">
      ${links.map(link => `
        <li>
          <a href="#" onclick="Router.navigate('${link.id}'); return false;"
            class="sidebar-link flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-600 hover:bg-orange-50 hover:text-orange-600 transition ${activeRoute === link.id ? 'active' : ''}"
            title="${link.label}">
            <span class="sidebar-icon flex-shrink-0">${Components.icons[link.icon]}</span>
            <span class="font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">${link.label}</span>
          </a>
        </li>
      `).join('')}
    </ul>
  </nav>

  <div class="p-2 border-t border-slate-100 space-y-1">
    <button type="button" onclick="StudioLexairCloud && StudioLexairCloud.manualSyncNow({ silent: false })"
      class="flex items-center gap-3 px-3 py-2 rounded-lg text-orange-700 bg-orange-50 hover:bg-orange-100 transition w-full text-left"
      title="${syncInfo.title}">
      <span class="flex-shrink-0 w-5 h-5 flex items-center justify-center font-bold text-xs">↻</span>
      <span data-sd-sync-pill data-sync-state="${syncInfo.state}" class="font-semibold text-xs opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap truncate">${syncInfo.label}</span>
    </button>
    <a href="/stockdesk/panel" target="_top"
      class="flex items-center gap-3 px-3 py-2 rounded-lg text-slate-600 hover:bg-orange-50 hover:text-orange-600 transition w-full"
      title="Dashboard Administrativo StockDesk (Árbol y Tokens)">
      ${Components.icons.chart}
      <span class="font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">Dashboard</span>
    </a>
    <a href="/configuracion" target="_top"
      class="flex items-center gap-3 px-3 py-2 rounded-lg text-slate-600 hover:bg-orange-50 hover:text-orange-600 transition w-full"
      title="Configuración de controles y plataforma">
      ${Components.icons.settings}
      <span class="font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">Controles</span>
    </a>
    <button onclick="LayoutComponents.logout()"
      class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition w-full"
      title="Salir">
      ${Components.icons.logout}
      <span class="font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">Salir</span>
    </button>
  </div>
</aside>
`;
  },

  layout(content, activeRoute) {
    const device = Store.device.get();
    const isMobile = device === 'mobile' || device === 'tablet';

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

  // Barra inferior fija en móvil: las cuatro rutas de trabajo diario a un
  // pulgar de distancia, más el acceso al cajón con el resto de secciones.
  bottomNav(activeRoute) {
    const user = Store.get(Store.KEYS.USER);
    const perms = this._expandPermissions(this._getRolePermissions(user?.role || 'guest'));
    const tabs = [
      { id: 'dashboard', icon: 'home',  label: 'Inicio',   perms: ['sales','reports','products.view','inventory','finance'] },
      { id: 'sales',     icon: 'cart',  label: 'Ventas',   perms: ['sales'] },
      { id: 'products',  icon: 'package', label: 'Productos', perms: ['products.view','products'] },
      { id: 'reports',   icon: 'chart', label: 'Reportes', perms: ['reports','sales'] }
    ].filter(tl => this._hasAnyPermission(perms, tl.perms));
    const items = tabs.map(tl => `
      <a href="#" onclick="Router.navigate('${tl.id}'); return false;" class="${activeRoute === tl.id ? 'activo' : ''}">
        ${Components.icons[tl.icon]}<span>${tl.label}</span>
      </a>`).join('');
    return `
<nav class="bottom-nav" aria-label="Navegación principal">
  ${items}
  <button type="button" onclick="LayoutComponents.toggleMobileMenu()">
    ${Components.icons.menu}<span>Menú</span>
  </button>
</nav>`;
  },

  toggleMobileMenu() {
    const menu = document.getElementById('mobile-menu');
    if (menu) menu.classList.toggle('open');
  }
};
