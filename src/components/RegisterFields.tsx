import type { ReactNode } from 'react';
import '../registro.css';
import { useState } from 'react';
import { CUBA_PREFIX, mobileDigits, passwordMatch, type SignupErrors, type SignupInput } from '../lib/registration';
import { LegalDialog, type LegalDoc } from './LegalDialog';

// Campos del registro profesional: nombre, WhatsApp con prefijo +53, contraseña y confirmación en tiempo real, términos.
// Los errores se muestran al salir del campo o al intentar enviar (showAll).

interface Props {
  values: SignupInput;
  errors: SignupErrors;
  showAll: boolean;
  onChange: (patch: Partial<SignupInput>) => void;
  touched: Set<string>;
  onTouch: (field: string) => void;
}

function Check({ ok }: { ok: boolean }) {
  return (
    <svg className={ok ? 'reg-check reg-check--ok' : 'reg-check reg-check--bad'} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {ok ? (
        <path d="M3.5 8.4 6.6 11.4 12.5 4.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function RegisterFields({ values, errors, showAll, onChange, touched, onTouch }: Props) {
  const [legal, setLegal] = useState<LegalDoc | null>(null);
  const show = (f: string) => (showAll || touched.has(f)) && errors[f as keyof SignupErrors];
  const match = passwordMatch(values.password, values.confirm);
  const controlId: Record<string, string> = { name: 'reg-name', phone: 'reg-phone', confirm: 'reg-confirm' };
  const field = (key: string, label: string, control: ReactNode, hint?: string) => (
    <div className={`reg-field ${show(key) ? 'has-error' : ''}`} key={key}>
      <label className="reg-field__label" htmlFor={controlId[key]}>{label}</label>
      {control}
      {show(key) ? <p className="field-error" id={`reg-${key}-err`}>{errors[key as keyof SignupErrors]}</p> : hint ? <small className="portal-muted">{hint}</small> : null}
    </div>
  );
  return (
    <div className="reg-fields">
      {field('name', 'Nombre completo', (
        <input id="reg-name" value={values.name} autoComplete="name" onChange={(e) => onChange({ name: e.target.value })} onBlur={() => onTouch('name')} aria-invalid={!!show('name')} />
      ))}
      {field('phone', 'WhatsApp', (
        <div className="reg-phone">
          <span className="reg-phone__prefix" aria-hidden="true">{CUBA_PREFIX}</span>
          <input
            id="reg-phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={12}
            value={values.phone}
            placeholder="5 000 0000"
            onChange={(e) => onChange({ phone: mobileDigits(e.target.value) })}
            onBlur={() => onTouch('phone')}
            aria-label="WhatsApp, 8 dígitos sin el prefijo +53"
            aria-invalid={!!show('phone')}
          />
        </div>
      ), 'Móvil cubano de 8 dígitos.')}
      {field('confirm', 'Confirmar contraseña', (
        <div className="reg-confirm">
          <input
            id="reg-confirm"
            type="password"
            autoComplete="new-password"
            value={values.confirm}
            onChange={(e) => onChange({ confirm: e.target.value })}
            onBlur={() => onTouch('confirm')}
            aria-invalid={!!show('confirm')}
          />
          {match !== 'empty' && (
            <span className={match === 'match' ? 'reg-match reg-match--ok' : 'reg-match reg-match--bad'} role="status">
              <Check ok={match === 'match'} />
              {match === 'match' ? 'Coinciden' : 'No coinciden'}
            </span>
          )}
        </div>
      ))}
      <label className="reg-terms">
        <input type="checkbox" checked={values.terms} onChange={(e) => { onChange({ terms: e.target.checked }); onTouch('terms'); }} />
        <span>
          Acepto las{' '}
          <button type="button" className="reg-terms__link" onClick={() => setLegal('condiciones')}>Condiciones del servicio</button> y la{' '}
          <button type="button" className="reg-terms__link" onClick={() => setLegal('privacidad')}>Política de privacidad</button> de StudioLexair.
        </span>
      </label>
      {show('terms') && <p className="field-error">{errors.terms}</p>}
      {legal && <LegalDialog doc={legal} onClose={() => setLegal(null)} />}
    </div>
  );
}
