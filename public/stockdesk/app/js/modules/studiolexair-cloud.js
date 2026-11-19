/**
 * StudioLexair Cloud + StockDesk DB Integration for Stock Desk
 * - Identidad / códigos LEX-XXXX-XXXX autenticados con Studio Lexair Auth.
 * - TODA la sincronización POS (dispositivos, tokens SDK-XXXX, árbol Madre<->Cajas, snapshots)
 *   y el catálogo comercial + eventos de descuento operan EXCLUSIVAMENTE en la base propia
 *   de StockDesk (bfuywgwaabzigghhonyq · stockdesk-licencias).
 */
const StudioLexairCloud = {
  SUPABASE_URL: 'https://ywrspyrplgwxkwdboaiz.supabase.co',
  SUPABASE_KEY: 'sb_publishable_wX4mqmMp8mb0C_mc0YwbJw_vprpzMXr',
  STOCKDESK_DB_URL: 'https://bfuywgwaabzigghhonyq.supabase.co',
  STOCKDESK_DB_KEY: 'sb_publishable_mBF-ckPrNzV6q_cQIV9Ftg_RvLcnQw6',
  STOCKDESK_SYNC_URL: 'https://bfuywgwaabzigghhonyq.supabase.co/functions/v1/stockdesk-pos-sync',
  AUTH_STORAGE_KEY: 'sb-ywrspyrplgwxkwdboaiz-auth-token',
  LICENSE_KEY: 'stockdesk_licencia',
  MACHINE_AUTH_KEY: 'stockdesk_machine_auth',
  STAFF_AUTH_KEY: 'stockdesk_staff_auth',
  PENDING_SALES_KEY: 'stockdesk_pending_child_sales',
  PENDING_CATALOG_OPS_KEY: 'stockdesk_pending_child_catalog',
  OWNER_DIRTY_KEY: 'stockdesk_owner_dirty',
  CATALOG_CACHE_KEY: 'stockdesk_catalog_cache_v2',
  USD_RATE_CACHE_KEY: 'stockdesk_usd_rate_v1',
  DEFAULT_USD_RATE: 950,
  WID_KEY: 'stockdesk_wid',
  WHATSAPP: '5352678747',

  _applyingRemoteSync: false,
  _pushTimer: null,
  _headTimer: null,
  _pendingRetryTimer: null,
  _syncListenersAttached: false,
  _syncBusy: false,
  _headBusy: false,
  _syncState: 'idle',
  _syncMessage: 'Listo',
  _lastSyncAt: null,
  _lastPullAttemptMs: 0,
  _lastHeadCheckMs: 0,
  _lastServerUpdatedAt: null,

  _headers(token) {
    return {
      apikey: this.SUPABASE_KEY,
      Authorization: 'Bearer ' + (token || this.SUPABASE_KEY),
      'Content-Type': 'application/json',
    };
  },

  _stockdeskHeaders(jwtToken) {
    return {
      apikey: this.STOCKDESK_DB_KEY,
      Authorization: 'Bearer ' + (jwtToken || this.STOCKDESK_DB_KEY),
      'Content-Type': 'application/json',
    };
  },

  async _posSync(action, payload, jwtToken) {
    const r = await fetch(this.STOCKDESK_SYNC_URL, {
      method: 'POST',
      headers: this._stockdeskHeaders(jwtToken),
      body: JSON.stringify(Object.assign({ action: action }, payload || {})),
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) {
      const msg = (body && (body.error || body.message)) || ('Error de sincronización StockDesk (' + r.status + ')');
      throw new Error(msg);
    }
    return body || {};
  },

  async fetchLiveUsdRate() {
    try {
      const r = await fetch(this.SUPABASE_URL + '/rest/v1/web_site_settings?key=eq.usd_reference_cup&select=value', {
        headers: this._headers(null),
      });
      if (r.ok) {
        const rows = await r.json();
        const val = Array.isArray(rows) && rows[0] ? Number(rows[0].value) : NaN;
        if (Number.isInteger(val) && val >= 100 && val <= 5000) {
          try {
            localStorage.setItem(this.USD_RATE_CACHE_KEY, String(val));
          } catch (_) {}
          return val;
        }
      }
    } catch (_) {}
    try {
      const cached = Number(localStorage.getItem(this.USD_RATE_CACHE_KEY));
      if (Number.isInteger(cached) && cached >= 100 && cached <= 5000) return cached;
    } catch (_) {}
    return this.DEFAULT_USD_RATE || 950;
  },

  async fetchLiveCatalog(couponCode) {
    try {
      const r = await fetch(this.STOCKDESK_DB_URL + '/rest/v1/rpc/catalogo_con_descuentos', {
        method: 'POST',
        headers: this._stockdeskHeaders(null),
        body: JSON.stringify({ p_cupon: couponCode ? String(couponCode).trim().toUpperCase() : null }),
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      if (data && Array.isArray(data.planes) && data.planes.length) {
        if (!couponCode) {
          try {
            localStorage.setItem(this.CATALOG_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data: data }));
          } catch (_) {}
        }
        return data;
      }
    } catch (_) {}
    try {
      const raw = localStorage.getItem(this.CATALOG_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.data && Array.isArray(parsed.data.planes)) return parsed.data;
      }
    } catch (_) {}
    return null;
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

  getNativeContainerInfo() {
    try {
      if (typeof window !== 'undefined' && window.__STOCKDESK_CONTAINER_VERIFIED__) {
        return window.__STOCKDESK_CONTAINER_VERIFIED__;
      }
    } catch (_) {}
    return null;
  },

  detectPlatformLabel() {
    const native = this.getNativeContainerInfo();
    if (native && (native.platform === 'windows' || native.platform === 'android')) return native.platform;
    const dev = (typeof Store !== 'undefined' && Store.device && Store.device.get && Store.device.get()) || '';
    if (dev === 'mobile' || dev === 'tablet') return dev;
    const ua = (navigator.userAgent || '').toLowerCase();
    if (ua.includes('android')) return 'android';
    if (ua.includes('windows')) return 'windows';
    return 'web';
  },

  getDefaultDeviceName() {
    const native = this.getNativeContainerInfo();
    if (native && native.platform === 'windows') return 'Stock Desk · Windows';
    if (native && native.platform === 'android') return 'Stock Desk · Android';
    const plat = this.detectPlatformLabel();
    if (plat === 'android') return 'Android · Navegador';
    if (plat === 'windows') return 'PC Windows · Web';
    if (plat === 'tablet') return 'Tablet · Web';
    if (plat === 'mobile') return 'Móvil · Web';
    return 'Equipo Web';
  },

  getMachineAuth() {
    try {
      const raw = localStorage.getItem(this.MACHINE_AUTH_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.token_used && parsed.device_fingerprint) return parsed;
      return null;
    } catch (_) {
      return null;
    }
  },

  saveMachineAuth(creds) {
    try {
      if (!creds) {
        localStorage.removeItem(this.MACHINE_AUTH_KEY);
      } else {
        localStorage.setItem(this.MACHINE_AUTH_KEY, JSON.stringify(creds));
      }
    } catch (_) {}
  },

  getStaffAuth() {
    try {
      const raw = localStorage.getItem(this.STAFF_AUTH_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.staff_token && parsed.device_fingerprint) return parsed;
      return null;
    } catch (_) {
      return null;
    }
  },

  saveStaffAuth(creds) {
    try {
      if (!creds) {
        localStorage.removeItem(this.STAFF_AUTH_KEY);
      } else {
        localStorage.setItem(this.STAFF_AUTH_KEY, JSON.stringify(creds));
      }
    } catch (_) {}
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
    const clean = String(code || '').trim().toUpperCase();
    if (clean.startsWith('SDK-')) {
      return await this.activateMachineToken(clean, deviceName);
    }
    const session = await this.ensureValidSession();
    if (!session) {
      throw new Error('Los códigos LEX-XXXX-XXXX requieren iniciar sesión primero con tu cuenta en "Mi cuenta". Si tienes un token SDK-XXXX-XXXX-XXXX, puedes activarlo directo.');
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

  async signInStaff(businessIdentifier, username, password, deviceName) {
    const cleanBiz = String(businessIdentifier || '').trim();
    const cleanUser = String(username || '').trim();
    const rawPass = String(password || '');
    const fp = this.getDeviceFingerprint();
    if (!cleanBiz || !cleanUser || !rawPass) {
      throw new Error('Completa correo o código del negocio, usuario y contraseña.');
    }
    const body = await this._posSync(
      'staff_login',
      {
        p_business_identifier: cleanBiz,
        p_username: cleanUser,
        p_password: rawPass,
        p_fingerprint: fp,
        p_name: String(deviceName || '').trim() || this.getDefaultDeviceName(),
        p_platform: this.detectPlatformLabel(),
      },
      null,
    );
    if (!body || !body.allowed || !body.staff_token) {
      throw new Error((body && body.error) || 'No se pudo autenticar el usuario en este negocio.');
    }
    this.saveSession(null);
    this.saveMachineAuth(null);
    this.saveStaffAuth({
      staff_token: body.staff_token,
      device_fingerprint: fp,
      device_name: body.device_name || String(deviceName || '').trim() || this.getDefaultDeviceName(),
      business_code: body.business_code || '',
      business_name: body.business_name || '',
      staff_user: body.staff_user || null,
    });
    this._saveLicenseFromStatus(body, body.email || '');
    if (body.staff_user && typeof Store !== 'undefined') {
      Store.set(Store.KEYS.USER, {
        id: body.staff_user.id || fp,
        name: body.staff_user.name || cleanUser,
        username: body.staff_user.username || cleanUser,
        role: body.staff_user.role || 'Cajero',
        status: 'active',
        loggedIn: true,
        remoteStaff: true,
        loginTime: new Date().toISOString(),
      });
    }
    return body;
  },

  async activateMachineToken(tokenCode, deviceName) {
    const session = await this.ensureValidSession();
    const clean = String(tokenCode || '').trim().toUpperCase();
    const fp = this.getDeviceFingerprint();
    if (!clean.startsWith('SDK-')) {
      throw new Error('Escribe un token válido con formato SDK-XXXX-XXXX-XXXX.');
    }
    const body = await this._posSync(
      'activate_token',
      {
        p_token: clean,
        p_fingerprint: fp,
        p_name: String(deviceName || '').trim() || this.getDefaultDeviceName(),
        p_platform: this.detectPlatformLabel(),
      },
      session && session.access_token ? session.access_token : null,
    );

    this.saveStaffAuth(null);
    this.saveMachineAuth({
      token_used: clean,
      device_fingerprint: fp,
      device_name: (body && body.device_name) || String(deviceName || '').trim() || this.getDefaultDeviceName(),
    });
    if (body && body.allowed) {
      this._saveLicenseFromStatus(body, (session && session.user && session.user.email) || '');
      return body;
    }
    return await this.syncGate();
  },

  async registerCurrentDevice(deviceName) {
    const session = await this.ensureValidSession();
    if (!session) return null;
    try {
      return await this._posSync(
        'register_device',
        {
          p_fingerprint: this.getDeviceFingerprint(),
          p_name: String(deviceName || '').trim() || this.getDefaultDeviceName(),
          p_platform: this.detectPlatformLabel(),
        },
        session.access_token,
      );
    } catch (_) {
      return null;
    }
  },

  _normalizeOverview(raw) {
    if (!raw || typeof raw !== 'object') return raw;
    const st = raw.status && typeof raw.status === 'object' ? raw.status : raw;
    const devices = Array.isArray(raw.devices)
      ? raw.devices.map((d) => ({
          ...d,
          revoked_at: d.revoked_at || (d.active === false ? (d.last_seen_at || new Date().toISOString()) : null),
        }))
      : [];
    const tokens = Array.isArray(raw.tokens)
      ? raw.tokens.map((t) => ({
          ...t,
          label: t.label || t.machine_label || 'Equipo adicional',
          relink_allowed: Boolean(t.relink_allowed),
          bound_device_fingerprint: t.bound_device_fingerprint || null,
          used_at: t.used_at || t.activated_at || (t.status === 'activated' ? t.created_at : null),
          revoked_at: t.revoked_at || (t.status === 'revoked' ? t.created_at : null),
        }))
      : [];
    return {
      ...raw,
      allowed: Boolean(st.allowed),
      owner_user_id: st.owner_user_id || raw.owner_user_id || null,
      business_name: st.business_name || raw.business_name || '',
      business_code: st.business_code || raw.business_code || '',
      stockdesk_plan: st.stockdesk_plan || raw.stockdesk_plan || 'esencial',
      max_devices: Number(st.max_devices || raw.max_devices || 2),
      active_devices: Number(st.active_devices || raw.active_devices || 1),
      role_scope: st.role_scope || raw.role_scope || 'owner',
      expires_at: st.expires_at || raw.expires_at || null,
      devices,
      tokens,
      staff_accounts: Array.isArray(raw.staff_accounts) ? raw.staff_accounts : [],
    };
  },

  async fetchDevicesOverview() {
    const session = await this.ensureValidSession();
    if (!session) throw new Error('Inicia sesión con la cuenta titular para emitir nuevos tokens.');
    const body = await this._posSync('devices_overview', {}, session.access_token);
    return this._normalizeOverview(body);
  },

  async issueMachineToken(label, platformHint) {
    const session = await this.ensureValidSession();
    if (!session) throw new Error('Inicia sesión para emitir tokens.');
    const body = await this._posSync(
      'issue_token',
      {
        p_label: String(label || '').trim() || 'Equipo adicional',
        p_platform: String(platformHint || 'any'),
      },
      session.access_token,
    );
    const tok = (body && body.token) || body || {};
    return {
      ...tok,
      token_code: tok.token_code,
      signature_digest: tok.signature_digest,
      expires_at: tok.expires_at,
      overview: body && body.overview ? this._normalizeOverview(body.overview) : null,
    };
  },

  async revokeDevice(deviceId) {
    const session = await this.ensureValidSession();
    if (!session) throw new Error('Inicia sesión.');
    const body = await this._posSync('revoke_device', { p_device_id: deviceId }, session.access_token);
    return this._normalizeOverview(body);
  },

  async revokeToken(tokenId) {
    const session = await this.ensureValidSession();
    if (!session) throw new Error('Inicia sesión.');
    const body = await this._posSync('revoke_token', { p_token_id: tokenId }, session.access_token);
    return this._normalizeOverview(body);
  },

  async allowTokenRelink(tokenId, allow = true) {
    const session = await this.ensureValidSession();
    if (!session) throw new Error('Inicia sesión con la cuenta titular.');
    const body = await this._posSync('allow_token_relink', { p_token_id: tokenId, p_allow: Boolean(allow) }, session.access_token);
    return this._normalizeOverview(body);
  },

  async checkServerAccess(session) {
    const token = session && session.access_token;
    if (!token) {
      return { allowed: false, reason: 'unauthenticated', email: '', business_name: '', plan_slug: '' };
    }
    try {
      const res = await this._posSync('access_status', { p_fingerprint: this.getDeviceFingerprint() }, token);
      if (res && res.allowed) return res;
    } catch (_) {}
    try {
      const r = await fetch(this.SUPABASE_URL + '/rest/v1/rpc/stockdesk_access_status', {
        method: 'POST',
        headers: this._headers(token),
        body: '{}',
      });
      if (r.ok) {
        const rpcData = await r.json();
        if (rpcData) return rpcData;
      }
    } catch (_) {}
    return { allowed: false, reason: 'unauthenticated', email: '', business_name: '', plan_slug: '' };
  },

  async checkMachineAccess(creds) {
    if (!creds || !creds.device_fingerprint || (!creds.token_used && !creds.staff_token)) {
      return { allowed: false, reason: 'unauthenticated' };
    }
    return await this._posSync(
      'machine_status',
      {
        p_token: creds.token_used || null,
        p_staff_token: creds.staff_token || null,
        p_fingerprint: creds.device_fingerprint,
      },
      null,
    );
  },

  _saveLicenseFromStatus(status, emailFallback) {
    const isAdmin = Boolean(status.is_admin);
    const sevenDaysMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const serverExpMs = status.expires_at ? new Date(status.expires_at).getTime() : NaN;
    const expMs = isAdmin ? Date.now() + 365 * 24 * 60 * 60 * 1000 : (Number.isFinite(serverExpMs) ? Math.min(sevenDaysMs, serverExpMs) : sevenDaysMs);
    const expira = new Date(expMs).toISOString();
    const uid = status.user_id || status.device_id || status.owner_user_id;
    const lic = {
      verifiedBy: 'studiolexair',
      codigo: status.token_used || (status.staff_user ? ('STAFF-' + String(status.staff_user.username || '').toUpperCase()) : null) || (isAdmin ? 'ADMIN-INFINITO' : 'COLAB-' + String(uid).slice(0, 8).toUpperCase()),
      tokenUsed: status.token_used || null,
      userId: uid,
      ownerUserId: status.owner_user_id || uid,
      email: status.email || emailFallback || '',
      businessCode: status.business_code || '',
      plan: isAdmin ? 'sistema' : (status.plan_slug || 'sistema'),
      stockdeskPlan: isAdmin ? 'negocio' : (status.stockdesk_plan || 'esencial'),
      maxDevices: isAdmin ? 999 : Number(status.max_devices || 2),
      activeDevices: Number(status.active_devices || 1),
      roleScope: isAdmin ? 'owner' : (status.role_scope || 'owner'),
      deviceFingerprint: status.device_fingerprint || this.getDeviceFingerprint(),
      deviceName: status.device_name || this.getDefaultDeviceName(),
      planNombre: isAdmin ? 'Studio Lexair Admin · Plan Infinito' : (status.business_name || 'StockDesk Negocio'),
      isAdmin: isAdmin,
      isTrial: isAdmin ? false : Boolean(status.is_trial),
      daysRemaining: isAdmin ? null : (typeof status.days_remaining === 'number' ? status.days_remaining : null),
      serverExpiresAt: isAdmin ? null : (status.expires_at || null),
      activadaEn: new Date().toISOString(),
      lease: { expira },
    };
    Store.set(this.LICENSE_KEY, lic);

    const settings = Store.settings.get();
    if (settings && (!settings.businessName || settings.businessName === 'Mi Negocio') && status.business_name) {
      settings.businessName = status.business_name;
      Store.set(Store.KEYS.SETTINGS, settings);
    }
  },

  hasValidLocalLicense() {
    const lic = Store.get(this.LICENSE_KEY);
    if (!lic || lic.verifiedBy !== 'studiolexair' || !lic.userId || !lic.codigo) return false;
    if (lic.lease && lic.lease.expira && new Date(lic.lease.expira) < new Date()) return false;
    const session = this.getSessionSync();
    if (session && session.user && session.user.id && lic.roleScope !== 'machine' && lic.userId !== session.user.id) {
      return false;
    }
    return true;
  },

  async syncGate() {
    const session = await this.ensureValidSession();
    const machineCreds = this.getMachineAuth();
    const staffCreds = this.getStaffAuth();

    if (!session && !machineCreds && !staffCreds) {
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
      if (session) {
        const status = await this.checkServerAccess(session);
        if (status && status.allowed === true && status.user_id) {
          this._saveLicenseFromStatus(status, (session.user && session.user.email) || '');
          void this.registerCurrentDevice();
          return status;
        }
        if (machineCreds) {
          const mStatus = await this.checkMachineAccess(machineCreds);
          if (mStatus && mStatus.allowed === true) {
            this._saveLicenseFromStatus(mStatus, (session.user && session.user.email) || '');
            return mStatus;
          }
          if (mStatus && (mStatus.reason === 'device_revoked' || mStatus.reason === 'owner_expired' || mStatus.reason === 'machine_not_found')) {
            this.saveMachineAuth(null);
          }
        }
        Store.set(this.LICENSE_KEY, null);
        return status;
      }

      if (machineCreds) {
        const mStatus = await this.checkMachineAccess(machineCreds);
        if (mStatus && mStatus.allowed === true) {
          this._saveLicenseFromStatus(mStatus, '');
          return mStatus;
        }
        this.saveMachineAuth(null);
        Store.set(this.LICENSE_KEY, null);
        return mStatus || { allowed: false, reason: 'device_revoked' };
      }

      const sStatus = await this.checkMachineAccess(staffCreds);
      if (sStatus && sStatus.allowed === true) {
        this._saveLicenseFromStatus(sStatus, '');
        return sStatus;
      }
      this.saveStaffAuth(null);
      Store.set(this.LICENSE_KEY, null);
      return sStatus || { allowed: false, reason: 'device_revoked' };
    } catch (err) {
      if ((navigator.onLine === false || err) && this.hasValidLocalLicense()) {
        const lic = Store.get(this.LICENSE_KEY);
        return {
          allowed: true,
          reason: 'offline_lease',
          user_id: lic.userId,
          owner_user_id: lic.ownerUserId || lic.userId,
          role_scope: lic.roleScope || 'owner',
          email: lic.email || '',
          business_code: lic.businessCode || '',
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
        email: (session && session.user && session.user.email) || '',
      };
    }
  },

  async signOutCloud() {
    if (this._pushTimer) { clearTimeout(this._pushTimer); this._pushTimer = null; }
    if (this._headTimer) { clearInterval(this._headTimer); this._headTimer = null; }
    if (this._pendingRetryTimer) { clearInterval(this._pendingRetryTimer); this._pendingRetryTimer = null; }
    this._markOwnerDirty(false);
    this._lastServerUpdatedAt = null;
    this._lastSyncAt = null;
    this.saveSession(null);
    this.saveMachineAuth(null);
    this.saveStaffAuth(null);
    Store.set(this.LICENSE_KEY, null);
    Store.set(Store.KEYS.USER, null);
    if (typeof Router !== 'undefined') Router.navigate('licencia');
  },

  collectSnapshotData() {
    const out = {};
    const skip = new Set([Store.KEYS.USER, Store.KEYS.DEVICE, Store.KEYS.THEME, Store.KEYS.CUSTOM_COLORS]);
    Object.values(Store.KEYS).forEach((key) => {
      if (skip.has(key)) return;
      const val = Store.get(key);
      if (val !== null && val !== undefined) out[key] = val;
    });
    const seq = Store.get(Store.SEQ_KEY);
    if (seq) out[Store.SEQ_KEY] = seq;
    return out;
  },

  getRoleScope() {
    const lic = (typeof Store !== 'undefined' && Store.get(this.LICENSE_KEY)) || {};
    if (lic.roleScope === 'machine') return 'machine';
    const session = this.getSessionSync();
    const machine = this.getMachineAuth();
    const staff = this.getStaffAuth();
    if (!session && (machine || staff)) return 'machine';
    return 'owner';
  },

  isSyncableKey(key) {
    if (typeof Store === 'undefined' || !key) return false;
    const localOnly = new Set([
      Store.KEYS.USER,
      Store.KEYS.DEVICE,
      Store.KEYS.THEME,
      Store.KEYS.CUSTOM_COLORS,
      Store.KEYS.SECURITY_LOGS,
      Store.KEYS.AUDIT_LOGS,
      Store.KEYS.SECURITY_SESSIONS,
      this.LICENSE_KEY,
      this.MACHINE_AUTH_KEY,
      this.STAFF_AUTH_KEY,
      this.PENDING_SALES_KEY,
      this.PENDING_CATALOG_OPS_KEY,
      this.OWNER_DIRTY_KEY,
    ]);
    if (localOnly.has(key)) return false;
    const validKeys = new Set([...Object.values(Store.KEYS), Store.SEQ_KEY]);
    return validKeys.has(key);
  },

  _emitSyncStatus(state, msg) {
    this._syncState = state || this._syncState;
    if (msg) this._syncMessage = msg;
    const info = this.getSyncBadgeInfo();
    if (typeof document !== 'undefined') {
      document.querySelectorAll('[data-sd-sync-pill]').forEach((el) => {
        el.textContent = info.label;
        el.title = info.title;
        el.setAttribute('data-sync-state', info.state);
      });
    }
  },

  getSyncBadgeInfo() {
    const scope = this.getRoleScope();
    const roleText = scope === 'machine' ? 'Caja hija' : 'Madre';
    const pending = this._getPendingChildSales().length + this._getPendingChildCatalogOps().length;
    if (navigator.onLine === false) {
      return {
        state: 'offline',
        label: pending > 0 ? `${roleText} · Sin red (${pending})` : `${roleText} · Offline`,
        title: 'Trabajando sin conexión; se sincronizará al volver la red.',
      };
    }
    if (this._syncState === 'syncing') {
      return {
        state: 'syncing',
        label: `${roleText} · Sincronizando…`,
        title: 'Comunicando cambios con Studio Lexair…',
      };
    }
    if (this._syncState === 'error') {
      return {
        state: 'error',
        label: `${roleText} · Reintentar sync`,
        title: this._syncMessage || 'Error de sincronización; toca para reintentar.',
      };
    }
    if (this._lastSyncAt) {
      const hhmm = new Date(this._lastSyncAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
      return {
        state: 'ok',
        label: pending > 0 ? `${roleText} · ${pending} pendiente` : `${roleText} · Sync ${hhmm}`,
        title: scope === 'machine'
          ? `Conectado a la Máquina Madre · Última sync: ${hhmm}`
          : `Nube Madre activa · Última sync: ${hhmm}`,
      };
    }
    return {
      state: 'idle',
      label: `${roleText} · Nube activa`,
      title: scope === 'machine' ? 'Sincronizar catálogo desde Madre' : 'Sincronizar catálogo con cajas',
    };
  },

  _getPendingChildSales() {
    try {
      const raw = localStorage.getItem(this.PENDING_SALES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  },

  _savePendingChildSales(list) {
    try {
      localStorage.setItem(this.PENDING_SALES_KEY, JSON.stringify(Array.isArray(list) ? list : []));
    } catch (_) {}
  },

  _getPendingChildCatalogOps() {
    try {
      const raw = localStorage.getItem(this.PENDING_CATALOG_OPS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  },

  _savePendingChildCatalogOps(list) {
    try {
      localStorage.setItem(this.PENDING_CATALOG_OPS_KEY, JSON.stringify(Array.isArray(list) ? list : []));
    } catch (_) {}
  },

  _isOwnerDirty() {
    try {
      return localStorage.getItem(this.OWNER_DIRTY_KEY) === '1';
    } catch (_) {
      return false;
    }
  },

  _markOwnerDirty(dirty) {
    try {
      if (dirty) localStorage.setItem(this.OWNER_DIRTY_KEY, '1');
      else localStorage.removeItem(this.OWNER_DIRTY_KEY);
    } catch (_) {}
  },

  notifyLocalMutation(key) {
    if (this._applyingRemoteSync) return;
    if (!this.isSyncableKey(key)) return;
    if (!this.hasValidLocalLicense()) return;
    if (this.getRoleScope() !== 'owner') return;
    this._markOwnerDirty(true);
    this.scheduleMotherAutoPush(900);
  },

  scheduleMotherAutoPush(delayMs = 900) {
    if (this._pushTimer) clearTimeout(this._pushTimer);
    this._pushTimer = setTimeout(() => {
      this._pushTimer = null;
      void this.syncPushFromMother({ silent: true });
    }, delayMs);
  },

  _isSafeToAutoRerender() {
    if (typeof Router === 'undefined' || !Router.currentRoute) return false;
    if (Router.publicRoutes && Router.publicRoutes.includes(Router.currentRoute)) return false;
    const active = document.activeElement;
    if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return false;
    const modalOpen = document.querySelector('#modal-container > *');
    if (modalOpen) return false;
    return true;
  },

  _applyRemoteSnapshot(dataJson, opts = {}) {
    if (!dataJson || typeof dataJson !== 'object') return { changed: false };
    const { preserveLocalPendingCatalog = false, isOwnerMerge = false } = opts;
    const allowedKeys = new Set([...Object.values(Store.KEYS), Store.SEQ_KEY]);
    const protectedLocal = new Set([Store.KEYS.USER, Store.KEYS.DEVICE, Store.KEYS.THEME, Store.KEYS.CUSTOM_COLORS, Store.KEYS.SECURITY_LOGS, Store.KEYS.AUDIT_LOGS]);
    const watchKeys = new Set([
      Store.KEYS.PRODUCTS,
      Store.KEYS.CATEGORIES,
      Store.KEYS.WAREHOUSES,
      Store.KEYS.SALES,
      Store.KEYS.TRANSACTIONS,
      Store.KEYS.KARDEX,
      Store.KEYS.KITS,
      Store.KEYS.SUPPLIERS,
      Store.KEYS.SETTINGS,
    ]);
    let changedWatched = false;

    this._applyingRemoteSync = true;
    try {
      Object.entries(dataJson).forEach(([k, v]) => {
        if (!allowedKeys.has(k) || protectedLocal.has(k)) return;
        if (isOwnerMerge && k !== Store.KEYS.SALES && k !== Store.KEYS.TRANSACTIONS && k !== Store.KEYS.KARDEX && k !== Store.KEYS.PRODUCTS && k !== Store.SEQ_KEY) {
          return;
        }
        const prevVal = Store.get(k);
        const prevStr = JSON.stringify(prevVal);
        let nextVal = v;
        if (k === Store.SEQ_KEY && v && typeof v === 'object') {
          const mergedSeq = { ...v };
          if (isOwnerMerge && prevVal && typeof prevVal === 'object') {
            Object.keys(prevVal).forEach((seqKey) => {
              mergedSeq[seqKey] = Math.max(Number(prevVal[seqKey]) || 0, Number(mergedSeq[seqKey]) || 0);
            });
          }
          nextVal = mergedSeq;
        } else if (preserveLocalPendingCatalog && k === Store.KEYS.PRODUCTS && Array.isArray(v)) {
          nextVal = this._applyPendingDeltasLocally(v, Array.isArray(dataJson[Store.KEYS.SALES]) ? dataJson[Store.KEYS.SALES] : []);
        } else if (k === Store.KEYS.SALES && Array.isArray(v)) {
          const deduped = [];
          const seen = new Set();
          const pushSale = (s) => {
            if (!s || typeof s !== 'object') return;
            const key = s.sync_uid ? String(s.sync_uid) : `${s.id ?? ''}|${s.date ?? ''}|${s.total ?? ''}`;
            if (seen.has(key)) return;
            seen.add(key);
            deduped.push(s);
          };
          v.forEach(pushSale);
          if (preserveLocalPendingCatalog) {
            const pending = this._getPendingChildSales();
            pending.forEach((e) => e && e.sale && pushSale(e.sale));
          }
          deduped.sort((a, b) => {
            const ta = Date.parse(String(a.date || '')) || 0;
            const tb = Date.parse(String(b.date || '')) || 0;
            if (ta !== tb) return ta - tb;
            return (Number(a.id) || 0) - (Number(b.id) || 0);
          });
          nextVal = deduped;
        } else if (preserveLocalPendingCatalog && k === Store.KEYS.TRANSACTIONS && Array.isArray(v)) {
          const pending = this._getPendingChildSales();
          if (pending.length > 0) {
            const seenTx = new Set(v.map((t) => (t && t.sync_uid ? String(t.sync_uid) : `${t?.id ?? ''}|${t?.date ?? ''}`)));
            const extraTx = pending
              .map((e) => e && e.transaction)
              .filter((t) => t && (!t.sync_uid || !seenTx.has(String(t.sync_uid))));
            if (extraTx.length > 0) nextVal = [...v, ...extraTx];
          }
        } else if (preserveLocalPendingCatalog && k === Store.KEYS.KARDEX && Array.isArray(v)) {
          const pendingSales = this._getPendingChildSales();
          const pendingOps = this._getPendingChildCatalogOps();
          if (pendingSales.length > 0 || pendingOps.length > 0) {
            const seenKx = new Set(v.map((x) => (x && x.sync_uid ? String(x.sync_uid) : `${x?.id ?? ''}|${x?.date ?? ''}`)));
            const extraKx = [];
            pendingOps.forEach((op) => {
              (Array.isArray(op && op.kardexEntries) ? op.kardexEntries : []).forEach((kx) => {
                if (kx && (!kx.sync_uid || !seenKx.has(String(kx.sync_uid)))) {
                  seenKx.add(String(kx.sync_uid || `${kx.id}|${kx.date}`));
                  extraKx.push(kx);
                }
              });
            });
            pendingSales.forEach((e) => {
              (Array.isArray(e && e.kardexEntries) ? e.kardexEntries : []).forEach((kx) => {
                if (kx && (!kx.sync_uid || !seenKx.has(String(kx.sync_uid)))) {
                  seenKx.add(String(kx.sync_uid || `${kx.id}|${kx.date}`));
                  extraKx.push(kx);
                }
              });
            });
            if (extraKx.length > 0) nextVal = [...v, ...extraKx];
          }
        }
        const nextStr = JSON.stringify(nextVal);
        if (prevStr !== nextStr) {
          Store.set(k, nextVal);
          if (watchKeys.has(k)) changedWatched = true;
        }
      });
    } finally {
      this._applyingRemoteSync = false;
    }

    return { changed: changedWatched };
  },

  _applyPendingDeltasLocally(products, serverSales = []) {
    const pendingOps = this._getPendingChildCatalogOps();
    const pendingSales = this._getPendingChildSales();
    if (!pendingOps.length && !pendingSales.length) return products;
    const clone = products.map((p) => ({ ...p }));

    // 1. Aplicar primero mutaciones de catálogo pendientes (productos creados o reabastecidos por Gerente/Admin offline)
    pendingOps.forEach((op) => {
      const p = op && op.product;
      if (!p || typeof p !== 'object') return;
      const idx = clone.findIndex(
        (cur) => (p.sync_uid && cur.sync_uid && cur.sync_uid === p.sync_uid) || String(cur.id) === String(p.id),
      );
      if (idx !== -1) {
        clone[idx] = { ...clone[idx], ...p };
      } else {
        clone.push({ ...p });
      }
    });

    // 2. Descontar ventas pendientes locales que la nube aún no haya incorporado
    const serverUids = new Set(
      (Array.isArray(serverSales) ? serverSales : []).map((s) => s && s.sync_uid).filter(Boolean)
    );
    pendingSales.forEach((entry) => {
      const uid = entry && entry.sale && entry.sale.sync_uid;
      if (uid && serverUids.has(uid)) return;
      (entry.items || []).forEach((it) => {
        const idx = clone.findIndex((p) => String(p.id) === String(it.productId));
        if (idx !== -1) {
          clone[idx].stock = Math.max(0, Number(clone[idx].stock || 0) - Number(it.quantity || 0));
        }
      });
    });
    return clone;
  },

  async syncPushFromMother({ silent = true } = {}) {
    if (this.getRoleScope() !== 'owner') {
      throw new Error('Solo la Máquina Madre puede publicar el catálogo maestro.');
    }
    if (this._pushTimer) {
      clearTimeout(this._pushTimer);
      this._pushTimer = null;
    }
    const session = await this.ensureValidSession();
    if (!session || !session.access_token) {
      throw new Error('Inicia sesión con tu cuenta titular para sincronizar en la nube.');
    }
    if (navigator.onLine === false) {
      this._emitSyncStatus('offline', 'Sin conexión para subir cambios.');
      return null;
    }

    this._emitSyncStatus('syncing');
    const settings = Store.settings.get() || {};
    let res;
    try {
      res = await this._posSync(
        'sync_push',
        {
          p_business_name: String(settings.businessName || 'Mi Negocio').slice(0, 120),
          p_data_json: this.collectSnapshotData(),
          p_token: null,
          p_fingerprint: this.getDeviceFingerprint(),
        },
        session.access_token,
      );
    } catch (err) {
      const msg = (err && err.message) || 'No se pudo subir la sincronización a la nube.';
      this._emitSyncStatus('error', msg);
      if (!silent) throw new Error(msg);
      return null;
    }
    this._markOwnerDirty(false);
    this._lastSyncAt = new Date().toISOString();
    this._lastServerUpdatedAt = res.updated_at || this._lastSyncAt;
    if (res && res.data_json) {
      const { changed } = this._applyRemoteSnapshot(res.data_json, { isOwnerMerge: true });
      if (changed && this._isSafeToAutoRerender() && typeof Router !== 'undefined') {
        Router.render(Router.currentRoute);
      }
    }
    this._emitSyncStatus('ok', 'Sincronizado');
    return res;
  },

  async syncPullFromCloud({ apply = true, silent = true, forceRender = false } = {}) {
    if (this._syncBusy) return null;
    if (navigator.onLine === false) {
      this._emitSyncStatus('offline', 'Sin conexión');
      return null;
    }
    this._syncBusy = true;
    this._lastPullAttemptMs = Date.now();
    try {
      const session = await this.ensureValidSession();
      const machine = this.getMachineAuth();
      const staff = this.getStaffAuth();
      if (!session && !machine && !staff) return null;

      if (this.getRoleScope() === 'machine') {
        if (this._getPendingChildCatalogOps().length > 0) {
          await this.flushPendingChildCatalogOps({ silent: true });
        }
        if (this._getPendingChildSales().length > 0) {
          await this.flushPendingChildSales({ silent: true });
        }
      }

      if (!silent) this._emitSyncStatus('syncing');
      let res;
      try {
        res = await this._posSync(
          'sync_pull',
          {
            p_token: machine ? machine.token_used : null,
            p_staff_token: staff ? staff.staff_token : null,
            p_fingerprint: (machine && machine.device_fingerprint) || (staff && staff.device_fingerprint) || this.getDeviceFingerprint(),
          },
          session ? session.access_token : null,
        );
      } catch (err) {
        const msg = (err && err.message) || 'No se pudo consultar el catálogo en la nube.';
        this._emitSyncStatus('error', msg);
        if (!silent) throw new Error(msg);
        return null;
      }

      this._lastSyncAt = new Date().toISOString();

      // Si la nube todavía está vacía y este equipo es Madre con datos locales, sembrarla automáticamente
      if (res && res.empty) {
        if (this.getRoleScope() === 'owner' && (Store.products.getAll().length > 0 || Store.sales.getAll().length > 0)) {
          this._syncBusy = false;
          return await this.syncPushFromMother({ silent });
        }
        this._emitSyncStatus('ok', 'Sin datos previos en nube');
        return res;
      }

      const isOwnerDirty = this.getRoleScope() === 'owner' && (this._pushTimer !== null || this._isOwnerDirty());
      const serverTs = res && res.updated_at ? res.updated_at : null;
      const isNewServerData = Boolean(serverTs && serverTs !== this._lastServerUpdatedAt);

      if (apply && res && res.data_json && (forceRender || isNewServerData || this.getRoleScope() === 'machine')) {
        const { changed } = this._applyRemoteSnapshot(res.data_json, {
          preserveLocalPendingCatalog: this.getRoleScope() === 'machine',
          isOwnerMerge: isOwnerDirty,
        });
        this._lastServerUpdatedAt = serverTs;
        if (changed && (forceRender || this._isSafeToAutoRerender()) && typeof Router !== 'undefined' && Router.currentRoute) {
          Router.render(Router.currentRoute);
          if (silent && typeof Components !== 'undefined' && Components.toast) {
            Components.toast(
              this.getRoleScope() === 'machine' ? 'Catálogo actualizado desde la Madre' : 'Ventas e inventario sincronizados',
              'info',
              2500
            );
          }
        }
      } else {
        this._lastServerUpdatedAt = serverTs;
      }

      this._emitSyncStatus('ok', 'Sincronizado');
      return res;
    } finally {
      this._syncBusy = false;
    }
  },

  notifyChildCatalogOp({ op = 'upsert_product', product = null, kardexEntries = [] } = {}) {
    if (this._applyingRemoteSync || !product) return;
    if (!this.hasValidLocalLicense()) return;
    if (this.getRoleScope() !== 'machine') return;

    const user = (typeof Store !== 'undefined' && Store.get(Store.KEYS.USER)) || null;
    const staff = this.getStaffAuth();
    const fp = this.getDeviceFingerprint().slice(0, 12);
    const opUid = `op-${fp}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const queue = this._getPendingChildCatalogOps();
    queue.push({
      op_uid: opUid,
      op,
      product,
      kardexEntries: Array.isArray(kardexEntries) ? kardexEntries : [],
      operator: {
        username: (user && user.username) || (staff && staff.staff_user && staff.staff_user.username) || '',
        role: (user && user.role) || (staff && staff.staff_user && staff.staff_user.role_name) || '',
      },
      queuedAt: new Date().toISOString(),
    });
    this._savePendingChildCatalogOps(queue);
    this._emitSyncStatus('syncing');
    if (navigator.onLine !== false) {
      void this.flushPendingChildCatalogOps({ silent: true });
    } else {
      this._emitSyncStatus('offline');
    }
  },

  async flushPendingChildCatalogOps({ silent = true } = {}) {
    if (this._flushingCatalogPromise) return await this._flushingCatalogPromise;
    this._flushingCatalogPromise = (async () => {
      if (!this._getPendingChildCatalogOps().length) return { sent: 0, remaining: 0 };
      if (navigator.onLine === false) {
        this._emitSyncStatus('offline');
        return { sent: 0, remaining: this._getPendingChildCatalogOps().length };
      }
      const session = await this.ensureValidSession();
      const machine = this.getMachineAuth();
      const staff = this.getStaffAuth();
      if (!session && !machine && !staff) return { sent: 0, remaining: this._getPendingChildCatalogOps().length };

      let sent = 0;
      const failedUids = new Set();
      let latestServerData = null;

      while (true) {
        const liveQueue = this._getPendingChildCatalogOps();
        const entry = liveQueue.find((q) => q && !failedUids.has(q.op_uid));
        if (!entry) break;
        try {
          const res = await this._posSync(
            'sync_child_catalog_op',
            {
              p_token: machine ? machine.token_used : null,
              p_staff_token: staff ? staff.staff_token : null,
              p_fingerprint: (machine && machine.device_fingerprint) || (staff && staff.device_fingerprint) || this.getDeviceFingerprint(),
              p_op_uid: entry.op_uid,
              p_op: entry.op || 'upsert_product',
              p_product: entry.product || null,
              p_kardex: entry.kardexEntries || [],
              p_operator: entry.operator || null,
            },
            session ? session.access_token : null,
          );
          sent++;
          this._lastSyncAt = new Date().toISOString();
          this._lastServerUpdatedAt = (res && res.updated_at) || this._lastSyncAt;
          if (res && res.data_json) latestServerData = res.data_json;

          // Releer cola viva para nunca pisar operaciones encoladas mientras la petición estuvo en vuelo
          let updatedQueue = this._getPendingChildCatalogOps().filter((q) => q && q.op_uid !== entry.op_uid);

          // Si el servidor renumeró un producto creado offline, remapeamos ventas y operaciones pendientes
          if (res && res.id_remap && res.id_remap.oldId !== undefined && res.id_remap.newId !== undefined) {
            const oldId = res.id_remap.oldId;
            const newId = res.id_remap.newId;
            const pendingSales = this._getPendingChildSales();
            if (pendingSales.length > 0) {
              const remappedSales = pendingSales.map((ps) => ({
                ...ps,
                items: (ps.items || []).map((it) => (String(it.productId) === String(oldId) ? { ...it, productId: newId } : it)),
                sale: ps.sale ? {
                  ...ps.sale,
                  items: (ps.sale.items || []).map((it) => (String(it.id) === String(oldId) ? { ...it, id: newId } : it)),
                } : ps.sale,
                kardexEntries: (ps.kardexEntries || []).map((kx) => (String(kx.productId) === String(oldId) ? { ...kx, productId: newId } : kx)),
              }));
              this._savePendingChildSales(remappedSales);
            }
            updatedQueue = updatedQueue.map((q) =>
              q && q.product && String(q.product.id) === String(oldId)
                ? { ...q, product: { ...q.product, id: newId } }
                : q
            );
          }

          this._savePendingChildCatalogOps(updatedQueue);
        } catch (err) {
          const errMsg = (err && err.message) || '';
          if (/permis|solo administrador|gerente|autoriza/i.test(errMsg)) {
            this._emitSyncStatus('error', errMsg);
            const cleaned = this._getPendingChildCatalogOps().filter((q) => q && q.op_uid !== entry.op_uid);
            this._savePendingChildCatalogOps(cleaned);
            if (!silent) throw err;
            continue;
          }
          failedUids.add(entry.op_uid);
          if (!silent) throw err;
        }
      }

      const finalRemaining = this._getPendingChildCatalogOps();
      if (latestServerData) {
        const { changed } = this._applyRemoteSnapshot(latestServerData, {
          preserveLocalPendingCatalog: finalRemaining.length > 0 || this._getPendingChildSales().length > 0,
        });
        if (changed && this._isSafeToAutoRerender() && typeof Router !== 'undefined' && Router.currentRoute) {
          Router.render(Router.currentRoute);
        }
      }
      if (finalRemaining.length === 0) {
        this._emitSyncStatus('ok', 'Catálogo enviado');
      } else {
        this._emitSyncStatus('error', 'Cambios pendientes por enviar');
      }
      return { sent, remaining: finalRemaining.length };
    })();
    try {
      return await this._flushingCatalogPromise;
    } finally {
      this._flushingCatalogPromise = null;
    }
  },

  notifyChildSale({ sale, items = [], transaction = null, kardexEntries = [] } = {}) {
    if (this._applyingRemoteSync || !sale) return;
    if (!this.hasValidLocalLicense()) return;
    if (this.getRoleScope() === 'owner') {
      this._markOwnerDirty(true);
      this.scheduleMotherAutoPush(600);
      return;
    }
    const queue = this._getPendingChildSales();
    const mappedItems = items.map((i) => ({
      productId: i.id,
      quantity: Number(i.qty ?? i.quantity ?? 0) || 0,
    }));
    queue.push({
      sale,
      items: mappedItems,
      transaction,
      kardexEntries,
      queuedAt: new Date().toISOString(),
    });
    this._savePendingChildSales(queue);
    this._emitSyncStatus('syncing');
    if (navigator.onLine !== false) {
      void this.flushPendingChildSales({ silent: true });
    } else {
      this._emitSyncStatus('offline');
    }
  },

  async flushPendingChildSales({ silent = true } = {}) {
    if (this._flushingSalesPromise) return await this._flushingSalesPromise;
    this._flushingSalesPromise = (async () => {
      if (!this._getPendingChildSales().length) return { sent: 0, remaining: 0 };
      if (navigator.onLine === false) {
        this._emitSyncStatus('offline');
        return { sent: 0, remaining: this._getPendingChildSales().length };
      }
      const session = await this.ensureValidSession();
      const machine = this.getMachineAuth();
      const staff = this.getStaffAuth();
      if (!session && !machine && !staff) return { sent: 0, remaining: this._getPendingChildSales().length };

      let sent = 0;
      const failedUids = new Set();
      let latestServerData = null;

      while (true) {
        const liveQueue = this._getPendingChildSales();
        const entry = liveQueue.find((q) => {
          const uid = (q && q.sale && q.sale.sync_uid) || (q && q.queuedAt) || '';
          return q && !failedUids.has(uid);
        });
        if (!entry) break;
        const entryKey = (entry.sale && entry.sale.sync_uid) || entry.queuedAt || '';
        try {
          const res = await this._posSync(
            'sync_child_sale',
            {
              p_token: machine ? machine.token_used : null,
              p_staff_token: staff ? staff.staff_token : null,
              p_fingerprint: (machine && machine.device_fingerprint) || (staff && staff.device_fingerprint) || this.getDeviceFingerprint(),
              p_sale: entry.sale || {},
              p_items: entry.items || [],
              p_tx: entry.transaction || null,
              p_kardex: entry.kardexEntries || [],
            },
            session ? session.access_token : null,
          );
          sent++;
          this._lastSyncAt = new Date().toISOString();
          this._lastServerUpdatedAt = (res && res.updated_at) || this._lastSyncAt;
          if (res && res.data_json) latestServerData = res.data_json;

          const updatedQueue = this._getPendingChildSales().filter((q) => {
            const uid = (q && q.sale && q.sale.sync_uid) || (q && q.queuedAt) || '';
            return q && uid !== entryKey;
          });
          this._savePendingChildSales(updatedQueue);
        } catch (err) {
          failedUids.add(entryKey);
          if (!silent) throw err;
        }
      }

      const finalRemaining = this._getPendingChildSales();
      if (latestServerData) {
        const { changed } = this._applyRemoteSnapshot(latestServerData, {
          preserveLocalPendingCatalog: finalRemaining.length > 0 || this._getPendingChildCatalogOps().length > 0,
        });
        if (changed && this._isSafeToAutoRerender() && typeof Router !== 'undefined' && Router.currentRoute) {
          Router.render(Router.currentRoute);
        }
      }
      if (finalRemaining.length === 0) {
        this._emitSyncStatus('ok', 'Ventas enviadas');
      } else {
        this._emitSyncStatus('error', 'Ventas pendientes por enviar');
      }
      return { sent, remaining: finalRemaining.length };
    })();
    try {
      return await this._flushingSalesPromise;
    } finally {
      this._flushingSalesPromise = null;
    }
  },

  async checkRemoteChanges({ silent = true } = {}) {
    if (this._syncBusy || this._headBusy) return null;
    if (!this.hasValidLocalLicense()) return null;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return null;
    if (navigator.onLine === false) return null;
    this._headBusy = true;
    this._lastHeadCheckMs = Date.now();
    try {
      const session = await this.ensureValidSession();
      const machine = this.getMachineAuth();
      const staff = this.getStaffAuth();
      if (!session && !machine && !staff) return null;

      const head = await this._posSync(
        'sync_head',
        {
          p_token: machine ? machine.token_used : null,
          p_staff_token: staff ? staff.staff_token : null,
          p_fingerprint: (machine && machine.device_fingerprint) || (staff && staff.device_fingerprint) || this.getDeviceFingerprint(),
        },
        session ? session.access_token : null,
      );

      if (!head || head.empty) return head;
      if (head.updated_at && head.updated_at !== this._lastServerUpdatedAt) {
        if (this.getRoleScope() === 'owner' && (this._pushTimer !== null || this._isOwnerDirty())) {
          await this.syncPushFromMother({ silent });
        } else {
          await this.syncPullFromCloud({ apply: true, silent });
        }
      }
      return head;
    } catch (_) {
      return null;
    } finally {
      this._headBusy = false;
    }
  },

  // Sincronización en tiempo real liviana: chequeo de cabecera (~100 B) solo mientras la app está visible.
  startRealtimeSyncLoop() {
    if (!this.hasValidLocalLicense()) return;
    if (!this._syncListenersAttached && typeof window !== 'undefined') {
      this._syncListenersAttached = true;
      window.addEventListener('online', () => {
        void this.manualSyncNow({ silent: true });
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.hasValidLocalLicense()) {
          if (this._getPendingChildSales().length > 0 || this._getPendingChildCatalogOps().length > 0) {
            void this.manualSyncNow({ silent: true });
          } else {
            void this.checkRemoteChanges({ silent: true });
          }
        }
      });
    }
    if (this._headTimer) clearInterval(this._headTimer);
    this._headTimer = setInterval(() => {
      if (!this.hasValidLocalLicense()) return;
      if (document.visibilityState !== 'visible') return;
      if (navigator.onLine === false) return;
      void this.checkRemoteChanges({ silent: true });
    }, 6000);

    if (this._pendingRetryTimer) clearInterval(this._pendingRetryTimer);
    this._pendingRetryTimer = setInterval(() => {
      if (!this.hasValidLocalLicense()) return;
      if (navigator.onLine === false) return;
      if (this._getPendingChildCatalogOps().length > 0) {
        void this.flushPendingChildCatalogOps({ silent: true });
      }
      if (this._getPendingChildSales().length > 0) {
        void this.flushPendingChildSales({ silent: true });
      }
    }, 30000);
    // Primera sincronización al iniciar o abrir el negocio
    void this.syncPullFromCloud({ apply: true, silent: true });
  },

  async manualSyncNow({ silent = false } = {}) {
    if (!this.hasValidLocalLicense()) return null;
    if (this.getRoleScope() === 'owner') {
      if (this._pushTimer !== null || this._isOwnerDirty()) {
        const res = await this.syncPushFromMother({ silent });
        await this.syncPullFromCloud({ apply: true, silent: true, forceRender: true });
        if (!silent && typeof Components !== 'undefined' && Components.toast) {
          Components.toast('Catálogo y ventas sincronizados con la nube.', 'success', 3000);
        }
        return res;
      }
      const pulled = await this.syncPullFromCloud({ apply: true, silent, forceRender: true });
      if (!silent && typeof Components !== 'undefined' && Components.toast) {
        Components.toast('Catálogo y ventas actualizados desde la nube.', 'success', 3000);
      }
      return pulled;
    }
    await this.flushPendingChildCatalogOps({ silent });
    await this.flushPendingChildSales({ silent });
    const pulled = await this.syncPullFromCloud({ apply: true, silent, forceRender: true });
    if (!silent && typeof Components !== 'undefined' && Components.toast) {
      Components.toast('Catálogo actualizado desde la Máquina Madre.', 'success', 3000);
    }
    return pulled;
  },

  async pushSnapshot() {
    const res = await this.syncPushFromMother({ silent: false });
    return res;
  },

  async pullSnapshot() {
    const row = await this.syncPullFromCloud({ apply: true, silent: false, forceRender: true });
    if (!row || row.empty || !row.data_json) {
      throw new Error('Todavía no hay datos publicados por la Máquina Madre en la nube.');
    }
    return row;
  },
};

window.StudioLexairCloud = StudioLexairCloud;
