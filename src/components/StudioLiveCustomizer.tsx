// Copiloto de diseño en vivo: vista previa a la izquierda (o arriba en móvil) y conversación con Lexair.
// El color principal viaja como la variable CSS --preview-primary; el nombre y el rubro se actualizan al escribir.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { whatsappLink } from '../content';
import { submitLead } from '../lib/leads';
import { DEFAULT_BUSINESS, initialState, respond, rubroOf, RUBROS, summaryOf, cleanName, type CopilotState, type Rubro } from '../lib/copilot';
import { LexairAgent, type ChatMessage } from './LexairAgent';
import '../bento-copiloto.css';

const WELCOME = 'Hola, soy Lexair. Te muestro cómo se vería tu web mientras hablamos. Empecemos: ¿cómo se llama tu negocio?';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function StudioLiveCustomizer({ open, onClose }: Props) {
  const [state, setState] = useState<CopilotState>(initialState);
  const [messages, setMessages] = useState<ChatMessage[]>([{ id: 0, from: 'bot', text: WELCOME }]);
  const [sent, setSent] = useState(false);
  const nextId = useRef(1);
  const closeRef = useRef<HTMLButtonElement>(null);
  const rubro = useMemo(() => rubroOf(state.rubro), [state.rubro]);
  const business = state.business || DEFAULT_BUSINESS;

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const say = (from: ChatMessage['from'], text: string) =>
    setMessages((m) => [...m, { id: nextId.current++, from, text }]);

  const finalize = (s: CopilotState) => {
    const summary = summaryOf(s);
    void submitLead({ source: 'configurador', business: s.business || undefined, phone: `+53 ${s.phone}`, message: `Copiloto de diseño\n${summary}` });
    window.open(whatsappLink(summary), '_blank', 'noopener,noreferrer');
    setSent(true);
    say('bot', 'Ficha enviada. Revisa tu WhatsApp: te respondemos con los pasos y el precio exacto.');
  };

  const handle = (text: string) => {
    if (!text.trim()) return;
    say('user', text);
    const r = respond(text, state);
    setState(r.state);
    say('bot', r.text);
    if (r.action === 'send') finalize(r.state);
  };

  const onColor = (name: string, hex: string) => {
    setState((s) => ({ ...s, color: hex }));
    say('bot', `Color principal: ${name}. Así queda en la vista previa.`);
  };

  const quickDesign = () => {
    if (state.phone) {
      say('user', 'Quiero este diseño exacto');
      finalize(state);
    } else {
      handle('quiero este diseño exacto');
    }
  };

  return (
    <div className="cp-overlay" role="dialog" aria-modal="true" aria-labelledby="cp-title">
      <div className="cp-panel">
        <header className="cp-head">
          <div>
            <p className="eyebrow">Copiloto de diseño</p>
            <h2 id="cp-title">Diseña tu web en vivo</h2>
          </div>
          <button ref={closeRef} type="button" className="cp-close" onClick={onClose} aria-label="Cerrar copiloto">
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="cp-body">
          <section className="cp-stage" aria-label="Vista previa">
            <div className="cp-controls">
              <label>
                Nombre del negocio
                <input
                  value={state.business}
                  maxLength={40}
                  placeholder={DEFAULT_BUSINESS}
                  onChange={(e) => setState((s) => ({ ...s, business: e.target.value.slice(0, 40) }))}
                  onBlur={() => setState((s) => ({ ...s, business: cleanName(s.business) ?? '' }))}
                />
              </label>
              <label>
                Tipo de negocio
                <select value={state.rubro} onChange={(e) => setState((s) => ({ ...s, rubro: e.target.value as Rubro }))}>
                  {RUBROS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              </label>
            </div>

            <div className="cp-preview" style={{ '--preview-primary': state.color } as CSSProperties} data-testid="cp-preview">
              <div className="cp-site__bar">
                <span className="cp-site__logo">{business}</span>
                <span className="cp-site__nav" aria-hidden="true"><i /><i /><i /></span>
              </div>
              <div className="cp-site__hero">
                <h3>{rubro.headline}</h3>
                <p>{business} · {rubro.label}</p>
                <span className="cp-site__cta">{rubro.cta}</span>
              </div>
              <div className="cp-site__grid">
                {rubro.blocks.map((b) => (
                  <div className="cp-site__card" key={b}>
                    <span className="cp-site__dot" aria-hidden="true" />
                    <b>{b}</b>
                  </div>
                ))}
              </div>
            </div>
            <p className="cp-note">Vista previa orientativa. El diseño final se ajusta con tu marca, tus fotos y tus productos.</p>
          </section>

          <section className="cp-talk" aria-label="Conversación">
            <LexairAgent messages={messages} onSend={handle} onColor={onColor} onQuickDesign={quickDesign} busy={sent} />
          </section>
        </div>
      </div>
    </div>
  );
}
