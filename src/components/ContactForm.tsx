import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { BRAND, whatsappLink } from '../content';
import { submitLead } from '../lib/leads';
import { RATE_MAX_SENDS, RATE_WINDOW_MS, checkRate, formatWait, registerAttempt } from '../lib/guard';
import { Honeypot } from './Honeypot';

export interface ContactData {
  name: string;
  email: string;
  phone: string;
  message: string;
}

export type ContactErrors = Partial<Record<keyof ContactData, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Validación pura: se puede probar sin renderizar.
export function validateContact(data: ContactData): ContactErrors {
  const errors: ContactErrors = {};
  if (data.name.trim().length < 2) errors.name = 'Indica tu nombre (mínimo 2 caracteres).';
  if (data.email.trim() && !EMAIL_RE.test(data.email.trim())) errors.email = 'El correo no tiene un formato válido.';
  if (data.phone.trim() && !/^[+\d\s()-]{6,20}$/.test(data.phone.trim())) errors.phone = 'El teléfono no tiene un formato válido.';
  if (data.message.trim().length < 10) errors.message = 'Describe tu proyecto con al menos 10 caracteres.';
  return errors;
}

// Construye el texto que se envía por WhatsApp. Solo se incluyen los datos que el usuario escribió.
export function buildWhatsappMessage(data: ContactData): string {
  const lines: string[] = ['Hola, quiero información sobre un proyecto con Studio Lexair.', ''];
  if (data.name.trim()) lines.push(`Nombre: ${data.name.trim()}`);
  if (data.email.trim()) lines.push(`Correo: ${data.email.trim()}`);
  if (data.phone.trim()) lines.push(`Teléfono: ${data.phone.trim()}`);
  lines.push('', data.message.trim());
  return lines.join('\n');
}

type Status = 'idle' | 'invalid' | 'sent' | 'limit';
type Saved = 'pending' | 'saved' | 'queued' | 'rejected';

export function ContactForm() {
  const [data, setData] = useState<ContactData>({ name: '', email: '', phone: '', message: '' });
  const [errors, setErrors] = useState<ContactErrors>({});
  const [status, setStatus] = useState<Status>('idle');
  const [saved, setSaved] = useState<Saved>('pending');
  const [link, setLink] = useState('');
  const [hp, setHp] = useState('');
  const [wait, setWait] = useState('');
  const startedAt = useRef(Date.now());

  const update = (field: keyof ContactData) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setData((d) => ({ ...d, [field]: e.target.value }));
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validateContact(data);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setStatus('invalid');
      return;
    }
    const limit = checkRate('contacto', RATE_MAX_SENDS, RATE_WINDOW_MS);
    if (!limit.allowed) {
      setWait(formatWait(limit.retryInMs));
      setStatus('limit');
      return;
    }
    registerAttempt('contacto', RATE_WINDOW_MS);
    const url = whatsappLink(buildWhatsappMessage(data));
    setLink(url);
    setStatus('sent');
    // WhatsApp se abre dentro del gesto del usuario (el navegador no lo bloquea).
    // El guardado va después: si no hay red, queda en la cola y se envía sola al volver la conexión.
    window.open(url, '_blank', 'noopener,noreferrer');
    setSaved('pending');
    void submitLead({
      source: 'contacto',
      name: data.name,
      email: data.email,
      phone: data.phone,
      message: data.message,
      hp,
      startedAt: startedAt.current,
    }).then((r) => setSaved(r === 'saved' ? 'saved' : r === 'queued' ? 'queued' : 'rejected'));
  };

  return (
    <form className="contact-form" onSubmit={onSubmit} noValidate aria-describedby="contact-privacy">
      <h2>Envíanos un mensaje</h2>

      <Honeypot value={hp} onChange={setHp} />

      <Field id="cf-name" label="Nombre" required error={errors.name}>
        <input id="cf-name" name="name" autoComplete="name" value={data.name} onChange={update('name')} aria-invalid={!!errors.name} aria-describedby={errors.name ? 'cf-name-err' : undefined} />
      </Field>
      <Field id="cf-email" label="Correo electrónico" error={errors.email}>
        <input id="cf-email" name="email" type="email" autoComplete="email" value={data.email} onChange={update('email')} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'cf-email-err' : undefined} />
      </Field>
      <Field id="cf-phone" label="Teléfono (opcional)" error={errors.phone}>
        <input id="cf-phone" name="phone" type="tel" autoComplete="tel" value={data.phone} onChange={update('phone')} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'cf-phone-err' : undefined} />
      </Field>
      <Field id="cf-message" label="Describe tu proyecto" required error={errors.message}>
        <textarea id="cf-message" name="message" rows={5} value={data.message} onChange={update('message')} aria-invalid={!!errors.message} aria-describedby={errors.message ? 'cf-message-err' : undefined} />
      </Field>

      <button type="submit" className="btn btn--whatsapp btn--lg contact-form__submit">
        Enviar por WhatsApp
      </button>

      <div role="status" aria-live="polite" className="form-status">
        {status === 'invalid' && <p className="notice notice--error">Revisa los campos marcados antes de continuar.</p>}
        {status === 'limit' && (
          <p className="notice notice--error">
            Ya enviaste varias consultas hace poco. Vuelve a intentarlo en {wait} o escríbenos directo a {BRAND.whatsappDisplay}.
          </p>
        )}
        {status === 'sent' && (
          <p className="notice notice--success">
            WhatsApp se abrió con tu mensaje para {BRAND.whatsappDisplay}.{' '}
            <a href={link} target="_blank" rel="noopener noreferrer">Abrir de nuevo</a>
            {saved === 'queued' && ' Sin conexión ahora: guardamos tu consulta y se enviará sola cuando vuelva la red.'}
            {saved === 'saved' && ' Tu consulta también quedó registrada.'}
          </p>
        )}
      </div>

      <p id="contact-privacy" className="muted small">
        Tus datos se usan solo para responder tu consulta. Consulta el <a href="/privacidad">aviso de privacidad</a>.
      </p>
    </form>
  );
}

function Field({ id, label, required, error, children }: { id: string; label: string; required?: boolean; error?: string; children: ReactNode }) {
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>
        {label}
        {required && <span className="required" aria-hidden="true"> *</span>}
      </label>
      {children}
      {error && <p id={`${id}-err`} className="field-error">{error}</p>}
    </div>
  );
}
