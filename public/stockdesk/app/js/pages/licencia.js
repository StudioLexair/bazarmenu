/**
 * Puerta de acceso de Stock Desk Online — Exclusivo para compradores y colaboradores de Studio Lexair
 * - Verifica sesión real en Studio Lexair (public.stockdesk_access_status).
 * - Permite iniciar sesión con tu cuenta Studio Lexair y vincular un código LEX-XXXX-XXXX.
 * - Sin cuenta de colaborador verificada o rol ADMIN no hay acceso en línea.
 */

const LicenciaPage = {
  WHATSAPP: '5352678747',
  error: null,
  statusMsg: null,
  busy: false,
  gateStatus: null,

  _esc(val) {
    if (typeof escapeHTML === 'function') return escapeHTML(String(val ?? ''));
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  render() {
    const session = typeof StudioLexairCloud !== 'undefined' ? StudioLexairCloud.getSessionSync() : null;
    const gs = this.gateStatus;
    const signedEmail = (gs && gs.email) || (session && session.user && session.user.email) || '';
    const isBlockedAccount = Boolean(
      signedEmail &&
      gs &&
      (gs.reason === 'not_collaborator' || gs.reason === 'disabled_by_admin' || gs.reason === 'trial_expired'),
    );

    const waText = encodeURIComponent(
      'Hola Yolexis, quiero adquirir acceso a Stock Desk Online y mi código de colaborador en Studio Lexair.'
    );

    return `
<div class="min-h-screen bg-slate-950 flex items-center justify-center p-4">
  <div class="w-full max-w-md">
    <div class="bg-white rounded-3xl shadow-2xl p-7 md:p-8 animate-fade-in-up border border-slate-100">
      <div class="text-center mb-6">
        <div class="w-16 h-16 bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-orange-500/30">
          <svg class="w-9 h-9 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
          </svg>
        </div>
        <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 text-orange-700 text-xs font-semibold mb-3">
          Studio Lexair · 3 meses gratis colaboradores
        </span>
        <h1 class="text-2xl font-bold text-slate-900">Stock Desk Online</h1>
        <p class="text-sm text-slate-500 mt-2">
          Producto de Studio Lexair con acceso web limitado de 3 meses gratis para colaboradores o mediante plan de StockDesk.
        </p>
      </div>

      ${this.statusMsg ? `
      <div class="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
        ${this._esc(this.statusMsg)}
      </div>` : ''}

      ${this.error ? `
      <div class="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800" role="alert">
        ${this._esc(this.error)}
      </div>` : ''}

      ${isBlockedAccount ? `
        <div class="mb-5 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900 space-y-2">
          <p class="font-semibold">Cuenta detectada: ${this._esc(signedEmail)}</p>
          <p class="text-xs text-amber-800 leading-relaxed">
            ${gs.reason === 'trial_expired'
              ? 'Tu acceso gratuito de 3 meses para colaboradores ha vencido. Escríbenos por WhatsApp para renovar tu plan o consultar disponibilidad de StockDesk.'
              : gs.reason === 'disabled_by_admin'
                ? 'El acceso en línea a Stock Desk está deshabilitado temporalmente para este vínculo. Escríbenos por WhatsApp para reactivarlo.'
                : 'Esta cuenta aún no tiene un proyecto o compra vinculada con acceso a Stock Desk. Si recibiste un código LEX-XXXX-XXXX o un token de máquina SDK-XXXX-XXXX-XXXX, canjéalo abajo.'}
          </p>
        </div>

        ${gs.reason === 'not_collaborator' ? `
        <form onsubmit="LicenciaPage.canjearCodigo(event)" class="space-y-3 mb-5">
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1" for="lic-lex-code">Código LEX o Token de Máquina SDK</label>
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
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1" for="lic-email">Correo de tu cuenta Studio Lexair</label>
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
            Entrar como colaborador
          </button>
        </form>
      `}

      <div class="relative my-5">
        <div class="absolute inset-0 flex items-center"><div class="w-full border-t border-slate-200"></div></div>
        <div class="relative flex justify-center"><span class="bg-white px-3 text-xs font-bold text-slate-400 uppercase tracking-wider">¿Aún no eres colaborador?</span></div>
      </div>

      <div class="space-y-2.5">
        <a href="https://wa.me/${this.WHATSAPP}?text=${waText}"
           target="_blank" rel="noopener noreferrer"
           class="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-lg shadow-emerald-600/20 transition btn-press flex items-center justify-center gap-2 text-sm">
          Adquirir plan o acceso por WhatsApp
        </a>
        <div class="grid grid-cols-2 gap-2.5">
          <a href="/colaboradores" target="_top"
             class="py-2.5 px-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold text-center transition">
            Canjear código LEX
          </a>
          <a href="/stockdesk#descargas-stockdesk" target="_top"
             class="py-2.5 px-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold text-center transition">
            Descargas y planes
          </a>
        </div>
        <a href="https://stockdesk-cuenta-lexair.vercel.app/cuenta" target="_blank" rel="noopener noreferrer"
           class="w-full py-2.5 px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 text-xs font-semibold text-center transition block">
          Portal de licencias firmadas (.licencia ES256)
        </a>
      </div>

      <p class="text-center text-xs text-slate-400 mt-4 leading-relaxed">
        Pagos disponibles por Transfermóvil o Tarjeta CUP. Los clientes con compra verificada reciben acceso online incluido.
      </p>
    </div>
  </div>
</div>`;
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
        this.statusMsg = 'Acceso verificado. Abriendo tu sistema…';
        if (typeof Components !== 'undefined' && Components.toast) {
          Components.toast('Acceso verificado: ' + (status.business_name || 'Colaborador'), 'success', 4000);
        }
        this.busy = false;
        App.enterAuthorizedRoute();
        return;
      }
      this.error = 'Tu cuenta ingresó correctamente, pero aún no tiene un proyecto o compra vinculada.';
      Router.render('licencia');
    } catch (err) {
      this.error = (err && err.message) || 'No se pudo iniciar sesión. Revisa tu conexión.';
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
    const btn = document.getElementById('lic-claim-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Vinculando…'; }
    const code = document.getElementById('lic-lex-code')?.value || '';
    const devName = document.getElementById('lic-device-name')?.value || '';
    try {
      const status = await StudioLexairCloud.claimInviteCode(code, devName);
      this.gateStatus = status;
      if (status && status.allowed) {
        this.busy = false;
        if (typeof Components !== 'undefined' && Components.toast) {
          Components.toast('Acceso activado: ' + (status.business_name || 'Stock Desk'), 'success', 4000);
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
    this.error = 'La cuenta sigue sin acceso activo. Verifica con Studio Lexair.';
    Router.render('licencia');
  }
};

Router.register('licencia', () => LicenciaPage.render());
