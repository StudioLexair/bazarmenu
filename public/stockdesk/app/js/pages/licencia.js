/**
 * Puerta de acceso de Stock Desk Online — Para todo tipo de negocio y colaboradores de Studio Lexair
 * - Cualquier negocio puede contratar un plan (Esencial, Profesional, Negocio) pagando por Transfermóvil / Tarjeta CUP.
 * - Quienes colaboran con Studio Lexair reciben 3 meses (90 días) de acceso web gratis incluidos con su código LEX-XXXX-XXXX.
 * - Cualquier caja, PC o tablet adicional puede desbloquearse directamente pegando un Token SDK-XXXX-XXXX-XXXX.
 */

const LicenciaPage = {
  WHATSAPP: '5352678747',
  activeTab: 'account', // 'account' | 'staff' | 'token'
  error: null,
  statusMsg: null,
  busy: false,
  gateStatus: null,
  liveCatalog: null,
  liveUsdRate: 950,
  _catalogRequested: false,

  _esc(val) {
    if (typeof escapeHTML === 'function') return escapeHTML(String(val ?? ''));
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  _formatCup(n) {
    const val = Math.round(Number(n) || 0);
    return val.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' CUP';
  },

  _formatUsd(n) {
    const val = Math.round(Number(n) * 100) / 100;
    if (Math.abs(val - Math.round(val)) < 0.005) return '$' + Math.round(val) + ' USD';
    return '$' + val.toFixed(2) + ' USD';
  },

  _ensureCatalog() {
    if (this._catalogRequested || typeof StudioLexairCloud === 'undefined' || !StudioLexairCloud.fetchLiveCatalog) return;
    this._catalogRequested = true;
    Promise.all([
      StudioLexairCloud.fetchLiveCatalog().catch(() => null),
      StudioLexairCloud.fetchLiveUsdRate ? StudioLexairCloud.fetchLiveUsdRate().catch(() => 950) : Promise.resolve(950),
    ]).then(([cat, rate]) => {
      if (Number.isFinite(rate) && rate > 0) this.liveUsdRate = rate;
      if (cat && Array.isArray(cat.planes)) this.liveCatalog = cat;
      if (typeof Router !== 'undefined' && Router.currentRoute === 'licencia') {
        Router.render('licencia');
      }
    }).catch(() => {});
  },

  switchTab(tab) {
    this.activeTab = (tab === 'token' || tab === 'staff') ? tab : 'account';
    this.error = null;
    this.statusMsg = null;
    Router.render('licencia');
  },

  openNativeProxySettings() {
    try {
      if (window.StockDeskNative && typeof window.StockDeskNative.openProxySettings === 'function') {
        window.StockDeskNative.openProxySettings();
        return;
      }
    } catch (_) {}
    if (typeof Components !== 'undefined' && Components.toast) {
      Components.toast('La configuración de proxy está disponible en la app nativa Stock Desk.', 'info', 3000);
    }
  },

  render() {
    this._ensureCatalog();
    const session = typeof StudioLexairCloud !== 'undefined' ? StudioLexairCloud.getSessionSync() : null;
    const gs = this.gateStatus;
    const signedEmail = (gs && gs.email) || (session && session.user && session.user.email) || '';
    const isBlockedAccount = Boolean(
      signedEmail &&
      gs &&
      (gs.reason === 'not_collaborator' || gs.reason === 'disabled_by_admin' || gs.reason === 'trial_expired'),
    );
    const isRevokedMachine = Boolean(gs && (gs.reason === 'device_revoked' || gs.reason === 'owner_expired'));

    const waText = encodeURIComponent(
      'Hola Yolexis, quiero adquirir un plan de Stock Desk para mi negocio (Transfermóvil o Tarjeta CUP).'
    );

    const tokenTabActive = this.activeTab === 'token';
    const staffTabActive = this.activeTab === 'staff';
    const accountTabActive = !tokenTabActive && !staffTabActive;
    const nativeContainer = typeof StudioLexairCloud !== 'undefined' && StudioLexairCloud.getNativeContainerInfo
      ? StudioLexairCloud.getNativeContainerInfo()
      : null;

    return `
<div class="min-h-screen bg-slate-950 flex items-center justify-center p-4">
  <div class="w-full max-w-lg">
    <div class="bg-white rounded-3xl shadow-2xl p-6 md:p-8 animate-fade-in-up border border-slate-100">
      <div class="text-center mb-5">
        <div class="w-16 h-16 bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-orange-500/30">
          <svg class="w-9 h-9 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/>
          </svg>
        </div>
        <div class="flex items-center justify-center gap-2 flex-wrap mb-3">
          <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 text-orange-700 text-xs font-semibold">
            Stock Desk · Producción
          </span>
          ${nativeContainer ? `
          <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
            App oficial (${this._esc(nativeContainer.platform || 'nativa')})
          </span>` : ''}
        </div>
        <h1 class="text-2xl font-bold text-slate-900">Stock Desk</h1>
        <p class="text-sm text-slate-600 mt-2 leading-relaxed">
          Sistema comercial de inventario, punto de venta y sincronización Madre ↔ Cajas.
          <span class="block mt-1 text-orange-700 font-medium">Colaboradores Studio Lexair reciben 3 meses gratis incluidos.</span>
        </p>
      </div>

      ${this.statusMsg ? `
      <div class="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800" role="status">
        ${this._esc(this.statusMsg)}
      </div>` : ''}

      ${this.error ? `
      <div class="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800" role="alert">
        ${this._esc(this.error)}
      </div>` : ''}

      ${isRevokedMachine ? `
      <div class="mb-4 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
        <p class="font-semibold">Esta caja fue desvinculada o la licencia venció</p>
        <p class="text-xs text-amber-800 mt-1">
          ${gs.reason === 'owner_expired'
            ? 'El plan o periodo activo del titular ha vencido. Renuévalo o ingresa un nuevo Token SDK válido.'
            : 'El administrador revocó el acceso de este equipo. Reingresa con tu usuario, pega un Token SDK o inicia sesión con la cuenta titular.'}
        </p>
      </div>` : ''}

      <div class="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 mb-5" role="tablist" aria-label="Modo de acceso">
        <button type="button" role="tab" aria-selected="${accountTabActive}"
          onclick="LicenciaPage.switchTab('account')"
          class="py-2.5 px-2 rounded-xl text-xs font-bold transition ${accountTabActive ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}">
          Madre (Dueño)
        </button>
        <button type="button" role="tab" aria-selected="${staffTabActive}"
          onclick="LicenciaPage.switchTab('staff')"
          class="py-2.5 px-2 rounded-xl text-xs font-bold transition ${staffTabActive ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">
          Usuario (Hijo)
        </button>
        <button type="button" role="tab" aria-selected="${tokenTabActive}"
          onclick="LicenciaPage.switchTab('token')"
          class="py-2.5 px-2 rounded-xl text-xs font-bold transition ${tokenTabActive ? 'bg-orange-500 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">
          Token SDK
        </button>
      </div>

      ${staffTabActive ? `
        <form onsubmit="LicenciaPage.iniciarStaff(event)" class="space-y-3.5 mb-5">
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
            <strong>Acceso de personal en dispositivo Hijo:</strong> entra con el correo o código corto del negocio (ej. <code class="font-mono font-bold">SD-4F9A2B</code>) y tu usuario + contraseña creados en la Máquina Madre.
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1" for="lic-staff-biz">Correo o Código corto del negocio</label>
            <input type="text" id="lic-staff-biz" required placeholder="tunegocio@correo.com o SD-XXXXXX"
              class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50 text-sm">
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs font-bold text-slate-500 uppercase mb-1" for="lic-staff-user">Usuario</label>
              <input type="text" id="lic-staff-user" required autocomplete="username" placeholder="Ej: cajero1"
                class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50 text-sm">
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 uppercase mb-1" for="lic-staff-pass">Contraseña</label>
              <input type="password" id="lic-staff-pass" required autocomplete="current-password" placeholder="••••••••"
                class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50 text-sm">
            </div>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1" for="lic-staff-device">Nombre de esta caja (opcional)</label>
            <input type="text" id="lic-staff-device" placeholder="Ej: Caja 2, Móvil Reparto"
              class="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50 text-sm">
          </div>
          <button type="submit" id="lic-staff-btn"
            class="w-full py-3.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl shadow-lg transition btn-press">
            Entrar como Usuario del Negocio
          </button>
        </form>
      ` : tokenTabActive ? `
        <form onsubmit="LicenciaPage.canjearCodigo(event)" class="space-y-3.5 mb-5">
          <div class="p-3 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-950 leading-relaxed">
            <strong>Caja vinculada por Token SDK:</strong> pega el token <code class="font-mono font-bold">SDK-XXXX-XXXX-XXXX</code> generado en la Madre.
            Un token ya usado <strong>nunca crea otra caja</strong>: solo re-sincroniza este equipo vinculado (o usa el re-enlace autorizado desde la Madre).
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1" for="lic-lex-code">Token de máquina SDK (o código LEX con sesión)</label>
            <input type="text" id="lic-lex-code" required placeholder="SDK-XXXX-XXXX-XXXX"
              class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50 text-center font-mono tracking-wider uppercase" data-copiable>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1" for="lic-device-name">Nombre de esta caja o equipo (opcional)</label>
            <input type="text" id="lic-device-name" placeholder="Ej: Caja 1, Almacén, Tablet Ventas"
              class="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50 text-sm">
          </div>
          <button type="submit" id="lic-claim-btn"
            class="w-full py-3.5 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl shadow-lg shadow-orange-500/30 transition btn-press">
            Conectar / Re-sincronizar Caja
          </button>
        </form>
      ` : isBlockedAccount ? `
        <div class="mb-5 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900 space-y-2">
          <p class="font-semibold">Cuenta detectada: ${this._esc(signedEmail)}</p>
          <p class="text-xs text-amber-800 leading-relaxed">
            ${gs.reason === 'trial_expired'
              ? 'Tu acceso gratuito de 3 meses incluido como colaborador ha vencido. Puedes adquirir un plan Esencial, Profesional o Negocio para seguir usando StockDesk en tu negocio.'
              : gs.reason === 'disabled_by_admin'
                ? 'El acceso en línea a Stock Desk está pausado temporalmente para este vínculo. Escríbenos por WhatsApp para reactivarlo.'
                : 'Esta cuenta aún no tiene un plan de StockDesk activo ni un código LEX vinculado. Si ya recibiste un código LEX o un Token SDK, cámbialo abajo.'}
          </p>
        </div>

        ${gs.reason === 'not_collaborator' ? `
        <form onsubmit="LicenciaPage.canjearCodigo(event)" class="space-y-3 mb-5">
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1" for="lic-lex-code">Código LEX o Token SDK</label>
            <input type="text" id="lic-lex-code" required placeholder="LEX-XXXX-XXXX o SDK-XXXX-XXXX-XXXX"
              class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50 text-center font-mono tracking-wider uppercase" data-copiable>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1" for="lic-device-name">Nombre de este equipo (opcional)</label>
            <input type="text" id="lic-device-name" placeholder="Ej: Caja 2, Tablet Almacén"
              class="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50 text-sm">
          </div>
          <button type="submit" id="lic-claim-btn"
            class="w-full py-3 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl shadow-lg shadow-orange-500/25 transition btn-press">
            Activar equipo con código o token
          </button>
        </form>` : ''}

        <div class="grid grid-cols-2 gap-2.5 mb-5">
          <button type="button" onclick="LicenciaPage.reintentar()"
            class="py-2.5 px-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition">
            Reintentar verificación
          </button>
          <button type="button" onclick="StudioLexairCloud.signOutCloud()"
            class="py-2.5 px-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition">
            Cambiar cuenta
          </button>
        </div>
      ` : `
        <form onsubmit="LicenciaPage.iniciarSesion(event)" class="space-y-4">
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1" for="lic-email">Correo de tu cuenta (Negocio o Colaborador)</label>
            <input type="email" id="lic-email" required autocomplete="email" placeholder="tunegocio@correo.com"
              class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50">
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1" for="lic-pass">Contraseña</label>
            <input type="password" id="lic-pass" required autocomplete="current-password" placeholder="Tu contraseña"
              class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-orange-500 outline-none transition bg-slate-50">
          </div>
          <button type="submit" id="lic-boton"
            class="w-full py-3.5 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl shadow-lg shadow-orange-500/30 transition btn-press">
            Entrar a StockDesk
          </button>
        </form>
      `}

      <div class="mt-5 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-2">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="font-bold text-slate-900">Planes con BD privada aparte · -50% mensual:</div>
          ${this.liveCatalog && this.liveCatalog.evento_destacado ? `
            <span class="px-2 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-bold">
              ${this._esc(this.liveCatalog.evento_destacado.badge_texto || 'OFERTA')} · ${this._esc(this.liveCatalog.evento_destacado.titulo)}
            </span>` : `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">1 USD = ${this.liveUsdRate} CUP</span>`}
        </div>
        <div class="grid grid-cols-3 gap-1.5 text-center">
          ${(() => {
            const rate = this.liveUsdRate || 950;
            const defaults = [
              { familia: 'esencial', nombre: 'Esencial', precio_anterior_cup: 7500, precio_final_cup: 3750, vitalicia_usd: 105, devicesLabel: '2 equipos' },
              { familia: 'profesional', nombre: 'Profesional', precio_anterior_cup: 9000, precio_final_cup: 4500, vitalicia_usd: 145, devicesLabel: '6 equipos' },
              { familia: 'negocio', nombre: 'Negocio', precio_anterior_cup: 11000, precio_final_cup: 5500, vitalicia_usd: 185, devicesLabel: '11 equipos' },
            ];
            const rows = ['esencial', 'profesional', 'negocio'].map((fam, idx) => {
              const liveM = this.liveCatalog && Array.isArray(this.liveCatalog.planes)
                ? this.liveCatalog.planes.find((p) => p.familia === fam && p.modalidad === 'mensual')
                : null;
              const liveV = this.liveCatalog && Array.isArray(this.liveCatalog.planes)
                ? this.liveCatalog.planes.find((p) => p.familia === fam && p.modalidad === 'vitalicia')
                : null;
              const base = defaults[idx];
              const finalCup = liveM ? Number(liveM.precio_final_cup || base.precio_final_cup) : base.precio_final_cup;
              const oldCup = liveM && liveM.precio_anterior_cup ? Number(liveM.precio_anterior_cup) : base.precio_anterior_cup;
              const lifeUsd = liveV && liveV.precio_usd ? Number(liveV.precio_usd) : base.vitalicia_usd;
              const devicesCount = liveM ? ((Number(liveM.dispositivos_por_licencia) || 1) + 1) + ' equipos' : base.devicesLabel;
              return {
                familia: fam,
                nombre: (liveM && liveM.nombre) || base.nombre,
                oldCup,
                finalCup,
                lifeUsd,
                lifeCup: Math.round(lifeUsd * rate),
                devicesLabel: devicesCount,
              };
            });
            return rows.map((r) => `
              <div class="p-2 rounded-xl bg-white border border-slate-200">
                <div class="font-bold text-slate-900">${this._esc(r.nombre)}</div>
                ${r.oldCup > r.finalCup ? `<div class="text-[10px] text-slate-400 line-through">${this._formatCup(r.oldCup)}/m</div>` : ''}
                <div class="text-orange-600 font-bold">${this._formatCup(r.finalCup)}/m</div>
                <div class="text-[10px] text-slate-600 font-medium">Único: ${this._formatUsd(r.lifeUsd)}</div>
                <div class="text-[10px] text-slate-500">${this._esc(r.devicesLabel)}</div>
              </div>
            `).join('');
          })()}
        </div>
        <p class="text-[11px] text-slate-600 leading-relaxed">
          Todos incluyen <strong>configuración propia de BD privada aparte</strong>. Opciones de pago: Mensual (-50%), cada 3 meses (-10%), cada 6 meses (-15%), al año (-20%) o Pago único en USD/CUP. Colaboradores Studio Lexair: 3 meses gratis con código <code class="font-mono">LEX-XXXX-XXXX</code>.
        </p>
      </div>

      <div class="relative my-5">
        <div class="absolute inset-0 flex items-center"><div class="w-full border-t border-slate-200"></div></div>
        <div class="relative flex justify-center"><span class="bg-white px-3 text-xs font-bold text-slate-400 uppercase tracking-wider">¿Aún no tienes plan?</span></div>
      </div>

      <div class="space-y-2.5">
        ${nativeContainer ? `
        <button type="button" onclick="LicenciaPage.openNativeProxySettings()"
           class="w-full py-2.5 px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 text-xs font-semibold text-center transition">
          Configurar Proxy / Red (auto-detección o usuario/clave)
        </button>` : ''}
        <a href="https://wa.me/${this.WHATSAPP}?text=${waText}"
           target="_blank" rel="noopener noreferrer"
           class="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-lg shadow-emerald-600/20 transition btn-press flex items-center justify-center gap-2 text-sm">
          Adquirir plan StockDesk por WhatsApp
        </a>
        <div class="grid grid-cols-2 gap-2.5">
          <a href="/colaboradores" target="_top"
             class="py-2.5 px-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold text-center transition">
            Canjear código LEX
          </a>
          <a href="/stockdesk#planes-stockdesk" target="_top"
             class="py-2.5 px-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold text-center transition">
            Ver planes y descargas
          </a>
        </div>
      </div>

      <p class="text-center text-xs text-slate-400 mt-4 leading-relaxed">
        Pagos disponibles por Transfermóvil o Tarjeta CUP. Cualquier negocio con plan activo o colaborador dentro de sus 3 meses gratis ingresa desde aquí.
      </p>
    </div>
  </div>
</div>`;
  },

  async iniciarStaff(e) {
    e.preventDefault();
    if (this.busy) return;
    this.busy = true;
    this.error = null;
    this.statusMsg = null;
    const btn = document.getElementById('lic-staff-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Verificando usuario…'; }

    const biz = document.getElementById('lic-staff-biz')?.value || '';
    const user = document.getElementById('lic-staff-user')?.value || '';
    const pass = document.getElementById('lic-staff-pass')?.value || '';
    const devName = document.getElementById('lic-staff-device')?.value || '';

    try {
      const status = await StudioLexairCloud.signInStaff(biz, user, pass, devName);
      this.gateStatus = status;
      if (status && status.allowed) {
        this.statusMsg = 'Acceso verificado. Descargando catálogo…';
        await StudioLexairCloud.syncPullFromCloud({ apply: true, silent: true }).catch(() => null);
        // Re-afirmar usuario staff autenticado si el snapshot no lo tenía o por si se requiere su sesión activa
        if (status.staff_user && typeof Store !== 'undefined') {
          Store.set(Store.KEYS.USER, {
            id: status.staff_user.id || 'staff',
            name: status.staff_user.name || user,
            username: status.staff_user.username || user,
            role: status.staff_user.role || 'Cajero',
            status: 'active',
            loggedIn: true,
            remoteStaff: true,
            loginTime: new Date().toISOString(),
          });
        }
        if (typeof Components !== 'undefined' && Components.toast) {
          Components.toast('Bienvenido, ' + ((status.staff_user && status.staff_user.name) || user), 'success', 4000);
        }
        this.busy = false;
        App.enterAuthorizedRoute();
        return;
      }
      this.error = 'No se pudo autorizar el acceso con ese usuario.';
      Router.render('licencia');
    } catch (err) {
      this.error = (err && err.message) || 'Credenciales inválidas para este negocio.';
      Router.render('licencia');
    } finally {
      this.busy = false;
    }
  },

  async iniciarSesion(e) {
    e.preventDefault();
    if (this.busy) return;
    this.busy = true;
    this.error = null;
    this.statusMsg = null;
    const boton = document.getElementById('lic-boton');
    if (boton) { boton.disabled = true; boton.textContent = 'Verificando acceso…'; }

    const email = document.getElementById('lic-email')?.value || '';
    const pass = document.getElementById('lic-pass')?.value || '';

    try {
      const status = await StudioLexairCloud.signIn(email, pass);
      this.gateStatus = status;
      if (status && status.allowed) {
        this.statusMsg = 'Acceso verificado. Sincronizando negocio…';
        await StudioLexairCloud.syncPullFromCloud({ apply: true, silent: true }).catch(() => null);
        if (typeof Components !== 'undefined' && Components.toast) {
          Components.toast('Acceso verificado: ' + (status.business_name || 'StockDesk'), 'success', 4000);
        }
        this.busy = false;
        App.enterAuthorizedRoute();
        return;
      }
      this.error = 'Tu cuenta inició sesión, pero no tiene plan StockDesk activo ni código de colaborador vinculado.';
      Router.render('licencia');
    } catch (err) {
      this.error = (err && err.message) || 'No se pudo iniciar sesión.';
      Router.render('licencia');
    } finally {
      this.busy = false;
    }
  },

  async canjearCodigo(e) {
    e.preventDefault();
    if (this.busy) return;
    this.busy = true;
    this.error = null;
    this.statusMsg = null;
    const btn = document.getElementById('lic-claim-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Activando caja…'; }
    const code = document.getElementById('lic-lex-code')?.value || '';
    const devName = document.getElementById('lic-device-name')?.value || '';
    try {
      const status = await StudioLexairCloud.claimInviteCode(code, devName);
      this.gateStatus = status;
      if (status && status.allowed) {
        await StudioLexairCloud.syncPullFromCloud({ apply: true, silent: true }).catch(() => null);
        this.busy = false;
        if (typeof Components !== 'undefined' && Components.toast) {
          const msg = status.resynced
            ? 'Caja re-sincronizada: ' + (status.business_name || 'Stock Desk')
            : 'Caja desbloqueada: ' + (status.business_name || 'Stock Desk');
          Components.toast(msg, 'success', 4000);
        }
        App.enterAuthorizedRoute();
        return;
      }
      this.error = 'El código o token fue procesado, pero aún no habilita Stock Desk Online.';
      Router.render('licencia');
    } catch (err) {
      this.error = (err && err.message) || 'No se pudo validar el código o token.';
      Router.render('licencia');
    } finally {
      this.busy = false;
    }
  },

  async reintentar() {
    this.error = null;
    const status = await StudioLexairCloud.syncGate();
    this.gateStatus = status;
    if (status && status.allowed) {
      App.enterAuthorizedRoute();
      return;
    }
    this.error = 'La cuenta sigue sin acceso activo. Verifica tu plan o código con Studio Lexair.';
    Router.render('licencia');
  }
};

Router.register('licencia', () => LicenciaPage.render());
