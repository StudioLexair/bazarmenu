import { useRef, useState, type FormEvent } from 'react';
import { Honeypot } from '../Honeypot';
import { looksAutomated } from '../../lib/guard';
import { whatsappLink } from '../../content';
import { REQUEST_TYPES, submitRequest, type ClientRequest, type RequestType } from '../../lib/collab';

export interface Upsell {
  id: string;
  title: string;
  detail: string;
  type: RequestType;
}

/** Mejoras sugeridas según el plan actual. Pura y probada. */
export function upsellFor(planCode: string, maintenanceActive: boolean): Upsell[] {
  const list: Upsell[] = [];
  if (planCode === 'basica' || planCode === 'avanzada') {
    list.push({ id: 'bot', title: 'Activar Bot Vendedor IA 24/7', detail: 'Atiende a tus clientes a cualquier hora y toma pedidos.', type: 'upgrade_plan' });
  }
  if (planCode !== 'sistema') {
    list.push({ id: 'sistema', title: 'Añadir Base de Datos y Panel Propio', detail: 'Controla productos, pedidos y clientes desde un panel privado.', type: 'upgrade_plan' });
  }
  if (!maintenanceActive) {
    list.push({ id: 'mantenimiento', title: 'Activar Mantenimiento Mensual', detail: 'Cambios, respaldo y soporte cada mes (opcional).', type: 'mantenimiento' });
  }
  return list;
}

export function requestLabel(type: RequestType): string {
  return REQUEST_TYPES.find((t) => t.id === type)?.label ?? type;
}

export const STATUS_LABEL: Record<ClientRequest['status'], string> = {
  pendiente: 'Pendiente',
  en_proceso: 'En proceso',
  completado: 'Completado',
};

type Feedback = { kind: 'idle' } | { kind: 'sending' } | { kind: 'ok'; text: string } | { kind: 'err'; text: string };

/** Envía una solicitud al panel. Siempre abre WhatsApp al instante (gesto del usuario). */
export function useRequestSender(linkId: string, businessName: string, onSent?: () => void) {
  const [feedback, setFeedback] = useState<Feedback>({ kind: 'idle' });
  const send = async (type: RequestType, title: string, description: string) => {
    const label = requestLabel(type);
    window.open(whatsappLink(`Hola Yolexis, nueva solicitud para ${businessName}: ${label}. ${title}`), '_blank', 'noopener,noreferrer');
    setFeedback({ kind: 'sending' });
    try {
      await submitRequest(linkId, type, title, description);
      setFeedback({ kind: 'ok', text: 'Solicitud enviada. Aparecerá en la lista de abajo.' });
      onSent?.();
    } catch {
      setFeedback({ kind: 'err', text: 'No pudimos guardarla en el panel (sin conexión o error). Ya la enviamos por WhatsApp; confírmala allí.' });
    }
  };
  return { feedback, send, setFeedback };
}

export function RequestForm({ linkId, businessName, onSent }: { linkId: string; businessName: string; onSent?: () => void }) {
  const [type, setType] = useState<RequestType>('ajuste');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const { feedback, send, setFeedback } = useRequestSender(linkId, businessName, onSent);
  const busy = feedback.kind === 'sending';
  const [hp, setHp] = useState('');
  const startedAt = useRef(Date.now());

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setFeedback({ kind: 'err', text: 'Escribe un título de al menos 3 caracteres.' });
      return;
    }
    // Envío automático: no se guarda y no se revela el motivo.
    if (looksAutomated({ honeypot: hp, startedAt: startedAt.current })) return;
    void send(type, title.trim(), description.trim());
    setTitle('');
    setDescription('');
  };

  return (
    <form className="portal-form" onSubmit={onSubmit} aria-label="Nueva solicitud">
      <Honeypot value={hp} onChange={setHp} />
      <div className="portal-form__row">
        <label>
          Tipo
          <select value={type} onChange={(e) => setType(e.target.value as RequestType)}>
            {REQUEST_TYPES.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </label>
        <label>
          Título
          <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Ej.: Cambiar el teléfono de la portada" />
        </label>
      </div>
      <label>
        Detalle (opcional)
        <textarea rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <div className="portal-form__actions">
        <button className="btn btn--primary" type="submit" disabled={busy}>{busy ? 'Enviando…' : 'Enviar solicitud'}</button>
      </div>
      {feedback.kind === 'ok' && <p className="portal-note portal-note--ok" role="status">{feedback.text}</p>}
      {feedback.kind === 'err' && <p className="portal-note portal-note--err" role="alert">{feedback.text}</p>}
    </form>
  );
}

export function RequestList({ rows }: { rows: ClientRequest[] }) {
  if (rows.length === 0) return <p className="portal-muted">Aún no hay solicitudes.</p>;
  return (
    <ul className="req-list">
      {rows.map((r) => (
        <li key={r.id} className="req-list__item">
          <div>
            <strong>{r.title}</strong>
            <span className="portal-muted"> · {requestLabel(r.request_type)}</span>
          </div>
          <span className={`pbadge pbadge--${r.status}`}>{STATUS_LABEL[r.status]}</span>
        </li>
      ))}
    </ul>
  );
}

export function UpsellCards({ planCode, maintenanceActive, linkId, businessName }: { planCode: string; maintenanceActive: boolean; linkId: string; businessName: string }) {
  const items = upsellFor(planCode, maintenanceActive);
  const { feedback, send } = useRequestSender(linkId, businessName);
  if (items.length === 0) return <p className="portal-muted">Ya tienes el plan más completo. Pide cambios cuando los necesites.</p>;
  return (
    <div className="upsell">
      {items.map((u) => (
        <article key={u.id} className="upsell__card">
          <h3>{u.title}</h3>
          <p>{u.detail}</p>
          <button className="btn btn--ghost" type="button" onClick={() => void send(u.type, u.title, u.detail)} disabled={feedback.kind === 'sending'}>
            Hablar por WhatsApp
          </button>
        </article>
      ))}
      {feedback.kind === 'err' && <p className="portal-note portal-note--err" role="alert">{feedback.text}</p>}
    </div>
  );
}
