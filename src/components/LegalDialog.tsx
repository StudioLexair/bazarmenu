// Condiciones y política de privacidad dentro de la misma página (no abren otra pestaña).
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ConditionsPage, PrivacyPage } from '../Pages';
import { useBackClose } from '../lib/backClose';
import '../legal-dialog.css';

export type LegalDoc = 'condiciones' | 'privacidad';

const TITLE: Record<LegalDoc, string> = { condiciones: 'Condiciones del servicio', privacidad: 'Política de privacidad' };

export function LegalDialog({ doc, onClose }: { doc: LegalDoc; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useBackClose(true, onClose);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return createPortal(
    <div className="legal-dialog" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="legal-dialog__panel" role="dialog" aria-modal="true" aria-labelledby="legal-dialog-title">
        <header className="legal-dialog__head">
          <button ref={closeRef} type="button" className="legal-dialog__back" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Volver
          </button>
          <h2 id="legal-dialog-title">{TITLE[doc]}</h2>
        </header>
        <div className="legal-dialog__body">
          {doc === 'condiciones' ? <ConditionsPage /> : <PrivacyPage />}
        </div>
      </div>
    </div>,
    document.body,
  );
}
