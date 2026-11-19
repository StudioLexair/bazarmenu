/**
 * Login Page - Admin + Cajero con contraseña (cliente)
 */
const LoginPage = {
  state: {
    view: 'selection', // 'selection', 'admin-login', 'admin-register', 'cashier-select'
    selectedCashier: null
  },

  init() {
    this.render();
  },

  render() {
    const app = document.getElementById('app');
    app.innerHTML = `
<div class="min-h-screen bg-slate-900 flex items-center justify-center p-4 md:p-6">
  <div class="w-full max-w-5xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col md:flex-row min-h-[600px] animate-scale-in">
    <!-- Left Panel -->
    <div class="md:w-5/12 bg-gradient-to-br from-slate-800 to-slate-900 p-8 flex flex-col justify-between text-white relative overflow-hidden">
      <div class="absolute top-0 right-0 w-64 h-64 bg-orange-500 rounded-full blur-3xl opacity-10 -translate-y-1/2 translate-x-1/2"></div>
      <div class="absolute bottom-0 left-0 w-64 h-64 bg-blue-500 rounded-full blur-3xl opacity-10 translate-y-1/2 -translate-x-1/2"></div>

      <div class="relative z-10">
        <div class="flex items-center gap-3 mb-6">
          <img src="/stockdesk/assets/icon-192.png" alt="Stock Desk" class="w-10 h-10 rounded-xl shadow-lg shadow-orange-500/30 object-cover">
          <span class="text-xl font-bold tracking-tight">Stock Desk</span>
        </div>

        <h2 class="text-3xl font-bold leading-tight mb-4">${this.getLeftTitle()}</h2>
        <p class="text-slate-400">${this.getLeftDescription()}</p>
      </div>

      <div class="relative z-10 flex items-center justify-between text-xs text-slate-500 gap-2">
        <span>Stock Desk v2026.5 • Sincronización segura</span>
        <button type="button" onclick="Router.navigate('licencia')" class="text-orange-400 hover:text-orange-300 font-semibold underline">
          Cambiar cuenta / licencia
        </button>
      </div>
    </div>

    <!-- Right Panel -->
    <div class="md:w-7/12 bg-white p-8 md:p-12 flex flex-col justify-center relative">
      ${this.renderRightContent()}
    </div>
  </div>
</div>
`;
  },

  getLeftTitle() {
    switch (this.state.view) {
      case 'selection': return 'Bienvenido al Sistema';
      case 'admin-login': return 'Panel de Control';
      case 'admin-register': return 'Nuevo Administrador';
      case 'cashier-select': return 'Terminal de Venta';
      default: return 'Gestión de Negocio';
    }
  },

  getLeftDescription() {
    switch (this.state.view) {
      case 'selection':
        return 'Selecciona tu perfil de acceso para comenzar.';
      case 'admin-login':
        return 'Acceso para propietario/gerencia. Configuración, inventario y reportes.';
      case 'admin-register':
        return 'Crea un administrador con privilegios totales.';
      case 'cashier-select':
        return 'Selecciona tu usuario y entra con contraseña.';
      default:
        return 'Plataforma integral de gestión.';
    }
  },

  renderRightContent() {
    if (this.state.view === 'selection') return this.renderModeSelection();
    if (this.state.view === 'admin-login') return this.renderAdminForm();
    if (this.state.view === 'admin-register') return this.renderAdminRegister();
    if (this.state.view === 'cashier-select') return this.renderCashierList();
    return '';
  },

  renderModeSelection() {
    return `
<div class="space-y-6 animate-fade-in-up">
  <div class="text-center mb-8">
    <h3 class="text-2xl font-bold text-slate-900">¿Cómo deseas ingresar?</h3>
    <p class="text-slate-500">Elige el modo de operación</p>
  </div>

  <button onclick="LoginPage.setView('admin-login')"
    class="w-full p-6 bg-white border-2 border-slate-100 hover:border-orange-500 rounded-2xl flex items-center gap-6 transition-all group shadow-sm hover:shadow-xl btn-press text-left">
    <div class="w-16 h-16 bg-orange-50 rounded-2xl flex items-center justify-center text-orange-500 group-hover:bg-orange-500 group-hover:text-white transition-colors">
      <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path></svg>
    </div>
    <div>
      <h4 class="text-lg font-bold text-slate-900 group-hover:text-orange-600 transition-colors">Administración</h4>
      <p class="text-sm text-slate-500 mt-1">Configuración, Inventario, Finanzas y Seguridad.</p>
    </div>
  </button>

  <button onclick="LoginPage.setView('cashier-select')"
    class="w-full p-6 bg-white border-2 border-slate-100 hover:border-blue-500 rounded-2xl flex items-center gap-6 transition-all group shadow-sm hover:shadow-xl btn-press text-left">
    <div class="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-500 group-hover:bg-blue-500 group-hover:text-white transition-colors">
      <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>
    </div>
    <div>
      <h4 class="text-lg font-bold text-slate-900 group-hover:text-blue-600 transition-colors">Modo Cajero / Venta</h4>
      <p class="text-sm text-slate-500 mt-1">Usuarios registrados por el Admin.</p>
    </div>
  </button>
</div>
`;
  },

  renderAdminForm() {
    return `
<div class="animate-fade-in-up">
  <button onclick="LoginPage.setView('selection')" class="mb-6 text-slate-400 hover:text-slate-600 flex items-center gap-2 text-sm font-medium transition">
    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
    Volver
  </button>

  <h3 class="text-2xl font-bold text-slate-900 mb-6">Acceso Administrativo</h3>

  <form onsubmit="LoginPage.handleAdminLogin(event)" class="space-y-5">
    <input type="text" name="website_url" style="display:none" autocomplete="off">
    <div>
      <label class="block text-xs font-bold text-slate-500 uppercase mb-2">Usuario</label>
      <input type="text" id="admin-user"
        class="w-full px-4 py-3.5 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50 focus:bg-white"
        placeholder="Ej: admin">
    </div>
    <div>
      <label class="block text-xs font-bold text-slate-500 uppercase mb-2">Contraseña</label>
      <input type="password" id="admin-pass"
        class="w-full px-4 py-3.5 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50 focus:bg-white"
        placeholder="••••••••">
    </div>

    <button type="submit"
      class="w-full py-4 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl shadow-lg shadow-orange-500/30 transition transform hover:scale-[1.02]">
      Entrar al Sistema
    </button>
  </form>

  <div class="mt-6 flex items-center justify-between text-sm">
    <span class="text-slate-400">¿Eres nuevo aquí?</span>
    ${(Store.get(Store.KEYS.USERS) || []).length === 0 && Store.get('stockdesk_licencia') ? `
    <button onclick="LoginPage.setView('admin-register')" class="text-orange-600 font-bold hover:underline">
      Crear cuenta de Admin
    </button>` : ''}
  </div>


</div>
`;
  },

  renderAdminRegister() {
    return `
<div class="animate-fade-in-up">
  <button onclick="LoginPage.setView('admin-login')" class="mb-4 text-slate-400 hover:text-slate-600 flex items-center gap-2 text-sm font-medium transition">
    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
    Volver al Login
  </button>

  <h3 class="text-2xl font-bold text-slate-900 mb-2">Configuración inicial</h3>
  <p class="text-slate-500 mb-6">Tu licencia está activa. Crea el usuario administrador de tu negocio: será la única cuenta que pueda crearse desde aquí.</p>

  <form onsubmit="LoginPage.handleAdminRegister(event)" class="space-y-4">
    <div>
      <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Nombre Completo</label>
      <input type="text" id="reg-name" required class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50" placeholder="Ej: Juan Pérez">
    </div>
    <div>
      <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Usuario</label>
      <input type="text" id="reg-user" required class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50" placeholder="Ej: juanp">
    </div>

    <div class="grid grid-cols-2 gap-4">
      <div>
        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Contraseña</label>
        <input type="password" id="reg-pass" required class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50">
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Confirmar</label>
        <input type="password" id="reg-confirm" required class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50">
      </div>
    </div>

    <button type="submit" class="w-full py-4 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl shadow-lg transition transform hover:scale-[1.02]">
      Registrar Administrador
    </button>
  </form>
</div>
`;
  },

  renderCashierList() {
    const users = Store.get(Store.KEYS.USERS) || [];
    const cashiers = users.filter(u =>
      u.status !== 'inactive' &&
      u.role !== 'Administrador' &&
      u.role !== 'Gerente'
    );

    const hasCashiers = cashiers.length > 0;

    return `
<div class="animate-fade-in-up h-full flex flex-col">
  <button onclick="LoginPage.setView('selection')" class="mb-4 text-slate-400 hover:text-slate-600 flex items-center gap-2 text-sm font-medium transition">
    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
    Volver
  </button>

  <h3 class="text-2xl font-bold text-slate-900 mb-2">Selecciona tu Usuario</h3>
  <p class="text-slate-500 mb-6">Ingresa con contraseña para iniciar turno de venta.</p>

  <div class="flex-1 overflow-y-auto pr-2 space-y-3 custom-scrollbar max-h-[400px]">
    ${hasCashiers ? cashiers.map(c => `
      <button onclick="LoginPage.promptCashierPassword(${escJs(c.username)})"
        class="w-full p-4 bg-white border border-slate-200 hover:border-blue-500 hover:bg-blue-50 rounded-xl flex items-center gap-4 transition group text-left">
        <div class="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center font-bold text-lg">
          ${esc(c.name.charAt(0).toUpperCase())}
        </div>
        <div>
          <h4 class="font-bold text-slate-900">${esc(c.name)}</h4>
          <span class="text-xs px-2 py-0.5 bg-white rounded border border-slate-200 text-slate-500">${c.role}</span>
        </div>
      </button>
    `).join('') : `
    <div class="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-300">
      <div class="w-16 h-16 bg-slate-200 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-400">
        <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"></path></svg>
      </div>
      <p class="text-slate-900 font-medium mb-1">No hay cajeros registrados</p>
      <p class="text-xs text-slate-500 max-w-xs mx-auto">Ingresa como Administrador y ve a "Usuarios" para crear cuentas.</p>
    </div>
    `}
  </div>
</div>
`;
  },

  setView(viewName) {
    this.state.view = viewName;
    this.render();
  },

  // ====== Lockout local por intentos ======
  getAttemptState(username) {
    const attempts = Store.get('stockdesk_login_attempts') || {};
    return attempts[username] || { count: 0, lockedUntil: 0, lastAttempt: 0 };
  },

  saveAttemptState(username, state) {
    const attempts = Store.get('stockdesk_login_attempts') || {};
    attempts[username] = state;
    Store.set('stockdesk_login_attempts', attempts);
  },

  clearAttemptState(username) {
    const attempts = Store.get('stockdesk_login_attempts') || {};
    delete attempts[username];
    Store.set('stockdesk_login_attempts', attempts);
  },

  isLocked(username) {
    const sec = Store.security.get();
    if (!sec.lockOnFailure) return false;
    const st = this.getAttemptState(username);
    return Date.now() < (st.lockedUntil || 0);
  },

  recordFail(username) {
    const sec = Store.security.get();
    if (!sec.lockOnFailure) return;

    const st = this.getAttemptState(username);
    st.count = (st.count || 0) + 1;
    st.lastAttempt = Date.now();

    // 5 intentos -> bloqueo 10 min (local)
    if (st.count >= 5) {
      st.lockedUntil = Date.now() + (10 * 60 * 1000);
    }

    this.saveAttemptState(username, st);
  },

  /** Verifica sin que un fallo técnico de Web Crypto deje el login mudo. */
  async verificar(pass, usuario) {
    try {
      return await AuthUtils.verifyPassword(pass, usuario.password);
    } catch (err) {
      this.avisarContextoInseguro(err);
      return false;
    }
  },

  avisarContextoInseguro(err) {
    if (err && err.code === 'CONTEXTO_INSEGURO') {
      Components.toast('Este navegador no permite cifrar contraseñas aquí. Abre Stock Desk por HTTPS o desde localhost.', 'error', 8000);
    } else {
      Components.toast('No se pudo verificar la contraseña. Inténtalo de nuevo.', 'error', 5000);
    }
  },

  /** Reescribe un hash antiguo (sha256 o texto plano) en PBKDF2 tras un login correcto. */
  async migrarHash(usuario, pass) {
    if (!AuthUtils.necesitaMigrar(usuario.password)) return;
    try {
      const users = Store.get(Store.KEYS.USERS) || [];
      const i = users.findIndex(u => u.username === usuario.username);
      if (i === -1) return;
      users[i].password = await AuthUtils.hashPassword(pass);
      Store.set(Store.KEYS.USERS, users);
      usuario.password = users[i].password;
      if (Store.security && Store.security.addLog) {
        Store.security.addLog(`Contraseña migrada a PBKDF2: ${usuario.username}`, 'auth');
      }
    } catch (err) {
      // Sin contexto seguro seguimos con el hash antiguo: el login no se rompe.
    }
  },

  async handleAdminLogin(e) {
    e.preventDefault();
    const user = (document.getElementById('admin-user')?.value || '').trim();
    const pass = document.getElementById('admin-pass')?.value || '';

    if (!user || !pass) {
      Components.toast('Completa usuario y contraseña', 'warning');
      return;
    }

    if (this.isLocked(user)) {
      const st = this.getAttemptState(user);
      const mins = Math.ceil((st.lockedUntil - Date.now()) / 60000);
      Components.toast(`Usuario bloqueado. Intenta en ${mins} min.`, 'error', 4000);
      return;
    }

    const users = Store.get(Store.KEYS.USERS) || [];

    // Sin usuarios todavía: es la configuración inicial posterior a la
    // activación de la licencia, no un registro abierto.
    if (users.length === 0) {
      Components.toast('Aún no hay usuarios: crea el administrador inicial.', 'warning', 5000);
      this.setView('admin-register');
      return;
    }

    const found = users.find(u => u.username === user && (u.role === 'Administrador' || u.role === 'Gerente'));
    if (!found) {
      Components.toast('Acceso denegado o credenciales incorrectas', 'error');
      this.recordFail(user);
      return;
    }

    const ok = await this.verificar(pass, found);
    if (!ok) {
      Components.toast('Acceso denegado o credenciales incorrectas', 'error');
      this.recordFail(user);
      return;
    }

    await this.migrarHash(found, pass);
    this.clearAttemptState(user);
    this.loginSuccess(found);
  },

  async handleAdminRegister(e) {
    e.preventDefault();
    const name = document.getElementById('reg-name').value.trim();
    const user = document.getElementById('reg-user').value.trim();
    if (!Store.get('stockdesk_licencia')) {
      Components.toast('Primero activa una licencia de Stock Desk.', 'error', 5000);
      return;
    }
    if ((Store.get(Store.KEYS.USERS) || []).length > 0) {
      Components.toast('El administrador inicial ya existe: inicia sesión.', 'error', 5000);
      this.setView('admin-login');
      return;
    }
    const pass = document.getElementById('reg-pass').value;
    const confirm = document.getElementById('reg-confirm').value;

    if (pass !== confirm) {
      Components.toast('Las contraseñas no coinciden', 'error');
      return;
    }

    const users = Store.get(Store.KEYS.USERS) || [];
    if (users.find(u => u.username === user)) {
      Components.toast('El nombre de usuario ya existe', 'warning');
      return;
    }

    let hashed;
    try {
      hashed = await AuthUtils.hashPassword(pass);
    } catch (err) {
      this.avisarContextoInseguro(err);
      return;
    }

    const newAdmin = {
      id: Date.now(),
      name,
      username: user,
      password: hashed,
      role: 'Administrador',
      status: 'active',
      createdAt: new Date().toISOString()
    };

    users.push(newAdmin);
    Store.set(Store.KEYS.USERS, users);

    if (Store.security && Store.security.addLog) {
      Store.security.addLog(`Nuevo administrador registrado: ${user}`, 'auth');
    }

    Components.toast('Administrador creado con éxito', 'success');
    this.loginSuccess(newAdmin);
  },

  promptCashierPassword(username) {
    const users = Store.get(Store.KEYS.USERS) || [];
    const found = users.find(u => u.username === username);
    if (!found) return;

    Components.modal({
      title: `Entrar como ${esc(found.name)}`,
      content: `
<form class="space-y-3">
  <div>
    <label class="block text-sm font-medium text-slate-700 mb-1">Contraseña</label>
    <input type="password" id="cashier-pass" class="w-full px-4 py-2.5 rounded-lg border border-slate-200" placeholder="••••••••">
    <p class="text-xs text-slate-500 mt-2">Si no recuerdas tu contraseña, contacta al administrador.</p>
  </div>
</form>
`,
      confirmText: 'Entrar',
      cancelText: 'Cancelar',
      onConfirm: async () => {
        const pass = document.getElementById('cashier-pass')?.value || '';

        if (this.isLocked(username)) {
          const st = this.getAttemptState(username);
          const mins = Math.ceil((st.lockedUntil - Date.now()) / 60000);
          Components.toast(`Usuario bloqueado. Intenta en ${mins} min.`, 'error', 4000);
          return false;
        }

        if (!found.password) {
          Components.toast('Este usuario no tiene contraseña configurada. Edítalo en Usuarios.', 'error');
          return false;
        }

        const ok = await this.verificar(pass, found);
        if (!ok) {
          Components.toast('Contraseña incorrecta', 'error');
          this.recordFail(username);
          return false;
        }

        await this.migrarHash(found, pass);
        this.clearAttemptState(username);
        this.loginSuccess(found);
        return true;
      }
    });
  },

  /**
   * La sesión solo guarda lo que la interfaz necesita. El hash de la
   * contraseña se queda en la lista de usuarios: copiarlo aquí lo exponía
   * a cualquiera que leyera localStorage (M-03 de la auditoría).
   */
  loginSuccess(user) {
    const { password: _hash, ...publico } = user;
    Store.set(Store.KEYS.USER, {
      ...publico,
      loggedIn: true,
      loginTime: new Date().toISOString()
    });

    if (Store.security && Store.security.addLog) {
      Store.security.addLog(`Inicio de sesión: ${user.username} (${user.role})`, 'auth');
    }

    Components.toast(`Bienvenido, ${user.name}`, 'success');

    if (user.role === 'Cajero' || user.role === 'Vendedor') {
      Router.navigate('sales');
    } else {
      Router.navigate('dashboard');
    }
  }
};

// Auto-init if called directly by Router
Router.register('login', () => {
  setTimeout(() => LoginPage.init(), 0);
  return '<div id="login-placeholder"></div>';
});
