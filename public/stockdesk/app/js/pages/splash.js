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
                        <img src="/stockdesk/assets/icon-192.png" alt="" width="54" height="54" class="sd-boot-logo" decoding="sync" />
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
