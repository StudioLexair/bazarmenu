/**
 * StudioLexair Cloud Integration for Stock Desk
 * - Verifica acceso real en servidor (public.stockdesk_access_status).
 * - Comparte sesión Supabase con /colaboradores y /stockdesk (mismo origen).
 * - Gestiona tokens de activación multi-equipo (SDK-XXXX-XXXX-XXXX) y cupos (2 / 6 / 11).
 * - Sincroniza respaldos del negocio en public.web_stockdesk_snapshots.
 */
const StudioLexairCloud = {
  SUPABASE_URL: 'https://ywrspyrplgwxkwdboaiz.supabase.co',
  SUPABASE_KEY: 'sb_publishable_wX4mqmMp8mb0C_mc0YwbJw_vprpzMXr',
  AUTH_STORAGE_KEY: 'sb-ywrspyrplgwxkwdboaiz-auth-token',
  LICENSE_KEY: 'stockdesk_licencia',
  WID_KEY: 'stockdesk_wid',
  WHATSAPP: '5352678747',

  _headers(token) {
    return {
      apikey: this.SUPABASE_KEY,
      Authorization: 'Bearer ' + (token || this.SUPABASE_KEY),
      'Content-Type': 'application/json',
    };
  },

  getDeviceFingerprint() {
    try {
      let wid = localStorage.getItem(this.WID_KEY);
      if (!wid) {
        wid = (typeof crypto !== 'undefined' && crypto.randomUUID)
          ? crypto.randomUUID()
          : 'wid-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
        localStorage.setItem(this.WID_KEY, wid);
      }
      return wid;
    } catch (_) {
      return 'wid-session';
    }
  },

  detectPlatformLabel() {
    const dev = (typeof Store !== 'undefined' && Store.device && Store.device.get && Store.device.get()) || '';
    if (dev === 'mobile' || dev === 'tablet') return dev;
    const ua = (navigator.userAgent || '').toLowerCase();
    if (ua.includes('android')) return 'android';
    if (ua.includes('windows')) return 'windows';
    return 'web';
  },

  getDefaultDeviceName() {
    const plat = this.detectPlatformLabel();
    if (plat === 'android') return 'Android · Navegador';
    if (plat === 'windows') return 'PC Windows · Web';
    if (plat === 'tablet') return 'Tablet · Web';
    if (plat === 'mobile') return 'Móvil · Web';
    return 'Equipo Web';
  },

  getSessionSync() {
    try {
      const raw = localStorage.getItem(this.AUTH_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.access_token && parsed.user && parsed.user.id) return parsed;
      if (parsed && parsed.currentSession && parsed.currentSession.access_token) return parsed.currentSession;
      return null;
    } catch (_) {
      return null;
    }
  },

  saveSession(session) {
    try {
      if (!session) {
        localStorage.removeItem(this.AUTH_STORAGE_KEY);
      } else {
        localStorage.setItem(this.AUTH_STORAGE_KEY, JSON.stringify(session));
      }
    } catch (_) {}
  },

  async ensureValidSession() {
    const s = this.getSessionSync();
    if (!s || !s.access_token) return null;
    const expSec = Number(s.expires_at || 0);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!expSec || expSec - nowSec > 60) return s;
    if (!s.refresh_token) return null;
    try {
      const r = await fetch(this.SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: this._headers(null),
        body: JSON.stringify({ refresh_token: s.refresh_token }),
      });
      if (!r.ok) return null;
      const refreshed = await r.json();
      if (refreshed && refreshed.access_token) {
        if (!refreshed.expires_at && refreshed.expires_in) {
          refreshed.expires_at = Math.floor(Date.now() / 1000) + Number(refreshed.expires_in);
        }
        this.saveSession(refreshed);
        return refreshed;
      }
      return null;
    } catch (_) {
      return s;
    }
  },

  async signIn(email, password) {
    const r = await fetch(this.SUPABASE_URL + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: this._headers(null),
      body: JSON.stringify({ email: String(email || '').trim(), password: String(password || '') }),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok || !body.access_token) {
      const rawMsg = body.error_description || body.msg || body.message || 'Credenciales inválidas.';
      if (/Invalid login/i.test(rawMsg)) throw new Error('Correo o contraseña incorrectos.');
      if (/Email not confirmed/i.test(rawMsg)) throw new Error('Confirma tu correo antes de iniciar sesión.');
      throw new Error(rawMsg);
    }
    if (!body.expires_at && body.expires_in) {
      body.expires_at = Math.floor(Date.now() / 1000) + Number(body.expires_in);
    }
    this.saveSession(body);
    return await this.syncGate();
  },

  async claimInviteCode(code, deviceName) {
    const session = await this.ensureValidSession();
    if (!session) throw new Error('Primero inicia sesión con tu cuenta de Studio Lexair.');
    const clean = String(code || '').trim().toUpperCase();
    if (clean.startsWith('SDK-')) {
      return await this.activateMachineToken(clean, deviceName);
    }
    const r = await fetch(this.SUPABASE_URL + '/rest/v1/rpc/claim_project_with_code', {
      method: 'POST',
      headers: this._headers(session.access_token),
      body: JSON.stringify({ p_invite_code: clean }),
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error((body && body.message) || 'Código inválido o ya utilizado.');
    return await this.syncGate();
  },

  async activateMachineToken(tokenCode, deviceName) {
    const session = await this.ensureValidSession();
    if (!session) throw new Error('Inicia sesión para activar este token.');
    const clean = String(tokenCode || '').trim().toUpperCase();
    const r = await fetch(this.SUPABASE_URL + '/rest/v1/rpc/stockdesk_activate_machine_token', {
      method: 'POST',
      headers: this._headers(session.access_token),
      body: JSON.stringify({
        p_token: clean,
        p_fingerprint: this.getDeviceFingerprint(),
        p_name: String(deviceName || '').trim() || this.getDefaultDeviceName(),
        p_platform: this.detectPlatformLabel(),
      }),
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error((body && body.message) || 'No se pudo activar el token.');
    return await this.syncGate();
  },

  async registerCurrentDevice(deviceName) {
    const session = await this.ensureValidSession();
    if (!session) return null;
    try {
      const r = await fetch(this.SUPABASE_URL + '/rest/v1/rpc/stockdesk_register_current_device', {
        method: 'POST',
        headers: this._headers(session.access_token),
        body: JSON.stringify({
          p_fingerprint: this.getDeviceFingerprint(),
          p_name: String(deviceName || '').trim() || this.getDefaultDeviceName(),
          p_platform: this.detectPlatformLabel(),
        }),
      });
      if (!r.ok) return null;
      return await r.json();
    } catch (_) {
      return null;
    }
  },

  async fetchDevicesOverview() {
    const session = await this.ensureValidSession();
    if (!session) throw new Error('Inicia sesión para consultar equipos y tokens.');
    const r = await fetch(this.SUPABASE_URL + '/rest/v1/rpc/stockdesk_devices_overview', {
      method: 'POST',
      headers: this._headers(session.access_token),
      body: '{}',
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error((body && body.message) || 'No se pudo consultar el estado de equipos.');
    return body;
  },

  async issueMachineToken(label, platformHint) {
    const session = await this.ensureValidSession();
    if (!session) throw new Error('Inicia sesión para emitir tokens.');
    const r = await fetch(this.SUPABASE_URL + '/rest/v1/rpc/stockdesk_issue_machine_token', {
      method: 'POST',
      headers: this._headers(session.access_token),
      body: JSON.stringify({
        p_label: String(label || '').trim() || 'Equipo adicional',
        p_platform: String(platformHint || 'any'),
      }),
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error((body && body.message) || 'No se pudo emitir el token.');
    return body;
  },

  async revokeDevice(deviceId) {
    const session = await this.ensureValidSession();
    if (!session) throw new Error('Inicia sesión.');
    const r = await fetch(this.SUPABASE_URL + '/rest/v1/rpc/stockdesk_revoke_machine', {
      method: 'POST',
      headers: this._headers(session.access_token),
      body: JSON.stringify({ p_device_id: deviceId }),
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error((body && body.message) || 'No se pudo revocar el equipo.');
    return body;
  },

  async revokeToken(tokenId) {
    const session = await this.ensureValidSession();
    if (!session) throw new Error('Inicia sesión.');
    const r = await fetch(this.SUPABASE_URL + '/rest/v1/rpc/stockdesk_revoke_token', {
      method: 'POST',
      headers: this._headers(session.access_token),
      body: JSON.stringify({ p_token_id: tokenId }),
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error((body && body.message) || 'No se pudo revocar el token.');
    return body;
  },

  async checkServerAccess(session) {
    const token = session && session.access_token;
    if (!token) {
      return { allowed: false, reason: 'unauthenticated', email: '', business_name: '', plan_slug: '' };
    }
    const r = await fetch(this.SUPABASE_URL + '/rest/v1/rpc/stockdesk_access_status', {
      method: 'POST',
      headers: this._headers(token),
      body: '{}',
    });
    if (!r.ok) {
      const errBody = await r.json().catch(() => null);
      throw new Error((errBody && errBody.message) || 'No se pudo verificar el acceso (' + r.status + ')');
    }
    return await r.json();
  },

  hasValidLocalLicense() {
    const lic = Store.get(this.LICENSE_KEY);
    if (!lic || lic.verifiedBy !== 'studiolexair' || !lic.userId || !lic.codigo) return false;
    if (lic.lease && lic.lease.expira && new Date(lic.lease.expira) < new Date()) return false;
    const session = this.getSessionSync();
    if (session && session.user && session.user.id && lic.userId !== session.user.id) return false;
    return true;
  },

  async syncGate() {
    const session = await this.ensureValidSession();
    if (!session) {
      if (navigator.onLine !== false) {
        Store.set(this.LICENSE_KEY, null);
      }
      return {
        allowed: false,
        reason: 'unauthenticated',
        email: '',
        business_name: '',
        plan_slug: '',
      };
    }

    try {
      const status = await this.checkServerAccess(session);
      if (status && status.allowed === true && status.user_id) {
        const sevenDaysMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
        const serverExpMs = status.expires_at ? new Date(status.expires_at).getTime() : NaN;
        const expMs = Number.isFinite(serverExpMs) ? Math.min(sevenDaysMs, serverExpMs) : sevenDaysMs;
        const expira = new Date(expMs).toISOString();
        const lic = {
          verifiedBy: 'studiolexair',
          codigo: 'COLAB-' + String(status.user_id).slice(0, 8).toUpperCase(),
          userId: status.user_id,
          ownerUserId: status.owner_user_id || status.user_id,
          email: status.email || (session.user && session.user.email) || '',
          plan: status.plan_slug || 'sistema',
          stockdeskPlan: status.stockdesk_plan || 'esencial',
          maxDevices: Number(status.max_devices || 2),
          activeDevices: Number(status.active_devices || 1),
          roleScope: status.role_scope || 'owner',
          deviceFingerprint: this.getDeviceFingerprint(),
          planNombre: status.business_name || 'Colaborador Studio Lexair',
          isAdmin: Boolean(status.is_admin),
          isTrial: Boolean(status.is_trial),
          daysRemaining: typeof status.days_remaining === 'number' ? status.days_remaining : null,
          serverExpiresAt: status.expires_at || null,
          activadaEn: new Date().toISOString(),
          lease: { expira },
        };
        Store.set(this.LICENSE_KEY, lic);
        void this.registerCurrentDevice();

        const settings = Store.settings.get();
        if (settings && (!settings.businessName || settings.businessName === 'Mi Negocio') && status.business_name) {
          settings.businessName = status.business_name;
          Store.set(Store.KEYS.SETTINGS, settings);
        }
      } else {
        Store.set(this.LICENSE_KEY, null);
      }
      return status;
    } catch (err) {
      if (navigator.onLine === false && this.hasValidLocalLicense()) {
        const lic = Store.get(this.LICENSE_KEY);
        return {
          allowed: true,
          reason: 'offline_lease',
          user_id: lic.userId,
          owner_user_id: lic.ownerUserId || lic.userId,
          email: lic.email || '',
          business_name: lic.planNombre || '',
          plan_slug: lic.plan || 'sistema',
          stockdesk_plan: lic.stockdeskPlan || 'esencial',
          max_devices: lic.maxDevices || 2,
          active_devices: lic.activeDevices || 1,
          offline: true,
        };
      }
      return {
        allowed: false,
        reason: 'network_error',
        error: err && err.message ? err.message : 'Error de red',
        email: (session.user && session.user.email) || '',
      };
    }
  },

  async signOutCloud() {
    this.saveSession(null);
    Store.set(this.LICENSE_KEY, null);
    Store.set(Store.KEYS.USER, null);
    if (typeof Router !== 'undefined') Router.navigate('licencia');
  },

  collectSnapshotData() {
    const out = {};
    const skip = new Set([Store.KEYS.USER]);
    Object.values(Store.KEYS).forEach((key) => {
      if (skip.has(key)) return;
      const val = Store.get(key);
      if (val !== null && val !== undefined) out[key] = val;
    });
    const seq = Store.get(Store.SEQ_KEY);
    if (seq) out[Store.SEQ_KEY] = seq;
    return out;
  },

  async pushSnapshot() {
    const session = await this.ensureValidSession();
    if (!session || !session.user) throw new Error('Inicia sesión como colaborador para respaldar en la nube.');
    const lic = Store.get(this.LICENSE_KEY) || {};
    const targetUid = lic.ownerUserId || session.user.id;
    const settings = Store.settings.get() || {};
    const payload = {
      user_id: targetUid,
      business_name: String(settings.businessName || 'Mi Negocio').slice(0, 120),
      app_version: '2026.4.0',
      data_json: this.collectSnapshotData(),
      updated_at: new Date().toISOString(),
    };
    const r = await fetch(this.SUPABASE_URL + '/rest/v1/web_stockdesk_snapshots?on_conflict=user_id', {
      method: 'POST',
      headers: {
        ...this._headers(session.access_token),
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify(payload),
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) {
      throw new Error((body && body.message) || 'No se pudo guardar el respaldo en la nube.');
    }
    return Array.isArray(body) ? body[0] : body;
  },

  async pullSnapshot() {
    const session = await this.ensureValidSession();
    if (!session || !session.user) throw new Error('Inicia sesión como colaborador para restaurar desde la nube.');
    const lic = Store.get(this.LICENSE_KEY) || {};
    const targetUid = lic.ownerUserId || session.user.id;
    const r = await fetch(
      this.SUPABASE_URL + '/rest/v1/web_stockdesk_snapshots?user_id=eq.' + encodeURIComponent(targetUid) + '&select=business_name,app_version,data_json,updated_at&limit=1',
      { method: 'GET', headers: this._headers(session.access_token) },
    );
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error((body && body.message) || 'No se pudo consultar el respaldo.');
    const row = Array.isArray(body) ? body[0] : null;
    if (!row || !row.data_json || typeof row.data_json !== 'object') {
      throw new Error('Todavía no tienes ningún respaldo guardado en la nube.');
    }
    const allowedKeys = new Set([...Object.values(Store.KEYS), Store.SEQ_KEY]);
    Object.entries(row.data_json).forEach(([k, v]) => {
      if (allowedKeys.has(k) && k !== Store.KEYS.USER) {
        Store.set(k, v);
      }
    });
    return row;
  },
};

window.StudioLexairCloud = StudioLexairCloud;
