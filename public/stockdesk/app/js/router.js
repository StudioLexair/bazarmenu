/**
 * Router Module - Client-side Routing
 * Stock Desk Application — con bloqueo estricto de colaborador Studio Lexair
 */
const Router = {
  currentRoute: null,
  routes: {},

  publicRoutes: ['splash', 'landing', 'login', 'device-setup', 'licencia'],
  redirectAttempts: 0,

  DEFAULT_ROLES: [
    { id: 1, name: 'Administrador', permissions: ['all'], color: 'red' },
    { id: 2, name: 'Gerente', permissions: ['products', 'inventory', 'sales', 'sales.discount', 'reports', 'users', 'settings', 'finance', 'security', 'suppliers', 'notifications', 'dashboards'], color: 'purple' },
    { id: 3, name: 'Cajero', permissions: ['sales', 'reports'], color: 'blue' },
    { id: 4, name: 'Inventario', permissions: ['products.view', 'products.edit', 'inventory', 'reports'], color: 'green' }
  ],

  routePermissions: {
    dashboard: ['sales', 'reports', 'products.view', 'inventory', 'finance'],
    products: ['products.view', 'products'],
    inventory: ['inventory'],
    sales: ['sales'],
    reports: ['reports', 'sales'],
    finance: ['finance'],
    users: ['users'],
    settings: ['settings'],
    customization: ['settings'],
    security: ['security'],
    suppliers: ['suppliers'],
    notifications: ['notifications'],
    dashboards: ['dashboards'],
    catalog: ['all'],
    guide: []
  },

  getCurrentRolePermissions() {
    const user = Store.get(Store.KEYS.USER);
    if (!user?.role) return [];
    const saved = Store.get(Store.KEYS.ROLES);
    const allRoles = Array.isArray(saved) && saved.length > 0 ? saved : this.DEFAULT_ROLES;
    const role = allRoles.find(r => r.name === user.role);
    return role?.permissions || [];
  },

  canAccessRoute(path, userOverride = null) {
    if (this.publicRoutes.includes(path)) return true;
    const required = this.routePermissions[path];
    if (!required) return true;
    let perms;
    if (userOverride?.role) {
      const saved = Store.get(Store.KEYS.ROLES);
      const allRoles = Array.isArray(saved) && saved.length > 0 ? saved : this.DEFAULT_ROLES;
      perms = (allRoles.find(r => r.name === userOverride.role)?.permissions) || [];
    } else {
      perms = this.getCurrentRolePermissions();
    }
    return this.hasAnyPermission(perms, required);
  },

  register(path, handler) {
    this.routes[path] = handler;
  },

  // Expande permisos “viejos” para no romper roles existentes
  expandPermissions(perms = []) {
    const set = new Set(perms);

    if (set.has('products')) {
      set.add('products.view');
      set.add('products.create');
      set.add('products.edit');
      set.add('products.delete');
    }

    if (set.has('sales')) {
      set.add('sales.discount');
    }

    return Array.from(set);
  },

  hasAnyPermission(userPerms, required) {
    if (!required || required.length === 0) return true;
    const perms = this.expandPermissions(userPerms || []);
    if (perms.includes('all')) return true;
    return required.some(r => perms.includes(r));
  },

  navigate(path, params = {}, options = { push: true }) {
    // --- CANDADO GLOBAL DE COLABORADOR STUDIO LEXAIR ---
    if (path !== 'licencia' && (typeof App === 'undefined' || !App.hasVerifiedLicense())) {
      this.currentRoute = 'licencia';
      if (options.push) {
        window.history.replaceState({ path: 'licencia', params: {} }, '', '#licencia');
      }
      this.render('licencia', {});
      return;
    }

    // --- MIDDLEWARE DE SEGURIDAD (Global y Roles) ---
    if (!this.publicRoutes.includes(path)) {
      const user = Store.get(Store.KEYS.USER);

      // 1) Login
      if (!user || !user.loggedIn) {
        this.navigate('login', {}, { push: options.push });
        return;
      }

      // 2) RBAC unificado con Router.DEFAULT_ROLES
      const roleName = user.role;
      const permissions = this.getCurrentRolePermissions();

      if (this.routePermissions[path]) {
        const required = this.routePermissions[path];
        const ok = this.hasAnyPermission(permissions, required);

        if (!ok) {
          if (this.redirectAttempts < 1) {
            this.redirectAttempts++;
            Components.toast(`Acceso denegado: Rol ${roleName} sin permisos para "${path}".`, 'error', 4000);
            const safeRoute = (path !== 'sales' && this.canAccessRoute('sales', user)) ? 'sales' : 'dashboard';
            setTimeout(() => this.navigate(safeRoute, {}, { push: true }), 100);
          }
          return;
        }
      }

      this.redirectAttempts = 0;

      // 3) Seguridad de acceso (horario/IP) - si está presente
      if (typeof SecurityAccess !== 'undefined') {
        const access = SecurityAccess.checkAccess();
        if (!access.allowed) {
          Components.toast(` ${access.reason}`, 'error', 4000);
          if (this.currentRoute !== 'login') setTimeout(() => this.navigate('login', {}, { push: true }), 100);
          return;
        }
      }
    }

    if (this.routes[path]) {
      this.currentRoute = path;

      if (options.push) {
        window.history.pushState({ path, params }, '', `#${path}`);
      }

      this.render(path, params);
    } else {
      console.warn(`Ruta no encontrada: ${path}.`);
      const user = Store.get(Store.KEYS.USER);
      if (user && user.loggedIn) this.navigate('dashboard', {}, { push: options.push });
      else this.navigate('login', {}, { push: options.push });
    }
  },

  render(path, params = {}) {
    const app = document.getElementById('app');
    if (!this.routes[path]) return;

    app.innerHTML = '';
    const content = this.routes[path](params);

    if (typeof content === 'string') app.innerHTML = content;
    else if (content instanceof HTMLElement) app.appendChild(content);

    this.executeAfterRender(path);
  },

  afterRenderCallbacks: {},
  onAfterRender(path, callback) {
    this.afterRenderCallbacks[path] = callback;
  },
  executeAfterRender(path) {
    if (this.afterRenderCallbacks[path]) setTimeout(() => this.afterRenderCallbacks[path](), 0);
  },

  init() {
    window.addEventListener('popstate', (e) => {
      if (e.state && e.state.path) {
        this.navigate(e.state.path, e.state.params, { push: false });
      }
    });
  },

  getCurrentRoute() {
    return this.currentRoute;
  }
};
