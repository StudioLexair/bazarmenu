// Esqueletos visuales (skeleton screens) para mostrar estructura limpia mientras cargan datos remotos.
export function CardGridSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="sk-grid" role="status" aria-label="Cargando contenido">
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="sk-card" aria-hidden="true">
          <div className="sk-line sk-line--media" />
          <div className="sk-line sk-line--tag" />
          <div className="sk-line sk-line--title" />
          <div className="sk-line" />
          <div className="sk-line sk-line--short" />
        </div>
      ))}
    </div>
  );
}

export function PanelSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="sk-panel" role="status" aria-label="Cargando panel">
      <div className="sk-line sk-line--title" aria-hidden="true" />
      <div className="sk-kpis" aria-hidden="true">
        <div className="sk-box" />
        <div className="sk-box" />
        <div className="sk-box" />
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="sk-line" aria-hidden="true" />
      ))}
    </div>
  );
}
