// Herramientas de ventas en /planes: diagnóstico en 3 toques y simulador «doble espejo».
// Todo el arte es SVG propio. No se guarda nada: son demostraciones en el navegador.
import { useMemo, useState } from 'react';
import { PLAN_PRICING, CYCLES, PAY_MODE_LABEL, type Cycle } from '../data/pricing';
import { formatCup, planLink, FALLBACK_PLANS } from '../data/repo';
import { useProjects } from '../data/useRepoData';
import { DEMO_PRODUCTOS, DOLOR_OPCIONES, INVERSION_OPCIONES, NEGOCIO_OPCIONES, SUPUESTOS_POR_DEFECTO, aplicarAccion, calcularRetorno, diagnostico, precioVisible, type AccionDueno, type Dolor, type Inversion, type Negocio, type Producto } from '../lib/tools';
import { whatsappLink } from '../content';
import { sanitizeText } from '../lib/guard';

// ---------- Diagnóstico en 3 toques ----------

type Paso = 0 | 1 | 2 | 3;

function Tile({ selected, onClick, label, index }: { selected: boolean; onClick: () => void; label: string; index: number }) {
  return (
    <button type="button" className={`tile${selected ? ' tile--on' : ''}`} aria-pressed={selected} onClick={onClick}>
      <svg className="tile__mark" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
        <text x="12" y="16" textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor">{index + 1}</text>
      </svg>
      <span>{label}</span>
    </button>
  );
}

function Gauge({ value }: { value: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg className="gauge" viewBox="0 0 120 120" width="150" height="150" role="img" aria-label={`Puntaje de digitalización recomendado: ${value} de 100`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="var(--line, #1e2a3a)" strokeWidth="10" />
      <circle cx="60" cy="60" r={r} fill="none" stroke="var(--cyan, #22d3ee)" strokeWidth="10" strokeLinecap="round"
        strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 60 60)" className="gauge__arc" />
      <text x="60" y="66" textAnchor="middle" fontSize="24" fontWeight="800" fill="currentColor">{value}</text>
    </svg>
  );
}

export function DiagnosticoTres() {
  const [paso, setPaso] = useState<Paso>(0);
  const [negocio, setNegocio] = useState<Negocio | null>(null);
  const [dolor, setDolor] = useState<Dolor | null>(null);
  const [inversion, setInversion] = useState<Inversion | null>(null);
  const [cycle, setCycle] = useState<Cycle>('mensual');
  const projects = useProjects();

  const resultado = useMemo(
    () => (negocio && dolor && inversion ? diagnostico(negocio, dolor, inversion) : null),
    [negocio, dolor, inversion],
  );
  const plan = resultado ? FALLBACK_PLANS.find((p) => p.code === resultado.plan) : undefined;
  const pricing = resultado ? PLAN_PRICING[resultado.plan] : undefined;
  const matchedProjects = useMemo(() => {
    if (!resultado) return [];
    const targetCat =
      resultado.plan === 'sistema' ? 'Sistema BD / PWA' :
      resultado.plan === 'bots' ? 'Web + Bot' :
      resultado.plan === 'avanzada' ? 'Catálogo Avanzado' :
      'Web Básica';
    const byCat = projects.filter((p) => p.active && p.category === targetCat);
    return (byCat.length ? byCat : projects.filter((p) => p.active)).slice(0, 2);
  }, [projects, resultado]);
  const deliveryEstimate =
    resultado?.plan === 'basica' ? '3–5 días' :
    resultado?.plan === 'avanzada' ? '5–9 días' :
    resultado?.plan === 'bots' ? '7–12 días' : '10–18 días';

  const reset = () => {
    setPaso(0);
    setNegocio(null);
    setDolor(null);
    setInversion(null);
  };

  const titulos = ['¿Qué tipo de negocio tienes?', '¿Qué te quita más tiempo hoy?', '¿Cómo prefieres invertir?'];

  return (
    <section className="tools-card card" aria-labelledby="diag-title">
      <h2 id="diag-title" className="tools-card__title">Diagnóstico en 3 toques</h2>
      <p className="muted">Respondes tres preguntas y te decimos qué plan y qué modalidad de pago encajan.</p>

      <ol className="diag-steps" aria-label="Progreso del diagnóstico">
        {titulos.map((t, i) => (
          <li key={t} className={paso > i || paso === 3 ? 'diag-steps__done' : paso === i ? 'diag-steps__now' : ''}>
            <span className="diag-steps__n">{i + 1}</span>
          </li>
        ))}
      </ol>

      {paso === 0 && (
        <fieldset className="tiles">
          <legend className="h3">{titulos[0]}</legend>
          {NEGOCIO_OPCIONES.map((o, i) => (
            <Tile key={o.id} index={i} label={o.label} selected={negocio === o.id} onClick={() => { setNegocio(o.id); setPaso(1); }} />
          ))}
        </fieldset>
      )}

      {paso === 1 && (
        <fieldset className="tiles">
          <legend className="h3">{titulos[1]}</legend>
          {DOLOR_OPCIONES.map((o, i) => (
            <Tile key={o.id} index={i} label={o.label} selected={dolor === o.id} onClick={() => { setDolor(o.id); setPaso(2); }} />
          ))}
          <button type="button" className="btn btn--ghost btn--small" onClick={() => setPaso(0)}>Anterior</button>
        </fieldset>
      )}

      {paso === 2 && (
        <fieldset className="tiles">
          <legend className="h3">{titulos[2]}</legend>
          {INVERSION_OPCIONES.map((o, i) => (
            <Tile key={o.id} index={i} label={o.label} selected={inversion === o.id} onClick={() => { setInversion(o.id); setPaso(3); }} />
          ))}
          <button type="button" className="btn btn--ghost btn--small" onClick={() => setPaso(1)}>Anterior</button>
        </fieldset>
      )}

      {paso === 3 && resultado && plan && pricing && (
        <div className="diag-result" aria-live="polite">
          <div className="diag-result__score">
            <Gauge value={resultado.puntaje} />
            <p className="muted small">Puntaje de digitalización recomendado según tu segunda respuesta (nivel {resultado.nivel} de 4).</p>
          </div>
          <div className="diag-result__body">
            <p className="eyebrow">Tu plan recomendado</p>
            <h3>{plan.name}</h3>
            <p>Modalidad: <strong>{PAY_MODE_LABEL[resultado.mode]}</strong></p>
            {resultado.mode === 'unico' ? (
              <p className="diag-result__price">{formatCup(plan.price_cup)} (pago único)</p>
            ) : (
              <>
                <label className="field">
                  <span>Ciclo de la cuota de renovación</span>
                  <select value={cycle} onChange={(e) => setCycle(e.target.value as Cycle)}>
                    {CYCLES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </label>
                <p className="diag-result__price">Inicial {formatCup(pricing.inicial)} · cuota {CYCLES.find((c) => c.id === cycle)?.phrase} de {formatCup(pricing.cuota[cycle])}</p>
                <p className="muted small">La cuota renueva hosting y dominio.</p>
              </>
            )}
            <div className="btn-row">
              <a className="btn btn--whatsapp" href={planLink(plan, resultado.mode === 'unico' ? { mode: 'unico', cycle } : { mode: 'cuotas', cycle })} target="_blank" rel="noopener noreferrer">
                Hablar de este plan por WhatsApp
              </a>
              <button type="button" className="btn btn--ghost btn--small" onClick={reset}>Empezar de nuevo</button>
            </div>
            <div className="diag-match">
              <p className="small muted">Entrega estimada: <strong>{deliveryEstimate}</strong> · Ejemplos reales del portafolio para tu caso:</p>
              {matchedProjects.length > 0 && (
                <div className="diag-match__list">
                  {matchedProjects.map((mp) => (
                    <a key={mp.id} href={`/portafolio?ver=${encodeURIComponent(mp.slug)}`} className="diag-match__item">
                      <strong>{mp.title}</strong>
                      <span>{mp.category}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// ---------- Simulador «doble espejo» ----------

function ProductoVista({ p }: { p: Producto }) {
  const precio = precioVisible(p);
  const initial = p.nombre.charAt(0);
  return (
    <article className={`espejo-prod${p.disponible ? '' : ' espejo-prod--agotado'}`}>
      <svg className="espejo-prod__img" viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="var(--violet, #7c3aed)" opacity="0.85" />
        <text x="32" y="41" textAnchor="middle" fontSize="26" fontWeight="800" fill="#fff">{initial}</text>
      </svg>
      <div className="espejo-prod__info">
        <h4>{p.nombre}</h4>
        <p className="espejo-prod__price">
          {p.oferta && <s>{formatCup(p.precio)}</s>} {formatCup(precio)}
        </p>
        <span className={`espejo-badge${p.disponible ? '' : ' espejo-badge--off'}`}>{p.disponible ? 'Disponible' : 'Agotado'}</span>
      </div>
    </article>
  );
}

export function DobleEspejo() {
  const [items, setItems] = useState<Producto[]>(() => DEMO_PRODUCTOS.map((p) => ({ ...p })));
  const [sel, setSel] = useState(0);
  const actual = items[sel];

  const actuar = (accion: AccionDueno) => {
    setItems((list) => list.map((p, i) => (i === sel ? aplicarAccion(p, accion) : p)));
  };

  return (
    <section className="tools-card card espejo-wrap" aria-labelledby="espejo-title">
      <h2 id="espejo-title" className="tools-card__title">Así controlas tu negocio en vivo</h2>
      <p className="muted">Demostración: lo que cambias aquí se ve al instante en la tienda del cliente. No se guarda en ninguna base de datos.</p>

      <div className="espejo">
        <div className="espejo__panel espejo__cliente" aria-label="Vista del cliente">
          <p className="espejo__label">Vista del cliente</p>
          <div className="espejo__phone" aria-live="polite">
            {actual.oferta && <div className="espejo-banner" role="status">Oferta: 10 % de descuento hoy</div>}
            {items.map((p) => <ProductoVista key={p.id} p={p} />)}
          </div>
        </div>

        <div className="espejo__panel espejo__dueno" aria-label="Consola del dueño">
          <p className="espejo__label">Consola del dueño</p>
          <div className="espejo__pick" role="radiogroup" aria-label="Producto a modificar">
            {items.map((p, i) => (
              <button key={p.id} type="button" role="radio" aria-checked={sel === i} className={`seg__btn${sel === i ? ' is-on' : ''}`} onClick={() => setSel(i)}>
                {p.nombre}
              </button>
            ))}
          </div>
          <div className="espejo__actions">
            <button type="button" className="btn btn--ghost btn--small" onClick={() => actuar('subir')}>Subir precio</button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => actuar('bajar')}>Bajar precio</button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => actuar('alternar-stock')}>
              {actual.disponible ? 'Marcar agotado' : 'Marcar disponible'}
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => actuar('alternar-oferta')}>
              {actual.oferta ? 'Quitar oferta' : 'Activar oferta'}
            </button>
          </div>
          <p className="muted small">Precio actual de {actual.nombre}: {formatCup(actual.precio)}.</p>
        </div>
      </div>
    </section>
  );
}

// ---------- Calculadora de retorno ----------

function NumField({ label, value, onChange, min = 0, max, step = 1, hint }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; hint?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" inputMode="decimal" min={min} max={max} step={step} value={Number.isFinite(value) ? value : 0} onChange={(e) => onChange(e.target.valueAsNumber)} />
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

export function CalculadoraRetorno() {
  const [consultas, setConsultas] = useState(20);
  const [ticket, setTicket] = useState(800);
  const [sup, setSup] = useState(SUPUESTOS_POR_DEFECTO);
  const r = useMemo(
    () => calcularRetorno({ consultasDia: consultas, ticketCUP: ticket, ...sup }),
    [consultas, ticket, sup],
  );
  const fmt = (n: number) => n.toLocaleString('es-ES');

  return (
    <section className="tools-card card" aria-labelledby="calc-title">
      <h2 id="calc-title" className="tools-card__title">Calculadora de retorno</h2>
      <p className="muted">Estimación con los supuestos que ves abajo. Cámbialos si tu negocio es distinto.</p>
      <div className="calc">
        <div className="calc__inputs">
          <NumField label="Consultas por WhatsApp al día" value={consultas} onChange={setConsultas} max={10000} />
          <NumField label="Ticket promedio (CUP)" value={ticket} onChange={setTicket} step={50} max={100000000} />
        </div>
        <div className="calc__assumptions">
          <NumField label="Minutos por consulta" value={sup.minutosPorConsulta} onChange={(n) => setSup({ ...sup, minutosPorConsulta: n })} max={120} />
          <NumField label="% de consultas fuera de horario" value={sup.porcentajeNocturno} onChange={(n) => setSup({ ...sup, porcentajeNocturno: n })} max={100} />
          <NumField label="% que termina en venta" value={sup.tasaCierre} onChange={(n) => setSup({ ...sup, tasaCierre: n })} max={100} />
        </div>
      </div>
      <div className="calc__results" aria-live="polite">
        <div className="calc__result"><span className="muted small">Horas de atención al mes</span><strong>{fmt(r.horasMes)} h</strong></div>
        <div className="calc__result"><span className="muted small">Consultas fuera de horario al mes</span><strong>{fmt(r.consultasNocturnasMes)}</strong></div>
        <div className="calc__result"><span className="muted small">Ventas fuera de horario (estimado)</span><strong>{fmt(r.ventasNocturnasMes)}</strong></div>
        <div className="calc__result"><span className="muted small">Ingreso fuera de horario (estimado)</span><strong>{fmt(r.ingresoNocturnoCUP)} CUP</strong></div>
      </div>
      <p className="muted small">Son cifras estimadas con los supuestos de arriba. No son una promesa de ventas.</p>
    </section>
  );
}

// ---------- Personalizador con el nombre del negocio ----------

export function PersonalizadorNegocio() {
  const [raw, setRaw] = useState('');
  const nombre = sanitizeText(raw, 60);
  const mostrado = nombre || 'Tu negocio';
  const mensaje = nombre
    ? `Hola Yolexis, quiero una web para ${nombre}.`
    : 'Hola Yolexis, quiero una web para mi negocio.';

  return (
    <section className="tools-card card" aria-labelledby="pers-title">
      <h2 id="pers-title" className="tools-card__title">Míralo con el nombre de tu negocio</h2>
      <label className="field">
        <span>Nombre del negocio</span>
        <input value={raw} maxLength={60} onChange={(e) => setRaw(e.target.value)} placeholder="Ej.: Cafetería Centro" autoComplete="organization" />
      </label>
      <div className="biz-preview" aria-live="polite">
        <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true" className="biz-preview__mark">
          <rect width="64" height="64" rx="16" fill="var(--blue, #0b5ed7)" />
          <text x="32" y="42" textAnchor="middle" fontSize="28" fontWeight="800" fill="#ffffff">{mostrado.charAt(0).toUpperCase()}</text>
        </svg>
        <p className="biz-preview__name">{mostrado}</p>
        <p className="muted small">Página de presentación con tu catálogo, fotos y botón de WhatsApp.</p>
        <a className="btn btn--whatsapp btn--small" href={whatsappLink(mensaje)} target="_blank" rel="noopener noreferrer">Pedir mi web para {mostrado}</a>
      </div>
    </section>
  );
}
