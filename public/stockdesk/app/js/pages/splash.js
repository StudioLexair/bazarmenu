/**
 * Splash Screen Page
 * Stock Desk Application
 */

const SplashPage = {
    render() {
        return `
            <div class="sd-boot-splash" role="status" aria-live="polite" aria-label="Iniciando Stock Desk">
                <div class="sd-boot-card animate-scale-in">
                    <div class="sd-boot-emblem" aria-hidden="true">
                        <span class="sd-boot-glow"></span>
                        <svg class="sd-boot-ring" viewBox="0 0 96 96">
                            <circle cx="48" cy="48" r="42" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2.8" />
                            <circle cx="48" cy="48" r="42" fill="none" stroke="#f97316" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="94 172" />
                        </svg>
                        <svg viewBox="0 0 64 64" width="54" height="54" class="sd-boot-logo" aria-hidden="true">
                            <defs>
                                <linearGradient id="sd-spl-bg" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stop-color="#fb923c" />
                                    <stop offset="100%" stop-color="#ea580c" />
                                </linearGradient>
                            </defs>
                            <rect width="64" height="64" rx="16" fill="url(#sd-spl-bg)" />
                            <path d="M32 14L49 23.5V41.5L32 51L15 41.5V23.5L32 14Z" fill="rgba(255,255,255,0.18)" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round" />
                            <path d="M15 23.5L32 33L49 23.5M32 33V51" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
                            <path d="M23.5 18.7L40.5 28.2" stroke="#fed7aa" stroke-width="2" stroke-linecap="round" />
                        </svg>
                    </div>
                    <div>
                        <p class="sd-boot-title">Stock Desk</p>
                        <p class="sd-boot-step">Gestión de inventario inteligente</p>
                    </div>
                    <div class="sd-boot-bar" aria-hidden="true">
                        <span class="sd-boot-fill"></span>
                    </div>
                </div>
            </div>
        `;
    },

    afterRender() {
        setTimeout(() => {
            const splash = document.querySelector('.sd-boot-splash');
            if (splash) {
                splash.classList.add('is-leaving');
                setTimeout(() => Router.navigate('landing'), 300);
            }
        }, 2500);
    }
};

Router.register('splash', () => SplashPage.render());
Router.onAfterRender('splash', () => SplashPage.afterRender());
