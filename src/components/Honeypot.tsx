import type { ChangeEvent } from 'react';
import { HONEYPOT_NAME } from '../lib/guard';

// Campo trampa: fuera de pantalla, sin foco por teclado y oculto para lectores de pantalla.
// Un humano no lo rellena; un bot que rellena todos los campos sí, y el envío se descarta.
export function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' }}>
      <label>
        Empresa (no rellenar)
        <input
          type="text"
          name={HONEYPOT_NAME}
          tabIndex={-1}
          autoComplete="off"
          value={value}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
        />
      </label>
    </div>
  );
}
