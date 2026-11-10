// Panel de conversación del copiloto de diseño. Presentacional: la lógica vive en lib/copilot.ts.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { COLOR_WORDS } from '../lib/copilot';

export interface ChatMessage {
  id: number;
  from: 'bot' | 'user';
  text: string;
}

interface Props {
  messages: ChatMessage[];
  onSend: (text: string) => void;
  onColor: (name: string, hex: string) => void;
  onQuickDesign: () => void;
  busy: boolean;
}

export function LexairAgent({ messages, onSend, onColor, onQuickDesign, busy }: Props) {
  const [draft, setDraft] = useState('');
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft('');
    onSend(text);
  };

  return (
    <div className="cp-chat">
      <div className="cp-chat__log" ref={logRef} role="log" aria-live="polite" aria-label="Conversación con el copiloto">
        {messages.map((m) => (
          <p key={m.id} className={`cp-msg cp-msg--${m.from}`}>
            {m.text}
          </p>
        ))}
      </div>
      <div className="cp-chat__swatches" role="group" aria-label="Color principal">
        {Object.entries(COLOR_WORDS).map(([name, hex]) => (
          <button key={name} type="button" className="cp-swatch" style={{ background: hex }} aria-label={`Color ${name}`} title={name} onClick={() => onColor(name, hex)} />
        ))}
      </div>
      <div className="cp-chat__chips">
        <button type="button" className="cp-chip" onClick={() => onSend('es una pizzería')}>Es un restaurante</button>
        <button type="button" className="cp-chip" onClick={() => onSend('se llama Mi Negocio')}>Cambiar nombre</button>
      </div>
      <form className="cp-chat__form" onSubmit={submit}>
        <label className="sr-only" htmlFor="cp-input">Escribe a Lexair</label>
        <input
          id="cp-input"
          value={draft}
          maxLength={300}
          placeholder="Ej.: cámbialo a verde y es una tienda"
          autoComplete="off"
          onChange={(e) => setDraft(e.target.value)}
        />
        <button className="btn btn--ghost" type="submit" disabled={busy || !draft.trim()}>Enviar</button>
      </form>
      <button type="button" className="btn btn--primary btn--block cp-chat__confirm" onClick={onQuickDesign} disabled={busy}>
        Quiero este diseño exacto
      </button>
    </div>
  );
}
