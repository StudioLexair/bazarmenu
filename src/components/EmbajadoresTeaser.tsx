// Resumen interactivo del programa de embajadores en la portada.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { tierFor, tiersCupRange } from '../lib/ambassadors';
import { useAmbassadorTiers } from '../data/settings';
import { formatCup } from '../data/repo';
import { CupMoneyIcon, RankEmblem, cumulativeCommissionCup } from './RankBadge';
import { Reveal } from './Reveal';

const STEPS = [
  { title: 'Regístrate', text: 'Obtén tu enlace personal EMB-.' },
  { title: 'Comparte', text: 'Vinculación automática durante 30 días.' },
  { title: 'Cobra al pagar', text: 'Transferencia al confirmarse el pago.' },
];

export function EmbajadoresTeaser() {
  const tiers = useAmbassadorTiers();
  const [simClients, setSimClients] = useState(3);
  const current = tierFor(simClients, tiers);
  const totalCup = cumulativeCommissionCup(simClients, tiers);
  const rangeCup = tiersCupRange(tiers);

  return (
    <section className="section section--tight" aria-labelledby="amb-teaser-title">
      <div className="container">
        <Reveal>
          <header className="section-head section-head--center">
            <p className="eyebrow">Embajadores</p>
            <h2 id="amb-teaser-title" className="section-title">Recomienda y gana por cada cliente que paga</h2>
            <p className="lead">Comisiones de {formatCup(rangeCup.min).replace(' CUP', '')} a {formatCup(rangeCup.max)} por referido.</p>
          </header>
        </Reveal>
        <div className="amb-teaser">
          <ol className="amb-teaser__steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className="card amb-teaser__step">
                <span className="amb-teaser__num" aria-hidden="true">{i + 1}</span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="card amb-teaser__tiers">
            <div className="amb-teaser__head">
              <h3>Escala de rangos</h3>
              <span className="amb-teaser__pill">Toca un rango o ajusta clientes</span>
            </div>

            <div className="amb-table-wrap">
              <table className="amb-table">
                <thead>
                  <tr>
                    <th scope="col">Rango</th>
                    <th scope="col" className="amb-col-center">Clientes</th>
                    <th scope="col" className="amb-col-right">Por cliente</th>
                  </tr>
                </thead>
                <tbody>
                  {tiers.map((t, i) => {
                    const next = tiers[i + 1];
                    const range = next ? `${t.minPaid}–${next.minPaid - 1}` : `${t.minPaid}+`;
                    const isCurrent = current.rank === t.rank;
                    const isUnlocked = simClients >= t.minPaid;
                    return (
                      <tr
                        key={t.rank}
                        className={`amb-table__row${isCurrent ? ' is-current' : ''}`}
                        onClick={() => setSimClients(t.minPaid)}
                      >
                        <td>
                          <button
                            type="button"
                            className="amb-table__btn"
                            aria-pressed={isCurrent}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSimClients(t.minPaid);
                            }}
                          >
                            <RankEmblem rank={t.rank} size={28} locked={!isUnlocked} />
                            <strong>{t.name}</strong>
                          </button>
                        </td>
                        <td className="amb-col-center">{range}</td>
                        <td className="amb-col-right">
                          <span className="amb-cup-inline">
                            <CupMoneyIcon size={17} />
                            <span>{formatCup(t.cup)}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="amb-mini-game" aria-live="polite">
              <div className="amb-mini-game__top">
                <div className="amb-mini-game__rank">
                  <RankEmblem rank={current.rank} size={36} />
                  <div>
                    <strong>Nivel {current.rank} · {current.name}</strong>
                    <span className="small muted">
                      {simClients} {simClients === 1 ? 'cliente pagado' : 'clientes pagados'}
                      {current.next ? ` · faltan ${current.remaining} para ${current.next.name}` : ' · nivel máximo'}
                    </span>
                  </div>
                </div>
                <div className="amb-mini-game__controls">
                  <button
                    type="button"
                    className="amb-step-btn"
                    aria-label="Restar un cliente"
                    disabled={simClients <= 0}
                    onClick={() => setSimClients((n) => Math.max(0, n - 1))}
                  >
                    -
                  </button>
                  <button
                    type="button"
                    className="amb-step-btn"
                    aria-label="Sumar un cliente"
                    disabled={simClients >= 20}
                    onClick={() => setSimClients((n) => Math.min(20, n + 1))}
                  >
                    +1
                  </button>
                </div>
              </div>
              <div className="amb-xp-bar" aria-hidden="true">
                <span className="amb-xp-bar__fill" style={{ width: `${current.percent}%` }} />
              </div>
              <div className="amb-mini-game__earn">
                <span className="amb-cup-inline">
                  <CupMoneyIcon size={18} />
                  <span>Total acumulado: <strong>{formatCup(totalCup)}</strong></span>
                </span>
                <Link className="btn btn--primary btn--small" to="/embajadores">Ir al programa</Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
