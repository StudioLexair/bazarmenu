import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { BRAND, whatsappLink } from '../content';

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

type Status = 'idle' | 'invalid' | 'ready';

export function ContactForm() {
  const [data, setData] = useState<ContactData>({ name: '', email: '', phone: '', message: '' });
  const [errors, setErrors] = useState<ContactErrors>({});
  const [status, setStatus] = useState<Status>('idle');
  const [link, setLink] = useState('');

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
    setLink(whatsappLink(buildWhatsappMessage(data)));
    setStatus('ready');
  };

  return (
    <form className="contact-form" onSubmit={onSubmit} noValidate aria-describedby="contact-privacy">
      <h2>Envíanos un mensaje</h2>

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

      <button type="submit" className="btn btn--primary">Preparar mensaje en WhatsApp</button>

      <div role="status" aria-live="polite" className="form-status">
        {status === 'invalid' && <p className="notice notice--error">Revisa los campos marcados antes de continuar.</p>}
        {status === 'ready' && (
          <p className="notice notice--success">
            Tu mensaje está listo. Pulsa el botón para enviarlo por WhatsApp a {BRAND.whatsappDisplay}.{' '}
            <a className="btn btn--whatsapp btn--small" href={link} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
          </p>
        )}
      </div>

      <p id="contact-privacy" className="muted small">
        Este formulario no guarda datos en ningún servidor: al pulsar el botón se abre WhatsApp con tu mensaje.
        Usa solo los datos necesarios para tu consulta. Consulta el <a href="/privacidad">aviso de privacidad</a>.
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
