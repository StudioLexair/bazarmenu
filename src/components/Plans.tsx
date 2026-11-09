// Planes compartidos por la portada y /planes: tarjetas, comparativa visual y mantenimiento.
import { GENERIC_LINK, LANDING_RECURRING } from '../landing';
import { PLAN_FEATURES, formatCup, planLink, type PlanCode, type RepoPlan } from '../data/repo';
import { submitLead } from '../lib/leads';
import { GlyphTile, PlanArt, StateIcon } from './Art';
import { Icon } from './Icon';
import { Reveal } from './Reveal';

export const PLAN_SHORT: Record<PlanCode, string> = {
  basica: 'Básica',
  avanzada: 'Avanzada',
  bots: 'Bots IA',
  sistema: 'Sistema',
};

export function PlanCard({ plan }: { plan: RepoPlan }) {
  const featured = Boolean(plan.badge);
  return (
    <article className={`plan${featured ? ' plan--featured' : ''}`} aria-labelledby={`plan-${plan.code}`}>
      {plan.badge && <span className="plan__badge">{plan.badge}</span>}
      <PlanArt code={plan.code as PlanCode} />
      <p className="plan__number">Plan {plan.position}</p>
      <h3 id={`plan-${plan.code}`}>{plan.name}</h3>
      <p className="plan__price">{formatCup(plan.price_cup)}</p>
      <p className="plan__subtitle">{plan.subtitle}</p>
      <ul className="plan__list">
        {plan.points.slice(0, 3).map((p) => (
          <li key={p}>
            <Icon name="check" size={16} />
            <span>{p}</span>
          </li>
        ))}
      </ul>
      <a
        className={`btn ${featured ? 'btn--primary' : 'btn--ghost'} plan__cta`}
        href={planLink(plan)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => void submitLead({ source: 'plan', plan_code: plan.code })}
      >
        Solicitar este plan
      </a>
    </article>
  );
}

export function PlanCards({ plans }: { plans: RepoPlan[] }) {
  return (
    <Reveal>
      <div className="plans">
        {plans.map((p) => (
          <PlanCard key={p.code} plan={p} />
        ))}
      </div>
    </Reveal>
  );
}

// Comparativa visual: checks SVG, signo de suma para lo que se puede añadir y guion para lo que no incluye.
export function PlanCompare({ plans }: { plans: RepoPlan[] }) {
  return (
    <div className="pc-wrap" tabIndex={0} role="region" aria-labelledby="pc-title">
      <table className="pc-table">
        <caption id="pc-title" className="sr-only">Comparativa visual de los cuatro planes</caption>
        <thead>
          <tr>
            <th scope="col" className="pc-table__feature">Qué incluye</th>
            {plans.map((p) => (
              <th key={p.code} scope="col">
                <span className="pc-head">
                  <span className="pc-head__name">{PLAN_SHORT[p.code as PlanCode] ?? p.name}</span>
                  <span className="pc-head__price">{formatCup(p.price_cup)}</span>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PLAN_FEATURES.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {plans.map((p) => (
                <td key={p.code}>
                  <StateIcon state={row.states[p.code as PlanCode]} />
                </td>
              ))}
            </tr>
          ))}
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
      <GlyphTile name="refresh" tone="mint" size={30} />
      <div>
        <p className="eyebrow-pill">Opcional</p>
        <h2>¿No tienes tiempo para administrar tu web?</h2>
        <p>{LANDING_RECURRING}</p>
        <ul className="care__chips">
          <li>Actualizamos precios</li>
          <li>Subimos tus fotos nuevas</li>
          <li>Mantenemos el sistema al día</li>
        </ul>
        <a className="btn btn--ghost" href={GENERIC_LINK} target="_blank" rel="noopener noreferrer" onClick={() => void submitLead({ source: 'contacto', message: 'Interés en el mantenimiento mensual opcional' })}>
          Preguntar por el mantenimiento
        </a>
      </div>
    </aside>
  );
}

