import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  eventToCombo,
  resetControlBinding,
  setControlBinding,
  type BoundControl,
} from '../lib/controlMap';
import { checkForUpdatesNow } from '../pwa';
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
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  useEffect(() => {
    if (active) {
      setTab(initialTab);
      setTheme(
        typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      );
    } else {
      setQuery('');
      setCapturingId(null);
      setFeedback(null);
      setUpdateMsg(null);
    }
  }, [active, initialTab]);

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

  const versionLabel = (() => {
    try {
      return typeof __APP_VERSION__ === 'string' && __APP_VERSION__ !== 'dev'
        ? __APP_VERSION__
        : 'Entorno local';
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

          <section className="ctrlmap-group">
            <h3>Versión y actualizaciones</h3>
            <div className="ctrlmap-row" style={{ marginTop: '0.4rem' }}>
              <div className="ctrlmap-row__info">
                <strong>Compilación activa</strong>
                <span><code>{versionLabel}</code> · Se aplica dentro de la misma app.</span>
              </div>
              <button
                type="button"
                className="btn btn--primary btn--small"
                onClick={() => {
                  checkForUpdatesNow(true);
                  setUpdateMsg('Comprobando novedades sin cerrar tu sesión actual…');
                }}
              >
                <Icon name="refresh" size={14} /> Buscar actualizaciones
              </button>
            </div>
            {updateMsg && (
              <div className="adm-alert is-ok" role="status" style={{ marginTop: '0.5rem', marginBottom: 0 }}>
                {updateMsg}
              </div>
            )}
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
