/**
 * Main Application Entry Point
 * Stock Desk Application — Studio Lexair Edition
 */

const App = {
    /** Quita el hash de contraseña de la sesión guardada (M-03). */
    purgarHashDeSesion() {
        const sesion = Store.get(Store.KEYS.USER);
        if (sesion && typeof sesion === 'object' && 'password' in sesion) {
            const { password: _hash, ...limpia } = sesion;
            Store.set(Store.KEYS.USER, limpia);
        }
    },

    hasVerifiedLicense() {
        if (typeof StudioLexairCloud !== 'undefined') {
            return StudioLexairCloud.hasValidLocalLicense();
        }
        return false;
    },

    init() {
        console.log('Stock Desk v2026 - Starting...');

        // Initialize store
        Store.init();

        // Sesiones guardadas antes de M-03 traen el hash: se quita al arrancar.
        this.purgarHashDeSesion();

        // Load saved theme
        this.loadSavedTheme();

        // Initialize router (sin saltar el candado de colaborador)
        Router.init();

        // Initialize AI Assistant (after a delay to not block main thread)
        setTimeout(() => {
            if (typeof AIAssistant !== 'undefined') {
                AIAssistant.init();
            }
        }, 1000);

        // Start & verify server access gate
        void this.start();
    },

    loadSavedTheme() {
        const themeId = Store.get('stockdesk_theme') || 'orange';
        const customColors = Store.get('stockdesk_custom_colors');

        if (themeId === 'custom' && customColors) {
            document.documentElement.style.setProperty('--color-primary', customColors.primary);
            document.documentElement.style.setProperty('--color-secondary', customColors.secondary);
        } else {
            const themes = {
                orange: { primary: '#f97316', secondary: '#ea580c' },
                blue: { primary: '#3b82f6', secondary: '#2563eb' },
                green: { primary: '#22c55e', secondary: '#16a34a' },
                purple: { primary: '#a855f7', secondary: '#9333ea' },
                red: { primary: '#ef4444', secondary: '#dc2626' },
                teal: { primary: '#14b8a6', secondary: '#0d9488' }
            };
            const theme = themes[themeId] || themes.orange;
            document.documentElement.style.setProperty('--color-primary', theme.primary);
            document.documentElement.style.setProperty('--color-secondary', theme.secondary);
        }
    },

    enterAuthorizedRoute() {
        if (typeof StudioLexairCloud !== 'undefined' && typeof StudioLexairCloud.startRealtimeSyncLoop === 'function') {
            StudioLexairCloud.startRealtimeSyncLoop();
        }
        const hash = window.location.hash.slice(1);
        let device = Store.device.get();
        const user = Store.get(Store.KEYS.USER);
        if (!device && user && user.loggedIn && user.remoteStaff) {
            device = window.innerWidth < 769 ? 'mobile' : 'desktop';
            Store.device.set(device);
        }
        if (!device) {
            Router.navigate('device-setup');
            return;
        }
        if (hash && hash !== 'licencia' && Router.routes[hash]) {
            Router.navigate(hash);
            return;
        }
        const users = Store.get(Store.KEYS.USERS) || [];
        if (user && user.loggedIn) {
            if (user.role === 'Cajero' || user.role === 'Vendedor') {
                Router.navigate('sales');
            } else {
                Router.navigate('dashboard');
            }
        } else if (users.length === 0) {
            Router.navigate('login');
        } else {
            Router.navigate('landing');
        }
    },

    async start() {
        if (typeof window.__verifyStockDeskContainer === 'function') {
            const containerOk = await window.__verifyStockDeskContainer();
            if (!containerOk) return;
        }

        const BOOT_MIN_MS = 3200;
        const startedAt = Date.now();
        const stepEl = document.getElementById('sd-boot-step');
        const skipBtn = document.getElementById('sd-boot-skip');
        const splashEl = document.getElementById('sd-boot-splash');

        if (stepEl) stepEl.textContent = 'Iniciando Stock Desk…';
        const t1 = setTimeout(() => {
            if (stepEl) stepEl.textContent = 'Verificando licencia y nube…';
        }, 950);
        const t2 = setTimeout(() => {
            if (stepEl) stepEl.textContent = 'Cargando inventario, ventas y caja…';
        }, 1950);

        let skipped = false;
        let skipResolve = null;
        const skipPromise = new Promise((resolve) => { skipResolve = resolve; });
        if (skipBtn) {
            skipBtn.addEventListener('click', () => {
                skipped = true;
                if (skipResolve) skipResolve();
            }, { once: true });
        }

        const status = typeof StudioLexairCloud !== 'undefined'
            ? await StudioLexairCloud.syncGate()
            : { allowed: false, reason: 'unauthenticated' };

        if (typeof LicenciaPage !== 'undefined') {
            LicenciaPage.gateStatus = status;
        }

        const licensed = Boolean(status && status.allowed && this.hasVerifiedLicense());
        if (licensed && typeof StudioLexairCloud !== 'undefined' && typeof StudioLexairCloud.syncPullFromCloud === 'function') {
            await StudioLexairCloud.syncPullFromCloud({ apply: true, silent: true }).catch(() => null);
        }

        // Una vez verificada la sesión y nube, permitir saltar si aún falta animación
        if (skipBtn) skipBtn.hidden = false;

        const remaining = Math.max(0, BOOT_MIN_MS - (Date.now() - startedAt));
        if (splashEl && remaining > 80 && !skipped) {
            await Promise.race([
                new Promise((resolve) => setTimeout(resolve, remaining)),
                skipPromise
            ]);
        }

        clearTimeout(t1);
        clearTimeout(t2);

        if (splashEl) {
            splashEl.classList.add('is-leaving');
            await new Promise((resolve) => setTimeout(resolve, 260));
        }

        if (!licensed) {
            Router.navigate('licencia', {}, { push: false });
            return;
        }

        this.enterAuthorizedRoute();
    },

    formatCurrency(amount) {
        const settings = Store.settings.get();
        const symbols = { USD: '$', MXN: '$', EUR: '€', COP: '$', CUP: 'CUP ' };
        return `${symbols[settings.currency] || '$'}${amount.toFixed(2)}`;
    },

    formatDate(dateString) {
        const date = new Date(dateString);
        return date.toLocaleDateString('es', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    },

    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }
};

// Start when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    App.init();
    document.addEventListener('keydown', (e) => {
        if (typeof LayoutComponents !== 'undefined' && LayoutComponents.handleKeydown) {
            LayoutComponents.handleKeydown(e);
        }
    }, true);
});

// Expose for debugging
window.App = App;
window.Store = Store;
window.Router = Router;
