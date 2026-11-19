import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  eventToCombo,
  resetControlBinding,
  setControlBinding,
  type BoundControl,
} from '../lib/controlMap';
import {
  applyUpdate,
  checkForUpdatesNow,
  getInstallSnapshot,
  getLatestReleaseSnapshot,
  hasPendingUpdate,
  openInstallModal,
  openUpdateModal,
  resolveAppChannel,
  type UpdateCheckResult,
} from '../pwa';
import { Icon } from './Icon';

export type ControlModalTab = 'controls' | 'settings';

export function ControlMapButton({
  onClick,
  shortcut = 'Alt+M',
  label = 'Controles',
}: {
  onClick: () => void;
  shortcut?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      className="btn btn--ghost btn--small cmdk-trigger"
      onClick={onClick}
      aria-label={`Mapa funcional de controles (${shortcut})`}
      title={`Mapa funcional de controles (${shortcut})`}
    >
      <Icon name="sliders" size={14} />
      <span>{label}</span>
      <span className="cmdk-trigger__kbd" aria-hidden="true">{shortcut}</span>
    </button>
  );
}

export function ControlMapPanel({
  scopeTitle,
  controls,
  active = true,
  embedded = false,
  initialTab = 'controls',
  extraSettings,
  onClose,
  onExecuted,
}: {
  scopeTitle: string;
  controls: BoundControl[];
  active?: boolean;
  embedded?: boolean;
  initialTab?: ControlModalTab;
  extraSettings?: ReactNode;
  onClose?: () => void;
  onExecuted?: () => void;
}) {
  const [tab, setTab] = useState<ControlModalTab>(initialTab);
  const [query, setQuery] = useState('');
  const [capturingId, setCapturingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  );
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(() => {
    if (hasPendingUpdate()) {
      return { status: 'available', notes: getLatestReleaseSnapshot() || undefined };
    }
    return null;
  });

  useEffect(() => {
    if (active) {
      setTab(initialTab);
      setTheme(
        typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      );
      if (hasPendingUpdate()) {
        setUpdateResult({ status: 'available', notes: getLatestReleaseSnapshot() || undefined });
      }
    } else {
      setQuery('');
      setCapturingId(null);
      setFeedback(null);
    }
  }, [active, initialTab]);

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    try {
      const res = await checkForUpdatesNow(true);
      setUpdateResult(res);
    } finally {
      setCheckingUpdate(false);
    }
  };

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (capturingId) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          setCapturingId(null);
          setFeedback('Cambio cancelado.');
          return;
        }
        const combo = eventToCombo(e);
        if (!combo) {
          setFeedback('Usa Alt + letra/número (ej. Alt+Q) o Ctrl+Shift+letra.');
          return;
        }
        const ok = setControlBinding(capturingId, combo, controls.map((c) => c.id));
        if (ok) {
          setFeedback(`Control asignado a ${combo}.`);
          setCapturingId(null);
        } else {
          setFeedback('Combinación reservada por el navegador. Elige otra.');
        }
        return;
      }
      if (!embedded && onClose && e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active, capturingId, controls, embedded, onClose]);

  const setAppTheme = (next: 'dark' | 'light') => {
    setTheme(next);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = next;
    }
    try {
      window.localStorage.setItem('lexair-theme', next);
    } catch {
      /* modo privado */
    }
  };

  const channel = resolveAppChannel();

  const versionLabel = (() => {
    try {
      const ver =
        channel === 'stockdesk-panel'
          ? __SD_PANEL_VERSION__
          : channel === 'stockdesk-web'
            ? __SD_WEB_VERSION__
            : __APP_VERSION__;
      const build =
        channel === 'stockdesk-panel'
          ? __SD_PANEL_BUILD_ID__
          : channel === 'stockdesk-web'
            ? __SD_WEB_BUILD_ID__
            : __APP_BUILD_ID__;
      if (typeof ver === 'string' && ver !== 'dev') {
        return typeof build === 'string' && build !== 'local' ? `${ver} (${build})` : ver;
      }
      return 'Entorno local';
    } catch {
      return 'Entorno local';
    }
  })();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return controls;
    return controls.filter((c) =>
      `${c.group} ${c.label} ${c.description} ${c.keyCombo}`.toLowerCase().includes(q),
    );
  }, [controls, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, BoundControl[]>();
    for (const item of filtered) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return [...map.entries()];
  }, [filtered]);

  return (
    <div className={embedded ? 'ctrlmap-box ctrlmap-box--embedded' : 'ctrlmap-box'}>
      <div className="ctrlmap-head">
        <div>
          <div className="ctrlmap-title">
            <Icon name="sliders" size={18} />
            <h2>{tab === 'settings' ? `Configuración · ${scopeTitle}` : 'Mapa funcional de controles'}</h2>
            <span className="badge">{scopeTitle}</span>
          </div>
          <p className="ctrlmap-sub">
            {tab === 'settings'
              ? `Ajustes propios de ${scopeTitle} sin salir de esta aplicación.`
              : 'Ejecuta acciones directo desde aquí o personaliza cada atajo para navegar sin salir de esta aplicación.'}
          </p>
        </div>
        {!embedded && onClose && (
          <button type="button" className="btn btn--ghost btn--small" onClick={onClose} aria-label="Cerrar mapa de controles">
            <Icon name="close" size={14} /> Esc
          </button>
        )}
      </div>

      {!embedded && (
        <div className="seg" role="tablist" aria-label={`Secciones de configuración de ${scopeTitle}`} style={{ margin: '0 1.25rem 0.65rem', width: 'fit-content' }}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'controls'}
            className={`seg__btn${tab === 'controls' ? ' is-on' : ''}`}
            onClick={() => setTab('controls')}
          >
            Controles y atajos
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'settings'}
            className={`seg__btn${tab === 'settings' ? ' is-on' : ''}`}
            onClick={() => setTab('settings')}
          >
            Configuración de {scopeTitle}
          </button>
        </div>
      )}

      {tab === 'controls' ? (
        <>
          <div className="ctrlmap-tools">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar acción o tecla (ej. Alt+4, StockDesk, Anuncios)…"
              aria-label="Filtrar controles"
            />
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={() => {
                resetControlBinding();
                setCapturingId(null);
                setFeedback('Controles restablecidos a su mapeo original.');
              }}
            >
              <Icon name="refresh" size={14} /> Restablecer todos
            </button>
          </div>

          <div className="ctrlmap-body">
            {feedback && (
              <div className="adm-alert is-ok" role="status" style={{ marginBottom: 0 }}>
                {feedback}
              </div>
            )}

            {grouped.length === 0 ? (
              <p className="adm-empty">No hay controles que coincidan con "{query}".</p>
            ) : (
              grouped.map(([group, list]) => (
                <section key={group} className="ctrlmap-group">
                  <h3>{group}</h3>
                  <ul className="ctrlmap-list">
                    {list.map((ctrl) => {
                      const capturing = capturingId === ctrl.id;
                      return (
                        <li key={ctrl.id} className={`ctrlmap-row${capturing ? ' is-capturing' : ''}`}>
                          <div className="ctrlmap-row__info">
                            <strong>{ctrl.label}</strong>
                            <span>{ctrl.description}</span>
                          </div>
                          <div className="ctrlmap-row__actions">
                            <kbd className="ctrlmap-key">
                              {capturing ? 'Pulsa tecla…' : ctrl.keyCombo || 'Sin asignar'}
                            </kbd>
                            <button
                              type="button"
                              className="btn btn--primary btn--small"
                              onClick={() => {
                                ctrl.onRun();
                                onExecuted?.();
                              }}
                            >
                              Ejecutar
                            </button>
                            <button
                              type="button"
                              className="btn btn--ghost btn--small"
                              onClick={() => {
                                setCapturingId(capturing ? null : ctrl.id);
                                setFeedback(capturing ? null : `Pulsa la nueva combinación para "${ctrl.label}" (Esc para cancelar).`);
                              }}
                            >
                              {capturing ? 'Cancelar' : 'Cambiar'}
                            </button>
                            {ctrl.isCustom && (
                              <button
                                type="button"
                                className="btn btn--ghost btn--small"
                                title="Volver al atajo por defecto"
                                onClick={() => {
                                  resetControlBinding(ctrl.id);
                                  setFeedback(`"${ctrl.label}" volvió a ${ctrl.defaultKey}.`);
                                }}
                              >
                                <Icon name="undo" size={13} />
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
            )}
          </div>
        </>
      ) : (
        <div className="ctrlmap-body" style={{ display: 'grid', gap: '0.95rem' }}>
          <section className="ctrlmap-group">
            <h3>Apariencia de {scopeTitle}</h3>
            <div className="ctrlmap-row" style={{ marginTop: '0.4rem' }}>
              <div className="ctrlmap-row__info">
                <strong>Tema visual</strong>
                <span>Cambia entre modo claro y oscuro sin abandonar esta aplicación.</span>
              </div>
              <div className="seg" role="group" aria-label={`Tema de ${scopeTitle}`}>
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
            </div>
          </section>

          {extraSettings}

          {channel !== 'private' && (
            <section className="ctrlmap-group">
              <h3>Aplicación instalable</h3>
              <div className="ctrlmap-row" style={{ marginTop: '0.4rem' }}>
                <div className="ctrlmap-row__info">
                  <strong>Instalar en este dispositivo</strong>
                  <span>
                    {getInstallSnapshot().installed
                      ? 'Ya está instalada en tu dispositivo.'
                      : 'Ábrela desde tu pantalla de inicio sin barra del navegador.'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn--primary btn--small"
                  onClick={() => {
                    onClose?.();
                    openInstallModal();
                  }}
                >
                  <Icon name="download" size={14} /> Instalar app
                </button>
              </div>
            </section>
          )}

          <section className="ctrlmap-group">
            <h3>Versión y actualizaciones</h3>
            <div className="ctrlmap-update-card" style={{ marginTop: '0.4rem' }}>
              <div className="ctrlmap-update-card__top">
                <div className="ctrlmap-update-card__id">
                  <span className={`ctrlmap-update-badge ${updateResult?.status === 'available' ? 'is-new' : updateResult?.status === 'uptodate' ? 'is-ok' : ''}`}>
                    {checkingUpdate
                      ? 'Comprobando…'
                      : updateResult?.status === 'available'
                        ? 'Nueva versión lista'
                        : updateResult?.status === 'uptodate'
                          ? 'Al día'
                          : 'Lista para comprobar'}
                  </span>
                  <strong>Compilación activa</strong>
                  <span className="ctrlmap-update-card__ver">
                    <code>{versionLabel}</code> · Se aplica sin cerrar tu sesión
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn--primary btn--small"
                  disabled={checkingUpdate}
                  onClick={() => void handleCheckUpdates()}
                >
                  <Icon name="refresh" size={14} /> {checkingUpdate ? 'Comprobando…' : 'Buscar actualizaciones'}
                </button>
              </div>

              {updateResult?.status === 'available' && (
                <div className="ctrlmap-update-panel is-new" role="status">
                  <div className="ctrlmap-update-panel__head">
                    <strong>{updateResult.notes?.title || 'Hay una nueva versión lista para instalar'}</strong>
                    {updateResult.version && <span className="badge">{updateResult.version}</span>}
                  </div>
                  {updateResult.notes?.description && (
                    <p className="ctrlmap-update-panel__desc">{updateResult.notes.description}</p>
                  )}
                  {updateResult.notes?.features && updateResult.notes.features.length > 0 && (
                    <ul className="ctrlmap-update-panel__list">
                      {updateResult.notes.features.slice(0, 3).map((item) => (
                        <li key={item}>
                          <Icon name="check" size={13} /> <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="ctrlmap-update-panel__actions">
                    <button
                      type="button"
                      className="btn btn--primary btn--small"
                      onClick={() => applyUpdate()}
                    >
                      <Icon name="refresh" size={14} /> Actualizar ahora
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--small"
                      onClick={() => {
                        onClose?.();
                        openUpdateModal();
                      }}
                    >
                      Ver panel completo
                    </button>
                  </div>
                </div>
              )}

              {updateResult?.status === 'uptodate' && (
                <div className="ctrlmap-update-panel is-ok" role="status">
                  <div className="ctrlmap-update-panel__head">
                    <strong>Tienes la versión más reciente</strong>
                  </div>
                  <p className="ctrlmap-update-panel__desc">
                    {updateResult.notes?.title
                      ? `${updateResult.notes.title}.`
                      : 'No hay descargas pendientes en este momento.'}
                  </p>
                </div>
              )}

              {updateResult?.status === 'error' && (
                <div className="ctrlmap-update-panel" role="status">
                  <p className="ctrlmap-update-panel__desc">
                    No se pudo consultar el servidor ahora mismo. Inténtalo de nuevo cuando tengas conexión.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      <div className="ctrlmap-foot">
        <span>Las teclas se ignoran automáticamente mientras escribes en formularios.</span>
        <span>Configuración local independiente · sin salir de {scopeTitle}</span>
      </div>
    </div>
  );
}

export function ControlMapModal({
  open,
  onClose,
  scopeTitle,
  controls,
  initialTab = 'controls',
  extraSettings,
}: {
  open: boolean;
  onClose: () => void;
  scopeTitle: string;
  controls: BoundControl[];
  initialTab?: ControlModalTab;
  extraSettings?: ReactNode;
}) {
  if (!open) return null;

  return (
    <div
      className="ctrlmap-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Mapa funcional de controles · ${scopeTitle}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <ControlMapPanel
        scopeTitle={scopeTitle}
        controls={controls}
        active={open}
        initialTab={initialTab}
        extraSettings={extraSettings}
        onClose={onClose}
        onExecuted={onClose}
      />
    </div>
  );
}
