import { useMemo, useState } from 'react';
import { whatsappLink } from '../content';
import { FALLBACK_PLANS, effectivePlanPriceCup, formatCup } from '../data/repo';
import { Icon } from './Icon';

// Calculadora interactiva de retorno (CRO): compara ventas manuales por chat vs. catálogo interactivo / bot IA.
export function RoiCalculator() {
  const [weeklyChats, setWeeklyChats] = useState(40);
  const [avgTicketCup, setAvgTicketCup] = useState(1800);

  const metrics = useMemo(() => {
    const monthlyInquiries = weeklyChats * 4;
    // Conversión manual sin catálogo (respuestas tardías, envío de fotos una a una): ~14%
    const manualCloses = Math.round(monthlyInquiries * 0.14);
    // Con catálogo navegable + atención rápida / bot IA: ~28% (2x dentro de rango conservador)
    const catalogCloses = Math.round(monthlyInquiries * 0.28);
    const extraCloses = Math.max(1, catalogCloses - manualCloses);
    const extraMonthlyCup = extraCloses * avgTicketCup;
    const botsPlan = FALLBACK_PLANS.find((p) => p.code === 'bots');
    const advPlan = FALLBACK_PLANS.find((p) => p.code === 'avanzada');
    const recommendedPlan =
      weeklyChats >= 75
        ? { name: 'Web con Bots IA', code: 'bots', price: botsPlan ? effectivePlanPriceCup(botsPlan).finalCup : 54000 }
        : { name: 'Web Avanzada', code: 'avanzada', price: advPlan ? effectivePlanPriceCup(advPlan).finalCup : 45000 };
    const paybackWeeks = Math.max(1, Math.ceil((recommendedPlan.price / Math.max(extraMonthlyCup, 1)) * 4));
    return { monthlyInquiries, manualCloses, catalogCloses, extraCloses, extraMonthlyCup, recommendedPlan, paybackWeeks };
  }, [weeklyChats, avgTicketCup]);

  const msg = `Hola Yolexis, calculé mi proyección en StudioLexair (${weeklyChats} consultas/sem, ticket ${formatCup(avgTicketCup)} CUP) y me interesa el plan ${metrics.recommendedPlan.name}.`;

  return (
    <div className="roi-card card" aria-labelledby="roi-title">
      <div className="roi-card__head">
        <div>
          <span className="eyebrow-pill">
            <Icon name="trend" size={14} /> Simulador de retorno
          </span>
          <h3 id="roi-title">¿Cuánto dejas de vender enviando fotos sueltas?</h3>
          <p className="muted">Ajusta tus cifras aproximadas y compara ventas manuales vs. catálogo directo a WhatsApp.</p>
        </div>
      </div>

      <div className="roi-card__grid">
        <div className="roi-controls">
          <label className="roi-slider">
            <div>
              <span>Consultas por semana en chat o redes</span>
              <strong>{weeklyChats} / semana</strong>
            </div>
            <input
              type="range"
              min={10}
              max={150}
              step={5}
              value={weeklyChats}
              onChange={(e) => setWeeklyChats(Number(e.target.value))}
            />
          </label>

          <label className="roi-slider">
            <div>
              <span>Compra promedio por cliente</span>
              <strong>{formatCup(avgTicketCup)}</strong>
            </div>
            <input
              type="range"
              min={500}
              max={10000}
              step={100}
              value={avgTicketCup}
              onChange={(e) => setAvgTicketCup(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="roi-results">
          <div className="roi-stat">
            <span>Sin catálogo (~14% cierre)</span>
            <strong>{metrics.manualCloses} ventas / mes</strong>
          </div>
          <div className="roi-stat is-highlight">
            <span>Con catálogo y flujo ágil (~28%)</span>
            <strong>{metrics.catalogCloses} ventas / mes</strong>
            <small>+{metrics.extraCloses} ventas adicionales ({formatCup(metrics.extraMonthlyCup)}/mes est.)</small>
          </div>
          <div className="roi-footer">
            <div>
              <span className="roi-plan-rec">Plan sugerido: <strong>{metrics.recommendedPlan.name}</strong></span>
              <small>Recuperación estimada en ~{metrics.paybackWeeks} {metrics.paybackWeeks === 1 ? 'semana' : 'semanas'} (cálculo orientativo).</small>
            </div>
            <a
              href={whatsappLink(msg)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--primary btn--small"
            >
              Cotizar este flujo <Icon name="arrow" size={14} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
