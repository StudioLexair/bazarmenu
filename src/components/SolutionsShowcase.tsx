import { useState } from 'react';
import { BAZAR_PRIMARY_URL } from '../lib/bazarHost';
import {
  BAZAR_PRICING,
  SOLUTION_MODES,
  bazarJoinLink,
  solutionModeLink,
} from '../data/solutions';
import { formatCup } from '../data/repo';
import { formatReference, type Currency } from '../lib/currency';
import { submitLead } from '../lib/leads';
import { Icon } from './Icon';
import { Reveal } from './Reveal';

function fmtMoney(cup: number, currency: Currency, rate?: number): string {
  return currency === 'CUP' ? formatCup(cup) : formatReference(cup, currency, rate);
}

export function SolutionsShowcase({
  currency = 'CUP',
  rate,
  onSelectCustomBuilder,
}: {
  currency?: Currency;
  rate?: number;
  onSelectCustomBuilder?: (mode: 'unica_bazar' | 'pago_unico') => void;
}) {
  const [bazarCycleIdx, setBazarCycleIdx] = useState(0);
  const activeBazarCycle = BAZAR_PRICING.cycles[bazarCycleIdx] ?? BAZAR_PRICING.cycles[0];

  const handleJumpBuilder = (mode: 'unica_bazar' | 'pago_unico') => {
    onSelectCustomBuilder?.(mode);
    const target = document.getElementById('configurador');
    if (target) target.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section id="soluciones" className="section solutions-section" aria-labelledby="solutions-title">
      <div className="container">
        <header className="section-head section-head--center">
          <span className="eyebrow-pill">Tres formas de trabajar</span>
          <h2 id="solutions-title" className="section-title">
            No vendemos moldes rígidos. Elige la solución para tu momento.
          </h2>
          <p className="lead" style={{ marginInline: 'auto' }}>
            Empieza probando en nuestro Bazar sin inversión inicial, lanza tu propia tienda por 3× menos con cuotas, o encarga un sistema completo de pago único.
          </p>
        </header>

        <div className="solutions-grid">
          {SOLUTION_MODES.map((mode) => {
            const isBazar = mode.id === 'bazar';
            const isUnica = mode.id === 'unica_bazar';
            return (
              <Reveal key={mode.id}>
                <article
                  className={`solution-card${mode.highlighted ? ' solution-card--featured' : ''}`}
                  aria-labelledby={`sol-title-${mode.id}`}
                >
                  <div className="solution-card__top">
                    <span className="solution-card__step">{mode.stepLabel}</span>
                    <span className={`solution-card__badge${mode.highlighted ? ' is-featured' : ''}`}>
                      {mode.badge}
                    </span>
                  </div>

                  <h3 id={`sol-title-${mode.id}`} className="solution-card__title">
                    {mode.title}
                  </h3>
                  <p className="solution-card__tagline">{mode.tagline}</p>

                  {isBazar ? (
                    <div className="solution-card__price-box" data-copiable="true">
                      <div className="solution-card__cycle-tabs" role="group" aria-label="Ciclos de pago en el Bazar">
                        {BAZAR_PRICING.cycles.map((cy, idx) => (
                          <button
                            key={cy.id}
                            type="button"
                            className={`solution-cycle-btn${bazarCycleIdx === idx ? ' is-on' : ''}`}
                            aria-pressed={bazarCycleIdx === idx}
                            onClick={() => setBazarCycleIdx(idx)}
                          >
                            {cy.label}
                            {cy.badge && <span className="solution-cycle-btn__tag">{cy.badge}</span>}
                          </button>
                        ))}
                      </div>
                      <p className="solution-card__price">
                        {fmtMoney(activeBazarCycle.totalCup, currency, rate)}
                        <small>
                          {activeBazarCycle.months === 1 ? ' / mes' : ` / ${activeBazarCycle.label}`}
                        </small>
                      </p>
                      <p className="solution-card__subprice">
                        <strong>7 días gratis</strong> al empezar ·{' '}
                        {activeBazarCycle.savingCup > 0
                          ? `equivale a ${fmtMoney(activeBazarCycle.monthlyEqCup, currency, rate)}/mes (ahorras ${fmtMoney(activeBazarCycle.savingCup, currency, rate)})`
                          : 'descuentos pagando cada 3, 6 o 12 meses'}
                      </p>
                    </div>
                  ) : isUnica ? (
                    <div className="solution-card__price-box" data-copiable="true">
                      <span className="solution-card__kicker">Inicial ~3× menos que el pago único</span>
                      <p className="solution-card__price">
                        {fmtMoney(12000, currency, rate)} – {fmtMoney(22800, currency, rate)}
                      </p>
                      <p className="solution-card__subprice">
                        Según los módulos elegidos + cuota mensual desde {fmtMoney(1250, currency, rate)}/mes (con descuentos en 3, 6 y 12 meses).
                      </p>
                    </div>
                  ) : (
                    <div className="solution-card__price-box" data-copiable="true">
                      <span className="solution-card__kicker">Cotización a tu medida · Sin mensualidades</span>
                      <p className="solution-card__price">
                        Desde {fmtMoney(36000, currency, rate)}
                      </p>
                      <p className="solution-card__subprice">
                        50 % al confirmar y 50 % en la entrega final. Sin rentas mensuales obligatorias.
                      </p>
                    </div>
                  )}

                  <ul className="solution-card__list">
                    {mode.bullets.map((b) => (
                      <li key={b}>
                        <Icon name="check" size={16} />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>

                  <p className="solution-card__rule">
                    <Icon name="shield_check" size={15} />
                    <span>{mode.ownershipRule}</span>
                  </p>

                  <div className="solution-card__actions">
                    {isBazar ? (
                      <>
                        <a
                          className="btn btn--primary btn--block"
                          href={bazarJoinLink(activeBazarCycle)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => void submitLead({ source: 'plan', plan_code: 'bazar', message: `Bazar ${activeBazarCycle.label} (7 días gratis)` })}
                        >
                          <Icon name="whatsapp" size={16} /> {mode.ctaLabel}
                        </a>
                        <a href={BAZAR_PRIMARY_URL} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--block">
                          Explorar Bazar en vivo <Icon name="arrow" size={14} />
                        </a>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={`btn ${mode.highlighted ? 'btn--primary' : 'btn--ghost'} btn--block`}
                          onClick={() => handleJumpBuilder(mode.id === 'pago_unico' ? 'pago_unico' : 'unica_bazar')}
                        >
                          {mode.ctaLabel} <Icon name="arrow" size={14} />
                        </button>
                        <a
                          className="btn btn--whatsapp btn--block"
                          href={solutionModeLink(mode.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => void submitLead({ source: 'plan', plan_code: mode.id })}
                        >
                          <Icon name="whatsapp" size={16} /> Consultar por WhatsApp
                        </a>
                      </>
                    )}
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
