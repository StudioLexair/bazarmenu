import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { whatsappLink } from '../content';
import { resolveBindings, useControlOverrides, type BoundControl } from '../lib/controlMap';
import { applyUpdate, checkForUpdatesNow, openUpdateModal, type UpdateCheckResult } from '../pwa';
import { ControlMapPanel } from './ControlMapModal';
import { Icon } from './Icon';

type ConfigScope = 'global' | 'herramientas' | 'stockdesk';

export function PlatformSettingsPage() {
  const nav = useNavigate();
  const overrides = useControlOverrides();
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  );
  const [scope, setScope] = useState<ConfigScope>('global');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);

  const setAppTheme = (next: 'dark' | 'light') => {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('lexair-theme', next);
    } catch {
      /* sin persistencia */
    }
  };

  const versionLabel = (() => {
    try {
      return typeof __APP_VERSION__ === 'string' && __APP_VERSION__ !== 'dev'
        ? __APP_VERSION__
        : 'Entorno local';
    } catch {
      return 'Entorno local';
    }
  })();

  const globalControls: BoundControl[] = useMemo(
    () =>
      resolveBindings(
        [
          { id: 'global.map', scope: 'global', group: 'Controles generales', label: 'Abrir mapa rápido de controles', description: 'Abre el diálogo de atajos desde cualquier página pública.', defaultKey: 'Alt+M', onRun: () => nav('/configuracion') },
          { id: 'global.search', scope: 'global', group: 'Controles generales', label: 'Abrir buscador rápido', description: 'Busca secciones, rubros, demos o herramientas al instante.', defaultKey: 'Alt+K', onRun: () => nav('/') },
          { id: 'global.planes', scope: 'global', group: 'Navegación', label: 'Ir a Planes y Herramientas', description: 'Abre precios CUP, comparativa, simulador y calculadora.', defaultKey: 'Alt+P', onRun: () => nav('/planes') },
          { id: 'global.repo', scope: 'global', group: 'Navegación', label: 'Ir al Repositorio en vivo', description: 'Abre las demos y proyectos en vivo de Studio Lexair.', defaultKey: 'Alt+R', onRun: () => nav('/#repositorio') },
          { id: 'global.stockdesk', scope: 'global', group: 'Herramientas', label: 'Abrir producto StockDesk', description: 'Inventario, ventas, planes CUP, descargas y acceso 3 meses.', defaultKey: 'Alt+S', onRun: () => nav('/stockdesk') },
          { id: 'global.colab', scope: 'global', group: 'Portales', label: 'Ir a Portal de Colaboradores', description: 'Seguimiento de proyecto, analíticas y código LEX.', defaultKey: 'Alt+C', onRun: () => nav('/colaboradores') },
          { id: 'global.emb', scope: 'global', group: 'Portales', label: 'Ir a Programa de Embajadores', description: 'Comisiones, enlaces /r/ y kit 9:16.', defaultKey: 'Alt+E', onRun: () => nav('/embajadores') },
          { id: 'global.wa', scope: 'global', group: 'Contacto', label: 'Escribir por WhatsApp', description: 'Abre conversación directa con Studio Lexair.', defaultKey: 'Alt+W', onRun: () => window.open(whatsappLink('Hola, vengo desde Configuración de StudioLexair.'), '_blank', 'noopener,noreferrer') },
        ],
        overrides,
      ),
    [nav, overrides],
  );

  const toolControls: BoundControl[] = useMemo(
    () =>
      resolveBindings(
        [
          { id: 'tool.diag', scope: 'herramientas', group: 'Herramientas de /planes', label: 'Diagnóstico en 3 pasos', description: 'Abre la herramienta de diagnóstico rápido en /planes.', defaultKey: 'Alt+1', onRun: () => nav('/planes#comparativa-herramientas') },
          { id: 'tool.espejo', scope: 'herramientas', group: 'Herramientas de /planes', label: 'Simulador en vivo', description: 'Prueba la consola del dueño frente a la tienda del cliente.', defaultKey: 'Alt+2', onRun: () => nav('/planes#comparativa-herramientas') },
          { id: 'tool.calc', scope: 'herramientas', group: 'Herramientas de /planes', label: 'Calculadora de retorno', description: 'Estima ventas y recuperación según tus consultas.', defaultKey: 'Alt+3', onRun: () => nav('/planes#comparativa-herramientas') },
          { id: 'tool.vista', scope: 'herramientas', group: 'Herramientas de /planes', label: 'Vista con tu nombre', description: 'Previsualiza la web personalizada con el nombre de tu negocio.', defaultKey: 'Alt+4', onRun: () => nav('/planes#comparativa-herramientas') },
          { id: 'tool.quote', scope: 'herramientas', group: 'Acciones en /planes', label: 'Ir a Cotización oficial', description: 'Salta directo al generador de folio de cotización.', defaultKey: 'Alt+Q', onRun: () => nav('/planes#cotizar') },
          { id: 'tool.map', scope: 'herramientas', group: 'Acciones en /planes', label: 'Abrir mapa de herramientas', description: 'Abre el diálogo de controles de herramientas en /planes.', defaultKey: 'Alt+T', onRun: () => nav('/planes#comparativa-herramientas') },
        ],
        overrides,
      ),
    [nav, overrides],
  );

  const stockDeskControls: BoundControl[] = useMemo(
    () =>
      resolveBindings(
        [
          { id: 'sd.map', scope: 'stockdesk', group: 'Controles StockDesk', label: 'Abrir mapa de controles StockDesk', description: 'Ejecuta o personaliza atajos dentro de /stockdesk.', defaultKey: 'Alt+M', onRun: () => nav('/stockdesk') },
          { id: 'sd.mod.inventario', scope: 'stockdesk', group: 'Módulos StockDesk', label: 'Mostrar módulo Inventario', description: 'Kardex, existencias y catálogo multi-moneda.', defaultKey: 'Alt+1', onRun: () => nav('/stockdesk#producto-stockdesk') },
          { id: 'sd.mod.ventas', scope: 'stockdesk', group: 'Módulos StockDesk', label: 'Mostrar módulo Ventas', description: 'Caja del turno, cajeros y control por rol.', defaultKey: 'Alt+2', onRun: () => nav('/stockdesk#producto-stockdesk') },
          { id: 'sd.mod.reportes', scope: 'stockdesk', group: 'Módulos StockDesk', label: 'Mostrar módulo Reportes', description: 'Balance diario, proveedores y cierre de caja.', defaultKey: 'Alt+3', onRun: () => nav('/stockdesk#producto-stockdesk') },
          { id: 'sd.billing', scope: 'stockdesk', group: 'Planes y acceso', label: 'Cambiar ciclo de pago', description: 'Alterna Mensual, 3 meses, 6 meses, Anual y Pago único en /stockdesk.', defaultKey: 'Alt+T', onRun: () => nav('/stockdesk#planes-stockdesk') },
          { id: 'sd.plans', scope: 'stockdesk', group: 'Planes y acceso', label: 'Ir a Planes StockDesk', description: 'Esencial, Profesional y Negocio con BD privada aparte en USD y CUP.', defaultKey: 'Alt+P', onRun: () => nav('/stockdesk#planes-stockdesk') },
          { id: 'sd.access', scope: 'stockdesk', group: 'Planes y acceso', label: 'Ir a Acceso 3 meses y tokens', description: 'Acceso de colaboradores, tokens multi-equipo y descargas.', defaultKey: 'Alt+A', onRun: () => nav('/stockdesk#acceso-stockdesk') },
          { id: 'sd.inquiry', scope: 'stockdesk', group: 'Planes y acceso', label: 'Ir a Consulta de disponibilidad', description: 'Prepara consulta por WhatsApp o correo.', defaultKey: 'Alt+Q', onRun: () => nav('/stockdesk#consulta-stockdesk') },
        ],
        overrides,
      ),
    [nav, overrides],
  );

  const activeControls =
    scope === 'herramientas' ? toolControls : scope === 'stockdesk' ? stockDeskControls : globalControls;
  const activeScopeTitle =
    scope === 'herramientas'
      ? 'Herramientas (/planes)'
      : scope === 'stockdesk'
        ? 'StockDesk (/stockdesk)'
        : 'Web y navegación';

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="eyebrow">Configuración de la plataforma</p>
          <h1>
            Ajustes y controles <span className="accent">a tu medida</span>
          </h1>
          <p className="lead">
            Personaliza la apariencia, comprueba actualizaciones de la web y configura el mapa funcional de controles y atajos.
          </p>
        </div>
      </section>

      <section className="section" aria-label="Preferencias generales">
        <div className="container cfg-stack">
          <div className="grid grid-2">
            <article className="card cfg-card">
              <div className="cfg-card__head">
                <Icon name={theme === 'dark' ? 'moon' : 'sun'} size={20} />
                <h2>Apariencia</h2>
              </div>
              <p className="adm-small adm-muted">
                Cambia entre el tema oscuro por defecto y el modo claro. Se guarda automáticamente en este navegador.
              </p>
              <div className="seg" role="group" aria-label="Tema de la plataforma">
                <button
                  type="button"
                  className={`seg__btn${theme === 'dark' ? ' is-on' : ''}`}
                  aria-pressed={theme === 'dark'}
                  onClick={() => setAppTheme('dark')}
                >
                  <Icon name="moon" size={14} /> Oscuro
                </button>
                <button
                  type="button"
                  className={`seg__btn${theme === 'light' ? ' is-on' : ''}`}
                  aria-pressed={theme === 'light'}
                  onClick={() => setAppTheme('light')}
                >
                  <Icon name="sun" size={14} /> Claro
                </button>
              </div>
            </article>

            <article className="card cfg-card">
              <div className="cfg-card__head">
                <Icon name="refresh" size={20} />
                <h2>Versión y actualizaciones</h2>
              </div>
              <p className="adm-small adm-muted">
                Compilación activa: <code>{versionLabel}</code>. Los avisos de actualización detectan novedades sin recargar datos privados.
              </p>
              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn--primary btn--small"
                  disabled={checkingUpdate}
                  onClick={() => {
                    setCheckingUpdate(true);
                    void checkForUpdatesNow(true)
                      .then((res) => setUpdateResult(res))
                      .finally(() => setCheckingUpdate(false));
                  }}
                >
                  <Icon name="refresh" size={14} /> {checkingUpdate ? 'Comprobando…' : 'Buscar actualizaciones'}
                </button>
                {updateResult?.status === 'available' && (
                  <>
                    <button type="button" className="btn btn--primary btn--small" onClick={() => applyUpdate()}>
                      Actualizar ahora
                    </button>
                    <button type="button" className="btn btn--ghost btn--small" onClick={() => openUpdateModal()}>
                      Ver novedades
                    </button>
                  </>
                )}
                <Link className="btn btn--ghost btn--small" to="/planes">
                  Moneda y planes CUP
                </Link>
              </div>
              {updateResult && (
                <p className="adm-small adm-muted" role="status" style={{ margin: 0 }}>
                  {updateResult.status === 'available'
                    ? `Nueva versión disponible${updateResult.version ? ` (${updateResult.version})` : ''}. Puedes aplicarla ahora sin perder tu sesión.`
                    : updateResult.status === 'uptodate'
                      ? 'Tienes la versión más reciente instalada.'
                      : 'No se pudo consultar el servidor en este momento.'}
                </p>
              )}
            </article>
          </div>

          <article className="card cfg-card" aria-labelledby="cfg-controls-heading">
            <div className="cfg-card__head-row">
              <div>
                <h2 id="cfg-controls-heading">Controles y mapeo de teclado</h2>
                <p className="adm-small adm-muted" style={{ margin: '0.25rem 0 0' }}>
                  Cada sección cuenta con su mapa independiente dentro de su barra o menú (Herramientas, StockDesk, /admin, Colaboradores y Embajadores).
                </p>
              </div>
              <div className="seg" role="tablist" aria-label="Ámbito de controles">
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === 'global'}
                  className={`seg__btn${scope === 'global' ? ' is-on' : ''}`}
                  onClick={() => setScope('global')}
                >
                  Web general
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === 'herramientas'}
                  className={`seg__btn${scope === 'herramientas' ? ' is-on' : ''}`}
                  onClick={() => setScope('herramientas')}
                >
                  Herramientas (/planes)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === 'stockdesk'}
                  className={`seg__btn${scope === 'stockdesk' ? ' is-on' : ''}`}
                  onClick={() => setScope('stockdesk')}
                >
                  StockDesk
                </button>
              </div>
            </div>

            <ControlMapPanel
              scopeTitle={activeScopeTitle}
              controls={activeControls}
              embedded
            />
          </article>
        </div>
      </section>
    </>
  );
}
