import { useEffect, useMemo, useState } from 'react';
import {
  eventToCombo,
  resetControlBinding,
  setControlBinding,
  type BoundControl,
} from '../lib/controlMap';
import { Icon } from './Icon';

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
  onClose,
  onExecuted,
}: {
  scopeTitle: string;
  controls: BoundControl[];
  active?: boolean;
  embedded?: boolean;
  onClose?: () => void;
  onExecuted?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [capturingId, setCapturingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!active) {
      setQuery('');
      setCapturingId(null);
      setFeedback(null);
    }
  }, [active]);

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
            <h2>Mapa funcional de controles</h2>
            <span className="badge">{scopeTitle}</span>
          </div>
          <p className="ctrlmap-sub">
            Ejecuta acciones directo desde aquí o personaliza cada atajo para navegar herramientas, panel admin y dashboards.
          </p>
        </div>
        {!embedded && onClose && (
          <button type="button" className="btn btn--ghost btn--small" onClick={onClose} aria-label="Cerrar mapa de controles">
            <Icon name="close" size={14} /> Esc
          </button>
        )}
      </div>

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

      <div className="ctrlmap-foot">
        <span>Las teclas se ignoran automáticamente mientras escribes en formularios.</span>
        <span>Guardado automático local en este navegador</span>
      </div>
    </div>
  );
}

export function ControlMapModal({
  open,
  onClose,
  scopeTitle,
  controls,
}: {
  open: boolean;
  onClose: () => void;
  scopeTitle: string;
  controls: BoundControl[];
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
        onClose={onClose}
        onExecuted={onClose}
      />
    </div>
  );
}
