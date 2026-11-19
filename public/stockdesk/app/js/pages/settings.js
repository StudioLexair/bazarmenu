/**
 * Settings Page
 * Stock Desk Application
 */

const SettingsPage = {
    currencies: [
        { code: 'USD', name: 'Dólar Estadounidense ($)' },
        { code: 'EUR', name: 'Euro (€)' },
        { code: 'CUP', name: 'Peso Cubano (CUP)' },
        { code: 'MLC', name: 'Moneda Libremente Convertible (MLC)' },
        { code: 'MXN', name: 'Peso Mexicano ($)' },
        { code: 'COP', name: 'Peso Colombiano ($)' },
        { code: 'ARS', name: 'Peso Argentino ($)' },
        { code: 'CLP', name: 'Peso Chileno ($)' },
        { code: 'PEN', name: 'Sol Peruano (S/)' },
        { code: 'VES', name: 'Bolívar Venezolano (Bs)' },
        { code: 'BRL', name: 'Real Brasileño (R$)' },
        { code: 'CAD', name: 'Dólar Canadiense ($)' },
        { code: 'GBP', name: 'Libra Esterlina (£)' },
        { code: 'JPY', name: 'Yen Japonés (¥)' },
        { code: 'CNY', name: 'Yuan Chino (¥)' },
        { code: 'RUB', name: 'Rublo Ruso (₽)' },
        { code: 'INR', name: 'Rupia India (₹)' },
        { code: 'AUD', name: 'Dólar Australiano ($)' },
        { code: 'CHF', name: 'Franco Suizo (Fr)' },
        { code: 'DOP', name: 'Peso Dominicano ($)' },
        { code: 'GTQ', name: 'Quetzal Guatemalteco (Q)' },
        { code: 'HNL', name: 'Lempira Hondureño (L)' },
        { code: 'NIO', name: 'Córdoba Nicaragüense (C$)' },
        { code: 'CRC', name: 'Colón Costarricense (₡)' },
        { code: 'PAB', name: 'Balboa Panameño (B/.)' },
        { code: 'PYG', name: 'Guaraní Paraguayo (₲)' },
        { code: 'UYU', name: 'Peso Uruguayo ($)' },
        { code: 'BOB', name: 'Boliviano (Bs.)' }
    ],

    render() {
        const settings = Store.settings.get();
        const products = Store.products.getAll();
        const sales = Store.sales.getAll();
        const device = Store.device.get();
        const aiApiKey = Store.get('stockdesk_ai_apikey') || '';
        
        // Obtener nombre de moneda actual para mostrar en el botón
        const currentCurrency = this.currencies.find(c => c.code === settings.currency) || { name: 'Seleccionar...', code: '' };

        const content = `
            <div class="animate-fade-in max-w-3xl mx-auto">
                <div class="mb-6">
                    <h1 class="text-2xl md:text-3xl font-bold text-slate-900">Configuración</h1>
                    <p class="text-slate-500 text-sm">Personaliza tu aplicación</p>
                </div>

                <!-- Info Card -->
                <div class="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 md:p-8 mb-4 md:mb-6 text-center">
                    <div class="w-16 h-16 md:w-20 md:h-20 bg-gradient-to-br from-orange-400 to-orange-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-orange-500/30">
                        ${Components.icons.package.replace('w-5 h-5', 'w-8 h-8 md:w-10 md:h-10 text-white')}
                    </div>
                    <h2 class="text-xl md:text-2xl font-bold gradient-text mb-2">Stock Desk</h2>
                    ${(() => {
                      const vmState = (typeof StockDeskVersionManager !== 'undefined' && StockDeskVersionManager.getState)
                        ? StockDeskVersionManager.getState()
                        : null;
                      const verText = vmState && vmState.posVersion ? vmState.posVersion : '2026.11.20-sd-pos-v1.0.4';
                      const nativeTag = vmState && vmState.nativePlatform && vmState.nativeVersion
                        ? ` · App ${vmState.nativePlatform === 'windows' ? 'Windows' : 'Android'} v${vmState.nativeVersion}`
                        : '';
                      const buildTag = vmState && vmState.posBuildId && vmState.posBuildId !== '__SD_POS_BUILD_ID__'
                        ? ` (${vmState.posBuildId})`
                        : '';
                      return `<p class="text-slate-500 mb-4 text-sm">Versión ${esc(verText)}${esc(buildTag)}${esc(nativeTag)}</p>`;
                    })()}
                    <div class="flex justify-center gap-3 flex-wrap items-center">
                        <span class="px-3 py-1.5 bg-orange-100 text-orange-600 rounded-full text-sm font-medium">
                            ${products.length} productos
                        </span>
                        <span class="px-3 py-1.5 bg-green-100 text-green-600 rounded-full text-sm font-medium">
                            ${sales.length} ventas
                        </span>
                        <button type="button" onclick="SettingsPage.checkAppUpdates()"
                                class="px-3 py-1.5 rounded-full border border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100 text-sm font-semibold transition">
                            Buscar actualizaciones
                        </button>
                    </div>
                </div>

                <!-- Licencias, Tokens y Equipos -->
                <div class="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden mb-4 md:mb-6">
                    <div class="px-4 md:px-6 py-3 md:py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 class="font-semibold text-slate-900">Licencias, Tokens y Equipos</h3>
                            <p class="text-xs text-slate-500">Gestiona el cupo multi-máquina, tokens SDK y el portal nativo .licencia</p>
                        </div>
                        <button type="button" onclick="SettingsPage.refreshDevicesPanel()"
                                class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition">
                            Actualizar estado
                        </button>
                    </div>
                    <div id="sd-devices-panel" class="p-4 md:p-6">
                        <p class="text-sm text-slate-500">Consultando equipos, cupo y tokens emitidos…</p>
                    </div>
                </div>

                <!-- Controles y Configuración local de StockDesk -->
                <div class="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden mb-4 md:mb-6">
                    <div class="px-4 md:px-6 py-3 md:py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 class="font-semibold text-slate-900">Controles y atajos de StockDesk</h3>
                            <p class="text-xs text-slate-500">Configuración local dentro del POS: color, dispositivo y atajos rápidos</p>
                        </div>
                        <button type="button" onclick="LayoutComponents.openControlsModal('controls')"
                                class="px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition">
                            Configurar controles aquí
                        </button>
                    </div>
                    <div class="p-4 md:p-6 flex flex-wrap gap-2 text-xs text-slate-600">
                        ${(typeof LayoutComponents !== 'undefined' && LayoutComponents.getResolvedControls
                            ? LayoutComponents.getResolvedControls().slice(0, 6).map(c => `<span class="px-2.5 py-1 rounded-md bg-slate-100 font-mono">${esc(c.keyCombo || '—')} · ${esc(c.label)}</span>`).join('')
                            : '<span class="px-2.5 py-1 rounded-md bg-slate-100 font-mono">Alt+M · Controles StockDesk</span>')}
                    </div>
                </div>

                <!-- General Settings -->
                <div class="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden mb-4 md:mb-6">
                    <div class="px-4 md:px-6 py-3 md:py-4 border-b border-slate-100">
                        <h3 class="font-semibold text-slate-900">Configuración General</h3>
                    </div>
                    <div class="p-4 md:p-6 space-y-4 md:space-y-6">
                        <div>
                            <label class="block text-sm font-medium text-slate-700 mb-2">Nombre del Negocio</label>
                            <input type="text" id="business-name" value="${settings.businessName || ''}" 
                                   onchange="SettingsPage.updateSetting('businessName', this.value)"
                                   class="w-full px-4 py-2.5 md:py-3 rounded-xl border border-slate-200 focus:border-orange-500 transition">
                        </div>
                        
                        <!-- Currency Selector - New UI -->
                        <div>
                            <label class="block text-sm font-medium text-slate-700 mb-2">Moneda Principal</label>
                            <button onclick="SettingsPage.openCurrencyModal()" 
                                    class="w-full px-4 py-3 rounded-xl border border-slate-200 hover:border-orange-500 transition text-left flex items-center justify-between bg-slate-50 hover:bg-white">
                                <span class="truncate">${currentCurrency.name}</span>
                                <span class="text-slate-400 ml-2">
                                    ${Components.icons.search}
                                </span>
                            </button>
                            <p class="text-xs text-slate-500 mt-1">Toca para seleccionar o buscar moneda.</p>
                        </div>

                        <div>
                            <label class="block text-sm font-medium text-slate-700 mb-2">Dispositivo</label>
                            <select id="device" onchange="SettingsPage.changeDevice(this.value)"
                                    class="w-full px-4 py-2.5 md:py-3 rounded-xl border border-slate-200 focus:border-orange-500 transition">
                                <option value="desktop" ${device === 'desktop' ? 'selected' : ''}>Escritorio</option>
                                <option value="tablet" ${device === 'tablet' ? 'selected' : ''}>Tablet</option>
                                <option value="mobile" ${device === 'mobile' ? 'selected' : ''}>Móvil</option>
                            </select>
                        </div>
                    </div>
                </div>

                <!-- AI Section -->
                <div class="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden mb-4 md:mb-6">
                    <div class="px-4 md:px-6 py-3 md:py-4 border-b border-slate-100">
                        <h3 class="font-semibold text-slate-900 flex items-center gap-2">
                            ${Components.icons.brain} Asistente IA (GLM)
                        </h3>
                    </div>
                    <div class="p-4 md:p-6 space-y-4">
                        <div>
                            <label class="block text-sm font-medium text-slate-700 mb-2">API Key de GLM (ZhipuAI)</label>
                            <input type="password" id="ai-api-key" value="${aiApiKey}" 
                                   placeholder="Ingresa tu API Key para habilitar IA avanzada"
                                   class="w-full px-4 py-2.5 md:py-3 rounded-xl border border-slate-200 focus:border-orange-500 transition">
                        </div>
                        <div class="flex flex-col sm:flex-row gap-3">
                            <button onclick="SettingsPage.saveAIKey()" 
                                    class="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-lg transition btn-press text-sm">
                                Guardar API Key
                            </button>
                            <a href="https://open.bigmodel.cn" target="_blank" 
                               class="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium rounded-lg transition text-sm text-center">
                                Obtener API Key
                            </a>
                        </div>
                    </div>
                </div>

                <!-- Data Management -->
                <div class="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden mb-6">
                    <div class="px-4 md:px-6 py-3 md:py-4 border-b border-slate-100">
                        <h3 class="font-semibold text-slate-900">Gestión de Datos</h3>
                    </div>
                    <div class="p-4 md:p-6 space-y-4">
                        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <label class="block text-sm font-medium text-slate-700 mb-1">Retención de Historial</label>
                                <p class="text-xs text-slate-500">Borrar logs automáticamente después de:</p>
                            </div>
                            <select id="log-retention" onchange="SettingsPage.updateRetention(this.value)"
                                    class="w-full sm:w-40 px-3 py-2 rounded-xl border border-slate-200 text-sm">
                                <option value="1" ${settings.logRetention === 1 ? 'selected' : ''}>1 día</option>
                                <option value="7" ${settings.logRetention === 7 ? 'selected' : ''}>1 semana</option>
                                <option value="30" ${settings.logRetention === 30 || !settings.logRetention ? 'selected' : ''}>1 mes</option>
                                <option value="90" ${settings.logRetention === 90 ? 'selected' : ''}>3 meses</option>
                                <option value="365" ${settings.logRetention === 365 ? 'selected' : ''}>1 año</option>
                            </select>
                        </div>
                        <hr class="border-slate-100">
                        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 md:p-4 bg-orange-50 border border-orange-100 rounded-xl">
                            <div>
                                <h4 class="font-medium text-slate-900 text-sm md:text-base">Sincronización Madre ↔ Cajas · Studio Lexair</h4>
                                <p class="text-xs md:text-sm text-slate-600">
                                    ${typeof StudioLexairCloud !== 'undefined' && StudioLexairCloud.getRoleScope() === 'machine'
                                        ? 'Caja hija conectada: descarga automáticamente el catálogo de la Madre y envía tus ventas.'
                                        : 'Máquina Madre: publica automáticamente productos, precios y ajustes hacia todas tus cajas Token SDK.'}
                                </p>
                            </div>
                            <div class="flex flex-wrap gap-2">
                                <button onclick="StudioLexairCloud && StudioLexairCloud.manualSyncNow({ silent: false })"
                                        class="px-3.5 py-2 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-lg transition btn-press text-sm">
                                    Sincronizar ahora
                                </button>
                                <button onclick="SettingsPage.restoreFromCloud()"
                                        class="px-3.5 py-2 border border-orange-300 text-orange-700 hover:bg-orange-100 font-medium rounded-lg transition btn-press text-sm">
                                    Descargar de Madre
                                </button>
                            </div>
                        </div>
                        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 md:p-4 bg-slate-50 rounded-xl">
                            <div>
                                <h4 class="font-medium text-slate-900 text-sm md:text-base">Exportar Datos</h4>
                                <p class="text-xs md:text-sm text-slate-500">Descarga todos tus datos en JSON</p>
                            </div>
                            <button onclick="SettingsPage.exportData()" 
                                    class="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white font-medium rounded-lg transition btn-press text-sm">
                                Exportar
                            </button>
                        </div>
                        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 md:p-4 bg-red-50 rounded-xl">
                            <div>
                                <h4 class="font-medium text-slate-900 text-sm md:text-base">Reiniciar Aplicación</h4>
                                <p class="text-xs md:text-sm text-slate-500">Elimina todos los datos y resetea</p>
                            </div>
                            <button onclick="SettingsPage.resetApp()" 
                                    class="px-4 py-2 bg-red-500 hover:bg-red-600 text-white font-medium rounded-lg transition btn-press text-sm">
                                Reiniciar
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Native Container & Proxy Settings (visible inside official Stock Desk app) -->
                ${typeof StudioLexairCloud !== 'undefined' && StudioLexairCloud.getNativeContainerInfo && StudioLexairCloud.getNativeContainerInfo() ? `
                <div class="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden mb-6">
                    <div class="px-4 md:px-6 py-3 md:py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div>
                            <h3 class="font-semibold text-slate-900">Red y Proxy del Contenedor Oficial</h3>
                            <p class="text-xs text-slate-500">Detección automática del proxy del sistema o configuración manual con usuario y contraseña.</p>
                        </div>
                        <button type="button" onclick="window.StockDeskNative && window.StockDeskNative.openProxySettings && window.StockDeskNative.openProxySettings()"
                                class="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition">
                            Configurar Proxy
                        </button>
                    </div>
                </div>` : ''}

                <div class="bg-white rounded-xl shadow-sm border border-slate-100 p-4 md:p-6 text-center">
                    <h3 class="font-semibold text-slate-900 mb-3 md:mb-4">Stock Desk</h3>
                    <p class="text-slate-600 mb-2 text-sm md:text-base">Sistema comercial de punto de venta, inventario y sincronización multi-caja.</p>
                    <p class="text-xs md:text-sm text-slate-400">© 2026 Stock Desk · Producción.</p>
                </div>
            </div>
        `;

        setTimeout(() => {
            if (typeof SettingsPage !== 'undefined' && document.getElementById('sd-devices-panel')) {
                void SettingsPage.refreshDevicesPanel();
            }
        }, 40);

        return LayoutComponents.layout(content, 'settings');
    },

    _esc(val) {
        if (typeof escapeHTML === 'function') return escapeHTML(String(val ?? ''));
        return String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    async refreshDevicesPanel() {
        const box = document.getElementById('sd-devices-panel');
        if (!box) return;
        const lic = Store.get(StudioLexairCloud.LICENSE_KEY) || {};
        const wid = StudioLexairCloud.getDeviceFingerprint();
        const session = StudioLexairCloud.getSessionSync();
        if (!session && lic.roleScope === 'machine') {
            box.innerHTML = `
                <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 mb-4 space-y-1">
                    <p class="font-bold">Caja desbloqueada por Token SDK (${this._esc(lic.tokenUsed || lic.codigo || '')})</p>
                    <p>Este equipo opera vinculado a <strong>${this._esc(lic.planNombre || 'tu negocio')}</strong>. Para emitir o revocar tokens de otras cajas, inicia sesión con la cuenta titular en <code>/stockdesk</code> o desde esta app.</p>
                </div>
                ${this._renderDevicesHtml(null, lic, wid)}
            `;
            return;
        }
        try {
            const ov = await StudioLexairCloud.fetchDevicesOverview();
            box.innerHTML = this._renderDevicesHtml(ov, lic, wid);
        } catch (err) {
            const msg = (err && err.message) || 'No se pudo consultar la nube de equipos.';
            box.innerHTML = `
                <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 mb-3">
                    ${this._esc(msg)}
                </div>
                ${this._renderDevicesHtml(null, lic, wid)}
            `;
        }
    },

    _renderDevicesHtml(ov, lic, wid) {
        const plan = (ov && ov.stockdesk_plan) || lic.stockdeskPlan || 'esencial';
        const planLabel = plan === 'negocio' ? 'Negocio (1 + 10)' : plan === 'profesional' ? 'Profesional (1 + 5)' : 'Esencial (1 + 1)';
        const maxDev = Number((ov && ov.max_devices) || lic.maxDevices || 2);
        const activeDev = Number((ov && ov.active_devices) || lic.activeDevices || 1);
        const devices = Array.isArray(ov && ov.devices) ? ov.devices : [];
        const tokens = Array.isArray(ov && ov.tokens) ? ov.tokens : [];
        const roleScope = (ov && ov.role_scope) || lic.roleScope || 'owner';
        const canManage = roleScope === 'owner' || roleScope === 'admin';
        const daysRem = typeof lic.daysRemaining === 'number' ? lic.daysRemaining : null;
        const bizCode = (ov && ov.business_code) || lic.businessCode || '';
        const canInstallPwa = typeof window !== 'undefined' && Boolean(window.__sdInstallPrompt);

        const devicesHtml = devices.length === 0
            ? '<p class="text-xs text-slate-500 py-2">Este equipo quedará registrado al sincronizar tu sesión con Studio Lexair.</p>'
            : devices.map((d) => {
                const isThis = d.device_fingerprint === wid;
                const activeBadge = d.revoked_at
                    ? '<span class="px-2 py-0.5 rounded bg-red-100 text-red-700 text-[11px] font-semibold">Revocado</span>'
                    : isThis
                        ? '<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[11px] font-semibold">Este equipo</span>'
                        : '<span class="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">Activo</span>';
                return `
                <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-100 bg-slate-50">
                    <div class="min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="font-medium text-sm text-slate-900">${this._esc(d.device_name || 'Equipo')}</span>
                            <span class="text-[11px] uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">${this._esc(d.platform || 'web')}</span>
                            ${activeBadge}
                        </div>
                        <p class="text-[11px] text-slate-500 font-mono mt-0.5 truncate" data-copiable>ID: ${this._esc(d.device_fingerprint)}</p>
                    </div>
                    ${canManage && !d.revoked_at && !isThis ? `
                    <button type="button" onclick="SettingsPage.revokeDevice('${this._esc(d.id)}')"
                            class="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold transition">
                        Revocar
                    </button>` : ''}
                </div>`;
            }).join('');

        const tokensHtml = tokens.length === 0
            ? '<p class="text-xs text-slate-500 py-2">No has emitido tokens SDK adicionales todavía.</p>'
            : tokens.map((t) => {
                const used = Boolean(t.used_at);
                const rev = Boolean(t.revoked_at);
                const exp = t.expires_at ? new Date(t.expires_at) < new Date() : false;
                const stBadge = rev
                    ? '<span class="px-2 py-0.5 rounded bg-red-100 text-red-700 text-[11px] font-semibold">Revocado</span>'
                    : used
                        ? '<span class="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-[11px] font-semibold">Activado</span>'
                        : exp
                            ? '<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-700 text-[11px] font-semibold">Vencido</span>'
                            : '<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[11px] font-semibold">Disponible</span>';
                const digest = String(t.signature_digest || '').slice(0, 18);
                return `
                <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-100 bg-white">
                    <div class="min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                            <code class="text-xs font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded" data-copiable>${this._esc(t.token_code)}</code>
                            ${stBadge}
                            <span class="text-xs text-slate-600">${this._esc(t.label || 'Equipo adicional')}</span>
                        </div>
                        <p class="text-[11px] text-slate-500 mt-1" data-copiable>
                            Firma SHA-256: <span class="font-mono">${this._esc(digest)}…</span> · Plataforma: ${this._esc(t.platform_hint || 'any')}
                        </p>
                    </div>
                    <div class="flex items-center gap-1.5">
                        ${!used && !rev && !exp ? `
                        <button type="button" onclick="SettingsPage.copyToken('${this._esc(t.token_code)}')"
                                class="px-2.5 py-1 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-semibold transition">
                            Copiar
                        </button>` : ''}
                        ${canManage && used && !rev && !exp ? `
                        <button type="button" onclick="SettingsPage.toggleTokenRelink('${this._esc(t.id)}', ${!t.relink_allowed})"
                                class="px-2.5 py-1 rounded-lg border ${t.relink_allowed ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50'} text-xs font-semibold transition">
                            ${t.relink_allowed ? 'Re-enlace activo' : 'Autorizar re-enlace'}
                        </button>` : ''}
                        ${canManage && !rev ? `
                        <button type="button" onclick="SettingsPage.revokeToken('${this._esc(t.id)}')"
                                class="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold transition">
                            Revocar
                        </button>` : ''}
                    </div>
                </div>`;
            }).join('');

        return `
            <div class="space-y-5">
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div class="p-3 rounded-xl bg-orange-50 border border-orange-100">
                        <p class="text-[11px] font-bold uppercase text-orange-700">Plan StockDesk</p>
                        <p class="text-sm font-bold text-slate-900 mt-0.5">${this._esc(planLabel)}</p>
                        <p class="text-xs text-slate-600 mt-0.5">${daysRem !== null ? daysRem + ' días restantes' : 'Acceso verificado'}</p>
                    </div>
                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <p class="text-[11px] font-bold uppercase text-slate-500">Equipos activos</p>
                        <p class="text-sm font-bold text-slate-900 mt-0.5">${activeDev} de ${maxDev} máquinas</p>
                        <p class="text-xs text-slate-500 mt-0.5">Rol: ${this._esc(roleScope === 'owner' ? 'Titular' : roleScope === 'admin' ? 'Admin' : 'Máquina')}</p>
                    </div>
                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <p class="text-[11px] font-bold uppercase text-slate-500">Código corto negocio</p>
                        <p class="text-sm font-mono font-bold text-slate-900 mt-0.5" data-copiable>${this._esc(bizCode || 'Se genera al sincronizar')}</p>
                        <p class="text-[11px] text-slate-500 mt-0.5">Para login de empleados en otro dispositivo</p>
                    </div>
                </div>

                <div>
                    <h4 class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Equipos vinculados (${devices.filter(d => !d.revoked_at).length}/${maxDev})</h4>
                    <div class="space-y-2">${devicesHtml}</div>
                </div>

                ${canManage ? `
                <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div>
                        <h4 class="text-sm font-bold text-slate-900">Emitir token de activación para otro equipo</h4>
                        <p class="text-xs text-slate-500">En la otra caja, PC o tablet, abre <code>/stockdesk/app/</code> (pestaña <strong>Token SDK</strong>) o <code>/stockdesk</code>, pega el token <code>SDK-XXXX-XXXX-XXXX</code> y desbloquéala al instante sin contraseña.</p>
                    </div>
                    <form onsubmit="SettingsPage.issueTokenSubmit(event)" class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input type="text" id="sd-new-token-label" placeholder="Ej: Caja 2, Móvil Almacén" required
                               class="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm">
                        <select id="sd-new-token-platform" class="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm">
                            <option value="any">Cualquier dispositivo</option>
                            <option value="android">Android</option>
                            <option value="windows">Windows</option>
                            <option value="web">Web / PWA</option>
                        </select>
                        <button type="submit" id="sd-issue-token-btn"
                                class="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition">
                            Generar token SDK
                        </button>
                    </form>
                    <div class="space-y-2">${tokensHtml}</div>
                </div>` : ''}

                <form onsubmit="SettingsPage.activateTokenSubmit(event)" class="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                    <h4 class="text-sm font-bold text-slate-900">Activar o cambiar licencia de este equipo con token SDK</h4>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input type="text" id="sd-activate-token" placeholder="SDK-XXXX-XXXX-XXXX" required
                               class="px-3 py-2 rounded-lg border border-slate-200 font-mono text-sm uppercase" data-copiable>
                        <input type="text" id="sd-activate-name" placeholder="Nombre de este equipo"
                               class="px-3 py-2 rounded-lg border border-slate-200 text-sm">
                        <button type="submit"
                                class="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition">
                            Activar en este equipo
                        </button>
                    </div>
                </form>

                <div class="flex flex-wrap gap-2">
                    <button type="button" onclick="SettingsPage.exportSignedLicenseJson()"
                            class="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition">
                        Exportar certificado local (.json)
                    </button>
                    ${canInstallPwa ? `
                    <button type="button" onclick="SettingsPage.installPwa()"
                            class="px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition">
                        Instalar StockDesk (PWA)
                    </button>` : ''}
                    <a href="/stockdesk#descargas-stockdesk" target="_top"
                       class="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition">
                        Descargas Android / Windows
                    </a>
                </div>
            </div>
        `;
    },

    async issueTokenSubmit(e) {
        e.preventDefault();
        const label = document.getElementById('sd-new-token-label')?.value || '';
        const platform = document.getElementById('sd-new-token-platform')?.value || 'any';
        try {
            const res = await StudioLexairCloud.issueMachineToken(label, platform);
            Components.toast('Token emitido: ' + (res && res.token_code ? res.token_code : 'OK'), 'success', 4500);
            await this.refreshDevicesPanel();
        } catch (err) {
            Components.toast((err && err.message) || 'No se pudo emitir el token.', 'error', 4500);
        }
    },

    async activateTokenSubmit(e) {
        e.preventDefault();
        const code = document.getElementById('sd-activate-token')?.value || '';
        const name = document.getElementById('sd-activate-name')?.value || '';
        try {
            await StudioLexairCloud.activateMachineToken(code, name);
            Components.toast('Token activado en este equipo.', 'success', 4000);
            await this.refreshDevicesPanel();
        } catch (err) {
            Components.toast((err && err.message) || 'No se pudo activar el token.', 'error', 4500);
        }
    },

    async copyToken(code) {
        try {
            await navigator.clipboard.writeText(String(code || ''));
            Components.toast('Token copiado: ' + code, 'success', 2500);
        } catch (_) {
            Components.toast('Selecciona el token manualmente para copiarlo.', 'info', 3000);
        }
    },

    async revokeDevice(id) {
        try {
            await StudioLexairCloud.revokeDevice(id);
            Components.toast('Equipo revocado.', 'success', 3000);
            await this.refreshDevicesPanel();
        } catch (err) {
            Components.toast((err && err.message) || 'No se pudo revocar.', 'error', 4000);
        }
    },

    async revokeToken(id) {
        try {
            await StudioLexairCloud.revokeToken(id);
            Components.toast('Token revocado.', 'success', 3000);
            await this.refreshDevicesPanel();
        } catch (err) {
            Components.toast((err && err.message) || 'No se pudo revocar.', 'error', 4000);
        }
    },

    async toggleTokenRelink(id, allow) {
        try {
            await StudioLexairCloud.allowTokenRelink(id, allow);
            Components.toast(
                allow ? 'Re-enlace temporal habilitado en la misma caja (no crea otro equipo).' : 'Re-enlace deshabilitado.',
                'success',
                3500
            );
            await this.refreshDevicesPanel();
        } catch (err) {
            Components.toast((err && err.message) || 'No se pudo actualizar el re-enlace.', 'error', 4000);
        }
    },

    exportSignedLicenseJson() {
        const lic = Store.get(StudioLexairCloud.LICENSE_KEY) || {};
        const wid = StudioLexairCloud.getDeviceFingerprint();
        const payload = {
            format: 'stockdesk-web-token-v1',
            issued_by: 'Studio Lexair',
            user_id: lic.userId || null,
            owner_user_id: lic.ownerUserId || lic.userId || null,
            business_name: lic.planNombre || '',
            plan: lic.stockdeskPlan || 'esencial',
            max_devices: lic.maxDevices || 2,
            device_fingerprint: wid,
            expires_at: lic.serverExpiresAt || (lic.lease && lic.lease.expira) || null,
            exported_at: new Date().toISOString(),
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `stockdesk-licencia-${wid.slice(0, 8)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        Components.toast('Certificado local exportado', 'success');
    },

    async installPwa() {
        const prompt = window.__sdInstallPrompt;
        if (!prompt) {
            Components.toast('Usa el menú del navegador para instalar StockDesk en tu pantalla.', 'info', 3500);
            return;
        }
        prompt.prompt();
        await prompt.userChoice.catch(() => null);
        window.__sdInstallPrompt = null;
        await this.refreshDevicesPanel();
    },

    // Nueva función: Modal de selección de moneda
    openCurrencyModal() {
        const settings = Store.settings.get();
        const selectedCode = settings.currency;

        Components.modal({
            title: 'Seleccionar Moneda',
            content: `
                <div class="space-y-4">
                    <div class="relative">
                        <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                            ${Components.icons.search}
                        </span>
                        <input type="text" id="currency-modal-search" placeholder="Buscar..." 
                               oninput="SettingsPage.filterCurrencyModal(this.value)"
                               class="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 focus:border-orange-500 text-sm">
                    </div>
                    <div id="currency-modal-list" class="max-h-64 overflow-y-auto space-y-1">
                        ${this.renderCurrencyList(selectedCode)}
                    </div>
                </div>
            `,
            confirmText: 'Cancelar', // Botón secundario
            cancelText: '', // Ocultar botón cancelar principal
            onConfirm: () => true // Solo cerrar
        });
    },

    renderCurrencyList(selectedCode, filter = '') {
        const q = filter.toLowerCase();
        const filtered = this.currencies.filter(c => 
            c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
        );

        if (filtered.length === 0) {
            return '<p class="text-center text-slate-400 py-4">No se encontraron monedas</p>';
        }

        return filtered.map(c => `
            <button onclick="SettingsPage.selectCurrency('${c.code}')" 
                    class="w-full text-left p-3 rounded-lg flex items-center justify-between transition ${c.code === selectedCode ? 'bg-orange-50 border border-orange-200' : 'hover:bg-slate-50 border border-transparent'}">
                <div>
                    <p class="font-medium text-slate-900">${c.name}</p>
                    <p class="text-xs text-slate-500">${c.code}</p>
                </div>
                ${c.code === selectedCode ? `<span class="text-orange-500">${Components.icons.check}</span>` : ''}
            </button>
        `).join('');
    },

    filterCurrencyModal(query) {
        const settings = Store.settings.get();
        const listEl = document.getElementById('currency-modal-list');
        if (listEl) {
            listEl.innerHTML = this.renderCurrencyList(settings.currency, query);
        }
    },

    selectCurrency(code) {
        this.updateSetting('currency', code);
        // Cerrar modal actual. Como usamos Components.modal, necesitamos cerrarlo manualmente o re-renderizar
        const modal = document.getElementById('active-modal');
        if (modal) modal.remove();
        Router.navigate('settings'); // Refrescar vista
    },

    updateSetting(key, value) {
        const settings = Store.settings.get();
        settings[key] = value;
        Store.set(Store.KEYS.SETTINGS, settings);
        Components.toast('Configuración guardada', 'success');
    },

    updateRetention(days) {
        const settings = Store.settings.get();
        settings.logRetention = parseInt(days);
        Store.set(Store.KEYS.SETTINGS, settings);
        Store.cleanupLogs();
        Components.toast(`Historial ajustado a ${days} días`, 'success');
    },

    changeDevice(device) {
        Store.device.set(device);
        Components.toast(`Modo ${device} activado`, 'success');
        setTimeout(() => Router.navigate('settings'), 300);
    },

    saveAIKey() {
        const key = document.getElementById('ai-api-key')?.value || '';
        if (typeof AIAssistant !== 'undefined') {
            AIAssistant.setApiKey(key);
        } else {
            Store.set('stockdesk_ai_apikey', key);
        }
        Components.toast(key ? 'API Key guardada' : 'API Key eliminada', 'success');
    },

    async syncToCloud() {
        try {
            if (typeof StudioLexairCloud === 'undefined') throw new Error('Módulo de nube no disponible.');
            Components.toast('Guardando respaldo en Studio Lexair…', 'info', 2500);
            const row = await StudioLexairCloud.pushSnapshot();
            Components.toast('Respaldo guardado en la nube (' + (row && row.business_name ? row.business_name : 'OK') + ')', 'success', 4000);
        } catch (err) {
            Components.toast(err.message || 'No se pudo respaldar en la nube.', 'error', 4500);
        }
    },

    async restoreFromCloud() {
        Components.modal({
            title: 'Restaurar desde Studio Lexair',
            content: '<p>Se reemplazarán los datos locales con tu último respaldo guardado en la nube. ¿Continuar?</p>',
            confirmText: 'Sí, restaurar',
            onConfirm: async () => {
                try {
                    const row = await StudioLexairCloud.pullSnapshot();
                    Components.toast('Respaldo restaurado (' + (row.business_name || 'OK') + '). Recargando…', 'success', 3000);
                    setTimeout(() => window.location.reload(), 600);
                } catch (err) {
                    Components.toast(err.message || 'No se pudo restaurar.', 'error', 4500);
                }
            }
        });
    },

    async checkAppUpdates() {
        if (typeof StockDeskVersionManager === 'undefined' || !StockDeskVersionManager.openManualCheck) {
            Components.toast('El gestor de versiones no está disponible.', 'warning');
            return;
        }
        Components.toast('Comprobando última versión disponible…', 'info', 2200);
        try {
            const st = await StockDeskVersionManager.openManualCheck();
            if (!st.webUpdateAvailable && !st.nativeUpdateAvailable) {
                Components.toast('Stock Desk ya está en su versión más reciente (' + (st.posVersion || '') + ').', 'success', 3500);
            }
        } catch (err) {
            Components.toast((err && err.message) || 'No se pudo consultar actualizaciones.', 'error', 3500);
        }
    },

    exportData() {
        const data = {
            products: Store.products.getAll(),
            sales: Store.sales.getAll(),
            settings: Store.settings.get(),
            exportDate: new Date().toISOString()
        };

        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `stockdesk-backup-${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
        Components.toast('Datos exportados', 'success');
    },

    resetApp() {
        Components.modal({
            title: 'Reiniciar Aplicación',
            content: '<p>Esta acción eliminará <strong>TODOS</strong> los datos. ¿Estás seguro?</p>',
            confirmText: 'Sí, reiniciar',
            type: 'danger',
            onConfirm: () => {
                localStorage.clear();
                Store.init();
                Components.toast('Aplicación reiniciada', 'success');
                window.location.reload();
            }
        });
    }
};

Router.register('settings', () => SettingsPage.render());
