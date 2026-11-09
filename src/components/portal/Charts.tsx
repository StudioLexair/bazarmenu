// Gráficas SVG propias del portal: tendencia diaria, reparto por dispositivo y línea de tiempo.
import type { AnalyticsData, PhaseNumber } from '../../lib/collab';
import { PHASE_NAMES } from '../../lib/collab';

export function TrendChart({ daily }: { daily: AnalyticsData['daily'] }) {
  const W = 640;
  const H = 220;
  const pad = { l: 36, r: 12, t: 16, b: 34 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const max = Math.max(1, ...daily.map((d) => Math.max(d.views, d.whatsapp)));
  const step = daily.length > 0 ? innerW / daily.length : innerW;
  const barW = Math.max(4, step * 0.55);
  const yOf = (v: number) => pad.t + innerH - (v / max) * innerH;
  const xOf = (i: number) => pad.l + i * step + step / 2;
  const linePts = daily.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.whatsapp).toFixed(1)}`).join(' ');
  const totalViews = daily.reduce((a, d) => a + d.views, 0);
  const totalWa = daily.reduce((a, d) => a + d.whatsapp, 0);
  const labelEvery = Math.max(1, Math.ceil(daily.length / 7));

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Visitas y clics a WhatsApp de los últimos ${daily.length} días: ${totalViews} visitas y ${totalWa} clics`}>
        <defs>
          <linearGradient id="bar-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#12bdf4" />
            <stop offset="1" stopColor="#1d4ed8" stopOpacity="0.55" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((t) => (
          <line key={t} x1={pad.l} x2={W - pad.r} y1={pad.t + innerH * t} y2={pad.t + innerH * t} className="chart__grid" />
        ))}
        <text x={pad.l - 6} y={pad.t + 4} textAnchor="end" className="chart__axis">{max}</text>
        <text x={pad.l - 6} y={pad.t + innerH + 4} textAnchor="end" className="chart__axis">0</text>
        {daily.map((d, i) => (
          <rect key={d.day} x={xOf(i) - barW / 2} y={yOf(d.views)} width={barW} height={Math.max(0, pad.t + innerH - yOf(d.views))} rx="3" fill="url(#bar-grad)">
            <title>{`${d.day}: ${d.views} visitas, ${d.whatsapp} clics a WhatsApp`}</title>
          </rect>
        ))}
        {daily.length > 1 && <polyline points={linePts} className="chart__line" />}
        {daily.map((d, i) =>
          i % labelEvery === 0 || i === daily.length - 1 ? (
            <text key={`l-${d.day}`} x={xOf(i)} y={H - 10} textAnchor="middle" className="chart__axis">{d.day.slice(5)}</text>
          ) : null,
        )}
      </svg>
      <figcaption className="chart__legend">
        <span><i className="chart__swatch chart__swatch--views" /> Visitas</span>
        <span><i className="chart__swatch chart__swatch--wa" /> Clics a WhatsApp</span>
      </figcaption>
    </figure>
  );
}

export function DeviceRing({ devices }: { devices: AnalyticsData['devices'] }) {
  const total = devices.mobile + devices.tablet + devices.desktop;
  const r = 52;
  const circ = 2 * Math.PI * r;
  const parts = [
    { key: 'mobile', label: 'Móvil', value: devices.mobile, cls: 'ring__seg--mobile' },
    { key: 'tablet', label: 'Tableta', value: devices.tablet, cls: 'ring__seg--tablet' },
    { key: 'desktop', label: 'PC', value: devices.desktop, cls: 'ring__seg--desktop' },
  ];
  let offset = 0;
  const mobileShare = total > 0 ? Math.round((devices.mobile / total) * 100) : 0;
  return (
    <div className="ring">
      <svg viewBox="0 0 140 140" role="img" aria-label={total > 0 ? `Dispositivos: ${mobileShare} % móvil` : 'Sin visitas todavía'}>
        <circle cx="70" cy="70" r={r} className="ring__track" />
        {total > 0 &&
          parts.map((p) => {
            const len = (p.value / total) * circ;
            const el = (
              <circle key={p.key} cx="70" cy="70" r={r} className={`ring__seg ${p.cls}`} strokeDasharray={`${len} ${circ - len}`} strokeDashoffset={-offset} />
            );
            offset += len;
            return el;
          })}
        <text x="70" y="68" textAnchor="middle" className="ring__value">{total > 0 ? `${mobileShare}%` : '0'}</text>
        <text x="70" y="88" textAnchor="middle" className="ring__caption">{total > 0 ? 'móvil' : 'sin datos'}</text>
      </svg>
      <ul className="ring__legend">
        {parts.map((p) => (
          <li key={p.key}>
            <i className={`chart__swatch ${p.cls}`} /> {p.label}: <strong>{p.value}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PhaseTimeline({ phase, progress }: { phase: PhaseNumber; progress: number }) {
  const pct = Math.min(100, Math.max(0, progress));
  return (
    <div className="timeline">
      <div className="timeline__track" aria-hidden="true">
        <span className="timeline__fill" style={{ width: `${pct}%` }} />
      </div>
      <ol className="timeline__steps" aria-label={`Fase ${phase} de 4: ${PHASE_NAMES[phase - 1]}, ${pct} % completado`}>
        {PHASE_NAMES.map((name, i) => {
          const n = (i + 1) as PhaseNumber;
          const state = n < phase ? 'done' : n === phase ? 'current' : 'todo';
          return (
            <li key={name} className={`timeline__step timeline__step--${state}`}>
              <span className="timeline__dot" aria-hidden="true">
                {state === 'done' ? (
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
                ) : (
                  <span>{n}</span>
                )}
              </span>
              <span className="timeline__label">{name}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function RevisionPips({ used, total }: { used: number; total: number }) {
  const count = Math.max(total, 1);
  return (
    <svg className="pips" viewBox={`0 0 ${count * 26} 22`} role="img" aria-label={`${used} de ${total} ajustes usados`}>
      {Array.from({ length: count }, (_, i) => (
        <circle key={i} cx={13 + i * 26} cy="11" r="9" className={i < used ? 'pips__dot pips__dot--used' : 'pips__dot'} />
      ))}
    </svg>
  );
}
