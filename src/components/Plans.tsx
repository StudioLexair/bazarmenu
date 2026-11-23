// Planes compartidos por la portada y /planes: tarjetas, comparativa visual y mantenimiento.
import { useRef, useState } from 'react';
import { GENERIC_LINK, LANDING_RECURRING } from '../landing';
import { BRAND } from '../content';
import {
  PLAN_DETAILS,
  PLAN_FEATURES,
  effectiveInstallmentCup,
  effectivePlanPriceCup,
  formatCup,
  planLink,
  type PlanCode,
  type RepoPlan,
} from '../data/repo';
import { CYCLES, DEFAULT_OPTION, PAY_MODE_LABEL, PLAN_PRICING, type Cycle, type PayMode, type PaymentOption } from '../data/pricing';
import { submitLead } from '../lib/leads';
import { formatReference, type Currency } from '../lib/currency';
import { GlyphTile, PlanArt, StateIcon } from './Art';
import { Icon } from './Icon';
import { Reveal } from './Reveal';
import { CurrencySwitch } from './CurrencyConverter';
import '../plan-destacado.css';

export const PLAN_SHORT: Record<PlanCode, string> = {
  basica: 'Básica',
  avanzada: 'Avanzada',
  bots: 'Bots IA',
  sistema: 'Sistema',
};

/** Texto de una cifra en la moneda elegida (CUP oficial o USD/MLC referencial). `rate` es CUP por una unidad de esa moneda. */
function money(cup: number, currency: Currency, rate?: number): string {
  return currency === 'CUP' ? formatCup(cup) : formatReference(cup, currency, rate);
}

export function PlansPromoBanner({ plans, currency = 'CUP', rate }: { plans: RepoPlan[]; currency?: Currency; rate?: number }) {
  const discounted = plans
    .map((p) => ({ plan: p, eff: effectivePlanPriceCup(p) }))
    .filter((x) => x.eff.hasDiscount);
  if (discounted.length === 0) return null;
  const maxPct = Math.max(...discounted.map((x) => x.eff.discountPct));
  const lowest = discounted.reduce((min, cur) => (cur.eff.finalCup < min.eff.finalCup ? cur : min), discounted[0]);
  const label = discounted.find((x) => x.plan.discount_label)?.plan.discount_label || `${maxPct}% DTO · Hasta el 1 de enero`;

  return (
    <div className="promo-banner" role="status" aria-label={`Oferta activa: ${label}`}>
      <span className="promo-banner__badge">
        <Icon name="sparkle" size={14} /> {label}
      </span>
      <p className="promo-banner__copy">
        Todos los planes con <strong>{maxPct}% de descuento directo</strong> hasta el 1 de enero. Arranca desde{' '}
        <strong>{money(lowest.eff.finalCup, currency, rate)}</strong>{' '}
        <span className="promo-banner__old">(antes {money(lowest.eff.baseCup, currency, rate)})</span>.
      </p>
    </div>
  );
}

export function PlanCard({ plan, currency = 'CUP', rate, option = DEFAULT_OPTION }: { plan: RepoPlan; currency?: Currency; rate?: number; option?: PaymentOption }) {
  // El plan 4 (sistema) va destacado y muestra su lista completa; los demás, tres puntos.
  const full = PLAN_DETAILS[plan.code as PlanCode];
  const featured = Boolean(plan.badge) || Boolean(full);
  const items = full ?? plan.points.slice(0, 3);
  const pricing = PLAN_PRICING[plan.code];
  const cuotas = option.mode === 'cuotas' && pricing;
  const cycle = CYCLES.find((c) => c.id === option.cycle) ?? CYCLES[0];
  const eff = effectivePlanPriceCup(plan);
  const effInicial = pricing ? effectiveInstallmentCup(plan, pricing.inicial) : 0;

  return (
    <article className={`plan${featured ? ' plan--featured' : ''}${full ? ' plan--sistema' : ''}${eff.hasDiscount ? ' plan--promo' : ''}`} aria-labelledby={`plan-${plan.code}`}>
      {(plan.badge || full) && <span className="plan__badge">{plan.badge ?? 'Suite completa'}</span>}
      <PlanArt code={plan.code as PlanCode} />
      <div className="plan__meta-top">
        <p className="plan__number">Plan {plan.position}</p>
        {eff.hasDiscount && (
          <span className="plan__discount-pill" title={plan.discount_label ?? `-${eff.discountPct}% hasta el 1 de enero`}>
            -{eff.discountPct}%
          </span>
        )}
      </div>
      <h3 id={`plan-${plan.code}`}>{plan.name}</h3>
      {cuotas ? (
        <>
          <p className="plan__mode">Pago inicial</p>
          {eff.hasDiscount && effInicial < pricing.inicial && (
            <p className="plan__old-price">
              <del>{money(pricing.inicial, currency, rate)}</del>
              <span>{plan.discount_label ?? `-${eff.discountPct}% hasta el 1 ene`}</span>
            </p>
          )}
          <p className="plan__price">{money(eff.hasDiscount ? effInicial : pricing.inicial, currency, rate)}</p>
          <p className="plan__ref">Luego, cuota {cycle.phrase} de {money(pricing.cuota[cycle.id], currency, rate)} para renovar hosting y dominio.</p>
        </>
      ) : (
        <>
          {eff.hasDiscount && (
            <p className="plan__old-price">
              <del>{money(eff.baseCup, currency, rate)}</del>
              <span>{plan.discount_label ?? `-${eff.discountPct}% hasta el 1 ene`}</span>
            </p>
          )}
          <p className="plan__price">{money(eff.finalCup, currency, rate)}</p>
          {eff.hasDiscount && (
            <p className="plan__saving">Ahorras {money(eff.savingCup, currency, rate)} hasta el 1 de enero</p>
          )}
          {full && pricing && (
            <p className="plan__mode">Pago inicial {money(eff.hasDiscount ? effInicial : pricing.inicial, currency, rate)}</p>
          )}
          {currency !== 'CUP' && (
            <p className="plan__ref">Referencia en {currency}. El precio oficial es {formatCup(eff.finalCup)}.</p>
          )}
        </>
      )}
      <p className="plan__subtitle">{plan.subtitle}</p>
      <ul className={`plan__list${full ? ' plan__list--full' : ''}`}>
        {items.map((p) => (
          <li key={p}>
            <Icon name="check" size={16} />
            <span>{p}</span>
          </li>
        ))}
      </ul>
      <a
        className={`btn ${featured ? 'btn--primary' : 'btn--ghost'} plan__cta`}
        href={planLink(plan, option)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => void submitLead({ source: 'plan', plan_code: plan.code })}
      >
        Solicitar este plan
      </a>
    </article>
  );
}

export function PlanCards({ plans, currency = 'CUP', rate, option = DEFAULT_OPTION }: { plans: RepoPlan[]; currency?: Currency; rate?: number; option?: PaymentOption }) {
  return (
    <Reveal>
      <div className="plans">
        {plans.map((p) => (
          <PlanCard key={p.code} plan={p} currency={currency} rate={rate} option={option} />
        ))}
      </div>
    </Reveal>
  );
}

/** Selector de modalidad: pago único o pago inicial más cuotas, y ciclo de la cuota. */
export function PayModeSwitch({ option, onOptionChange }: { option: PaymentOption; onOptionChange: (o: PaymentOption) => void }) {
  const setMode = (mode: PayMode) => onOptionChange({ ...option, mode });
  const setCycle = (cycle: Cycle) => onOptionChange({ ...option, cycle });
  return (
    <div className="plan-tools__modes">
      <div className="seg" role="radiogroup" aria-label="Modalidad de pago">
          {(['unico', 'cuotas'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={option.mode === m} className={option.mode === m ? 'seg__btn is-on' : 'seg__btn'} onClick={() => setMode(m)}>
              {PAY_MODE_LABEL[m]}
            </button>
          ))}
        </div>
        {option.mode === 'cuotas' && (
          <div className="seg seg--wrap" role="radiogroup" aria-label="Ciclo de la cuota de renovación">
            {CYCLES.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={option.cycle === c.id} className={option.cycle === c.id ? 'seg__btn is-on' : 'seg__btn'} onClick={() => setCycle(c.id)}>
                {c.label}
              </button>
            ))}
          </div>
        )}
        {option.mode === 'cuotas' && (
          <p className="plan-tools__note">Pagas un inicial para empezar. Después, la cuota renueva el hosting y el dominio. <a href="/condiciones">Ver condiciones</a>.</p>
        )}
    </div>
  );
}

/** Conmutador CUP / USD referencial y descarga de la tarjeta vertical de planes (PNG). */
export function PlanToolbar({
  plans, currency, rate, onChange, option = DEFAULT_OPTION, onOptionChange, mlcAvailable = false,
}: {
  plans: RepoPlan[]; currency: Currency; rate?: number; onChange: (c: Currency) => void;
  option?: PaymentOption; onOptionChange?: (o: PaymentOption) => void; mlcAvailable?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const downloadCard = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setBusy(true);
    setError(null);
    try {
      // Carga diferida: el generador de imágenes solo se descarga al pedir la tarjeta.
      const { drawPlansCard, canvasBlob, saveBlob, loadImage } = await import('../lib/canvasCards');
      // Logo real de la cabecera; si no carga, la tarjeta dibuja un monograma propio.
      const logo = await loadImage('/brand/logo-square-256.png').catch(() => null);
      drawPlansCard(canvas, plans, currency, { site: 'studiolexair.ddns.net', whatsapp: BRAND.whatsappDisplay }, rate, option, logo);
      saveBlob(await canvasBlob(canvas, 'image/png'), `planes-studio-lexair-${currency.toLowerCase()}-${option.mode}.png`);
    } catch {
      setError('No pudimos generar la imagen. Prueba con otro navegador.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="plan-tools">
      {onOptionChange && <PayModeSwitch option={option} onOptionChange={onOptionChange} />}
      <CurrencySwitch value={currency} onChange={onChange} mlcAvailable={mlcAvailable} />
      <button className="btn btn--ghost btn--small" type="button" onClick={() => void downloadCard()} disabled={busy}>
        {busy ? 'Generando…' : 'Descargar tarjeta de planes (PNG)'}
      </button>
      {currency !== 'CUP' && rate !== undefined && <p className="plan-tools__note">Tasa de referencia: {rate} CUP por {currency}. Puede cambiar; confirma antes de pagar.</p>}
      {error && <p className="portal-note portal-note--err" role="alert">{error}</p>}
      <canvas ref={canvasRef} hidden aria-hidden="true" />
    </div>
  );
}

const FEATURE_TIPS: Record<string, string> = {
  'Catálogo dinámico y pedidos': 'Tus clientes eligen productos, cantidades y te envían el pedido armado por WhatsApp.',
  'Asistente con IA 24/7': 'Responde dudas, precios y disponibilidad automáticamente incluso de madrugada.',
  'Panel privado de administración': 'Actualizas textos, precios y solicitudes desde una vista privada con tu clave.',
  'Base de datos propia en vivo': 'Controlas inventario, cuentas de equipo o pedidos en tiempo real con respaldo automático.',
  'Instalable como PWA y rápida con conexión lenta': 'Se guarda en la pantalla del teléfono o PC como aplicación sin pasar por tiendas.',
};

// Comparativa visual: checks SVG, signo de suma para lo que se puede añadir y guion para lo que no incluye.
export function PlanCompare({ plans, option = DEFAULT_OPTION }: { plans: RepoPlan[]; option?: PaymentOption }) {
  const [openTip, setOpenTip] = useState<string | null>(null);
  return (
    <div className="pc-wrap" tabIndex={0} role="region" aria-labelledby="pc-title">
      <table className="pc-table">
        <caption id="pc-title" className="sr-only">Comparativa visual de los cuatro planes</caption>
        <thead>
          <tr>
            <th scope="col" className="pc-table__feature">Qué incluye</th>
            {plans.map((p) => {
              const eff = effectivePlanPriceCup(p);
              const inicial = PLAN_PRICING[p.code] ? effectiveInstallmentCup(p, PLAN_PRICING[p.code].inicial) : 0;
              return (
                <th key={p.code} scope="col">
                  <span className="pc-head">
                    <span className="pc-head__name">{PLAN_SHORT[p.code as PlanCode] ?? p.name}</span>
                    <span className="pc-head__price">
                      {option.mode === 'cuotas' && PLAN_PRICING[p.code] ? `Inicial ${formatCup(inicial)}` : formatCup(eff.finalCup)}
                    </span>
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {PLAN_FEATURES.map((row) => {
            const tip = FEATURE_TIPS[row.label];
            const tipShown = tip && openTip === row.label;
            return (
              <tr key={row.label}>
                <th scope="row">
                  <span className="pc-feature-cell">
                    <span>{row.label}</span>
                    {tip && (
                      <button
                        type="button"
                        className="pc-tip-btn"
                        aria-label={`Qué significa ${row.label}`}
                        aria-expanded={Boolean(tipShown)}
                        title={tip}
                        onClick={() => setOpenTip((cur) => (cur === row.label ? null : row.label))}
                      >
                        ?
                      </button>
                    )}
                  </span>
                  {tipShown && <span className="pc-tip-pop" role="note">{tip}</span>}
                </th>
                {plans.map((p) => (
                  <td key={p.code}>
                    <StateIcon state={row.states[p.code as PlanCode]} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <ul className="pc-legend" aria-label="Leyenda">
        <li><StateIcon state="si" /> Incluido</li>
        <li><StateIcon state="extra" /> Se puede sumar después</li>
        <li><StateIcon state="no" /> No incluido</li>
      </ul>
    </div>
  );
}

export function CarePlan() {
  return (
    <aside className="care" aria-label="Mantenimiento mensual opcional">
      <GlyphTile name="refresh" tone="blue" size={24} />
      <div>
        <p className="eyebrow-pill">Opcional</p>
        <h2>¿Prefieres que lo administremos nosotros?</h2>
        <p>{LANDING_RECURRING}</p>
        <ul className="care__chips">
          <li>Actualización de precios</li>
          <li>Fotos y catálogo</li>
          <li>Soporte continuo</li>
        </ul>
        <a className="btn btn--ghost btn--small" href={GENERIC_LINK} target="_blank" rel="noopener noreferrer" onClick={() => void submitLead({ source: 'contacto', message: 'Interés en el mantenimiento mensual opcional' })}>
          Consultar mantenimiento
        </a>
      </div>
    </aside>
  );
}

