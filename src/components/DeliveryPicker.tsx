// Selector de entrega para el carrito: municipio o recogida, referencia de entrega y vista previa del texto
// que recibiría el negocio. El costo se suma al total en el componente que lo usa.
import { useState } from 'react';
import { PICKUP_ID, PICKUP_LABEL, buildOrderText, zoneLabel, type DeliveryZone, type OrderLine } from '../lib/delivery';

const REFERENCE_MAX = 200;

export function DeliveryPicker({
  zones, zoneId, onZoneChange, reference, onReferenceChange, lines, subtotalCup, deliveryLabel, feeCup,
}: {
  zones: DeliveryZone[];
  zoneId: string;
  onZoneChange: (id: string) => void;
  reference: string;
  onReferenceChange: (text: string) => void;
  lines: OrderLine[];
  subtotalCup: number;
  deliveryLabel: string | null;
  feeCup: number;
}) {
  const [showPreview, setShowPreview] = useState(false);
  const hasExamples = zones.some((z) => z.is_example);
  const delivering = zoneId !== PICKUP_ID;
  const text = buildOrderText({
    lines,
    subtotalCup,
    delivery: delivering && deliveryLabel ? { label: deliveryLabel, feeCup } : null,
    reference: delivering ? reference : '',
  });

  return (
    <div className="delivery">
      <label className="delivery__field">
        <span>Entrega</span>
        <select value={zoneId} onChange={(e) => onZoneChange(e.target.value)}>
          <option value={PICKUP_ID}>{PICKUP_LABEL}</option>
          {zones.map((z) => <option key={z.id} value={z.id}>{zoneLabel(z)}</option>)}
        </select>
      </label>
      {hasExamples && <p className="portal-muted delivery__note">Tarifas de ejemplo. Se confirman antes de cobrar.</p>}
      {delivering && (
        <label className="delivery__field">
          <span>Referencia de entrega (calle, casa o punto de referencia)</span>
          <input
            type="text"
            value={reference}
            maxLength={REFERENCE_MAX}
            autoComplete="off"
            placeholder="Ej.: casa azul frente al parque"
            onChange={(e) => onReferenceChange(e.target.value)}
          />
        </label>
      )}
      <button type="button" className="btn btn--ghost btn--small" aria-expanded={showPreview} onClick={() => setShowPreview((v) => !v)}>
        {showPreview ? 'Ocultar texto del pedido' : 'Ver texto que recibe el negocio'}
      </button>
      {showPreview && <pre className="order-preview" aria-label="Texto del pedido">{text}</pre>}
    </div>
  );
}
