// Resumen del programa de embajadores en la portada. La información completa vive en /embajadores.
import { Link } from 'react-router-dom';
import { AMBASSADOR_TIERS } from '../lib/ambassadors';
import { formatCup } from '../data/repo';
import { Reveal } from './Reveal';

const STEPS = [
  { title: 'Regístrate', text: 'Recibes tu enlace personal con código EMB-.' },
  { title: 'Comparte tu enlace', text: 'Quien entre con tu enlace queda vinculado a ti durante 30 días.' },
  { title: 'Cobras al pagar', text: 'La comisión de tu rango se aprueba cuando tu cliente paga y se transfiere.' },
];

export function EmbajadoresTeaser() {
  return (
    <section className="section" aria-labelledby="amb-teaser-title">
      <div className="container">
        <Reveal>
          <header className="section-head section-head--center">
            <p className="eyebrow">Programa de embajadores</p>
            <h2 id="amb-teaser-title" className="section-title">Recomienda StudioLexair y gana por cada cliente que paga</h2>
            <p className="lead">Empiezas en Inicial y subes de rango con los clientes que ya pagaron.</p>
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
            <h3>Escala de rangos</h3>
            <table className="amb-table">
              <thead>
                <tr><th scope="col">Rango</th><th scope="col">Clientes con pago</th><th scope="col">Por cliente</th></tr>
              </thead>
              <tbody>
                {AMBASSADOR_TIERS.map((t, i) => {
                  const next = AMBASSADOR_TIERS[i + 1];
                  const range = next ? `${t.minPaid} a ${next.minPaid - 1}` : `${t.minPaid} o más`;
                  return (
                    <tr key={t.rank}>
                      <td><strong>{t.name}</strong></td>
                      <td>{range}</td>
                      <td>{formatCup(t.cup)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Link className="btn btn--primary" to="/embajadores">Ver el programa completo</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
