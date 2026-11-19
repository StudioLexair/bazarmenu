import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useInRouterContext, useLocation, useNavigate } from 'react-router-dom';
import { Honeypot } from './Honeypot';
import { looksAutomated } from '../lib/guard';
import { currentUser, currentUserIsAdmin, onAuthChange, signIn, signOut, signUp, type PortalUser } from '../lib/collab';
import {
  AMBASSADOR_STAGES,
  PAYOUT_METHODS,
  addReferral,
  ambassadorLink,
  listMyReferrals,
  loadMyAmbassador,
  maskLast4,
  maskPhone,
  registerAmbassador,
  formatCardInput,
  stageLabel,
  summarizeReferrals,
  tierFor,
  tiersCupRange,
  updatePayout,
  validatePayout,
  validateRegistration,
  type MyAmbassador,
  type Referral,
} from '../lib/ambassadors';
import { useAmbassadorMonthlyGoal, useAmbassadorTiers } from '../data/settings';
import { formatCup } from '../data/repo';
import { drawAmbassadorStory, STORY_THEMES, type StoryThemeId } from '../lib/ambassadorKit';
import { RegisterFields } from './RegisterFields';
import { PortalVisual } from './PortalVisual';
import { CupMoneyIcon, RankEmblem, cumulativeCommissionCup } from './RankBadge';
import '../portal-visual.css';
import { CUBA_PREFIX, canSubmitSignup, validateSignup, type SignupErrors, type SignupInput } from '../lib/registration';
import { shortDate } from './portal/format';
import '../embajadores.css';

const HOW_STEPS = [
  {
    step: 1,
    title: 'Regístrate',
    shortDesc: 'Obtienes tu enlace EMB-.',
    detail: 'Creas tu perfil en un minuto y recibes tu código personal EMB- para recomendar negocios.',
    img: '/brand/embajadores/paso-1.webp',
    alt: 'Credencial de embajador con enlace personal y escudo de bienvenida',
  },
  {
    step: 2,
    title: 'Comparte',
    shortDesc: 'Vinculado durante 30 días o regístralo aquí.',
    detail: 'Quien entre con tu enlace queda asociado a ti por 30 días, o puedes registrarlo directamente desde tu panel.',
    img: '/brand/embajadores/paso-2.webp',
    alt: 'Teléfono compartiendo enlace entre negocios y emprendedores',
  },
  {
    step: 3,
    title: 'Cobra al pagar',
    shortDesc: 'Transferencia cuando se confirma el pago.',
    detail: 'Cuando tu cliente contrata y confirma el pago, tu comisión se aprueba y se transfiere a tu tarjeta CUP.',
    img: '/brand/embajadores/paso-3.webp',
    alt: 'Tarjeta bancaria CUP, monedas y billetes con verificación de cobro',
  },
] as const;

const STAGE_DETAILS: Record<number, string> = {
  1: 'Tu cliente abrió tu enlace o lo registraste manualmente desde tu panel.',
  2: 'Nuestro equipo ya conversa con el cliente sobre las necesidades de su negocio.',
  3: 'El cliente revisa la propuesta o estamos construyendo su sitio web y herramientas.',
  4: 'Pago confirmado: tu comisión se desbloquea automáticamente según tu rango.',
  5: 'Transferencia enviada a tu tarjeta CUP vía Transfermóvil.',
};

function PayoutMethodIcon({ method }: { method: string }) {
  if (method === 'Transfermóvil') {
    return (
      <svg className="amb-pay-icon" width="22" height="22" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        {/* Marco verde móvil con flechas superior derecha e inferior izquierda */}
        <path
          d="M9 5h15l4 4-4 4V9H11v14h10v2H9a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"
          fill="#00a650"
        />
        <path
          d="M23 27H8l-4-4 4-4v4h13V9h-2V7h4a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2Z"
          fill="#00a650"
        />
        <polygon points="23,4 29,8.5 23,13" fill="#00a650" />
        <polygon points="9,19 3,23.5 9,28" fill="#00a650" />
        {/* Círculo azul ETECSA con franjas diagonales blancas */}
        <circle cx="16" cy="16" r="6.4" fill="#1d4ed8" />
        <path d="M11.6 15.2l7-4M12.2 18.2l7.4-4.2M14.2 20.6l5.6-3.2" stroke="#ffffff" strokeWidth="1.45" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="amb-pay-icon" width="22" height="22" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="3" y="6.5" width="26" height="19" rx="3.5" fill="#0b5ed7" />
      <rect x="3" y="10.5" width="26" height="3.5" fill="#1e3a8a" />
      <rect x="6.5" y="16" width="6" height="4.5" rx="1" fill="#fbbf24" />
      <rect x="15.5" y="18" width="9.5" height="2" rx="1" fill="#bfdbfe" />
    </svg>
  );
}

/** Página pública del programa de embajadores: guía interactiva primero para visitantes y panel primero con sesión activa. */
export function EmbajadoresPage() {
  const tiers = useAmbassadorTiers();
  const rangeCup = tiersCupRange(tiers);
  return (
    <>
      <section className="page-hero portal-hero">
        <div className="container portal-hero__grid">
          <div className="portal-hero__text">
            <p className="eyebrow">Programa de embajadores</p>
            <h1>Recomienda StudioLexair y <span className="accent">gana por cliente pagado</span></h1>
            <p className="lead">Enlace personal, seguimiento en vivo y comisiones de {formatCup(rangeCup.min).replace(' CUP', '')} a {formatCup(rangeCup.max)}.</p>
            <div className="btn-row amb-hero__links">
              <a className="btn btn--primary btn--small" href="#acceso">Quiero ser embajador</a>
              <a className="btn btn--ghost btn--small" href="#guia-programa">Ver reglas y rangos</a>
            </div>
          </div>
          <PortalVisual variant="embajadores" />
        </div>
      </section>
      <section className="section amb">
        <div className="container">
          <EmbajadoresContent />
        </div>
      </section>
    </>
  );
}

function EmbajadoresContent() {
  const inRouter = useInRouterContext();
  return inRouter ? <EmbajadoresRouterBridge /> : <EmbajadoresInner onGoPanel={() => window.location.assign('/embajadores/panel')} currentHash={typeof window !== 'undefined' ? window.location.hash : ''} />;
}

function EmbajadoresRouterBridge() {
  const navigate = useNavigate();
  const location = useLocation();
  const goPanel = useCallback(() => {
    navigate('/embajadores/panel', { replace: true });
  }, [navigate]);
  return <EmbajadoresInner onGoPanel={goPanel} currentHash={location.hash} />;
}

function EmbajadoresInner({ onGoPanel, currentHash }: { onGoPanel: () => void; currentHash: string }) {
  const [user, setUser] = useState<PortalUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void currentUser()
      .catch(() => null)
      .then((u) => {
        if (!alive) return;
        setUser(u);
        setReady(true);
      });
    const stop = onAuthChange((u) => {
      setUser(u);
      setReady(true);
    });
    return () => {
      alive = false;
      stop();
    };
  }, []);

  const accessSection = (
    <section id="acceso" className={`amb-access${user ? ' amb-access--top' : ' amb-access--bottom'}`} aria-labelledby="amb-acceso-titulo">
      <AmbassadorArea user={user} ready={ready} onGoPanel={onGoPanel} currentHash={currentHash} />
    </section>
  );

  const guideSection = (
    <section id="guia-programa" className={`amb-guide${user ? ' amb-guide--below' : ''}`} aria-label="Reglas y rangos del programa">
      <ProgramDocs />
    </section>
  );

  if (user) {
    return (
      <>
        {accessSection}
        {guideSection}
      </>
    );
  }

  return (
    <>
      {guideSection}
      {accessSection}
    </>
  );
}

// ---------- Documentación interactiva ----------

export function RankScaleAndSimulator({ showBannerImg = true }: { showBannerImg?: boolean }) {
  const tiers = useAmbassadorTiers();
  const [simClients, setSimClients] = useState(3);
  const [mixCounts, setMixCounts] = useState({ basica: 1, avanzada: 1, bots: 1, sistema: 0 });

  const applyMix = (patch: Partial<typeof mixCounts>) => {
    setMixCounts((prev) => {
      const next = { ...prev, ...patch };
      const sum = next.basica + next.avanzada + next.bots + next.sistema;
      setSimClients(Math.min(20, Math.max(0, sum)));
      return next;
    });
  };

  const currentTier = tierFor(simClients, tiers);
  const totalCup = cumulativeCommissionCup(simClients, tiers);

  return (
    <section className="card amb-card amb-card--wide" aria-labelledby="amb-rangos-titulo">
      <div className="amb-card__head-row">
        <h2 id="amb-rangos-titulo" className="amb-card__title">Escala de rangos</h2>
        <span className="amb-teaser__pill">Toca un rango o simula tu ascenso</span>
      </div>

      {showBannerImg && (
        <figure className="amb-figure amb-figure--transparent">
          <img
            src="/brand/embajadores/ascenso.webp"
            width={1200}
            height={640}
            decoding="async"
            alt="Cinco rangos ascendentes con insignias de nivel inicial, bronce, plata, oro y máximo élite junto a billetes y monedas"
          />
        </figure>
      )}

      <ol className="amb-ladder" aria-label="Rangos, clientes con pago real y comisión por cliente">
        {tiers.map((t, i) => {
          const next = tiers[i + 1];
          const range = next ? `${t.minPaid}–${next.minPaid - 1}` : `${t.minPaid}+`;
          const isCurrent = currentTier.rank === t.rank;
          const isUnlocked = simClients >= t.minPaid;
          return (
            <li key={t.rank} className={isCurrent ? 'is-active' : isUnlocked ? 'is-unlocked' : ''}>
              <button
                type="button"
                className="amb-ladder__card"
                aria-pressed={isCurrent}
                onClick={() => setSimClients(t.minPaid)}
              >
                <span className="amb-ladder__lv">Nv. {t.rank}</span>
                <RankEmblem rank={t.rank} size={46} locked={!isUnlocked} />
                <strong className="amb-ladder__name">{t.rank}. {t.name}</strong>
                <span className="amb-ladder__range">{range} clientes</span>
                <span className="amb-ladder__cup">
                  <CupMoneyIcon size={16} />
                  <span>{formatCup(t.cup)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="amb-sim" aria-live="polite">
        <div className="amb-sim__head">
          <div className="amb-sim__badge">
            <RankEmblem rank={currentTier.rank} size={44} />
            <div>
              <strong>Nivel {currentTier.rank} · {currentTier.name}</strong>
              <p className="portal-muted small">
                {currentTier.next
                  ? `Te faltan ${currentTier.remaining} clientes para desbloquear ${currentTier.next.name}`
                  : '¡Nivel máximo desbloqueado!'}
              </p>
            </div>
          </div>
          <div className="amb-sim__controls">
            <button
              type="button"
              className="amb-step-btn"
              aria-label="Restar cliente simulado"
              disabled={simClients <= 0}
              onClick={() => setSimClients((n) => Math.max(0, n - 1))}
            >
              -
            </button>
            <label className="amb-sim__slider">
              <span className="sr-only">Clientes pagados simulados</span>
              <input
                type="range"
                min={0}
                max={20}
                value={simClients}
                onChange={(e) => setSimClients(Number(e.target.value))}
              />
            </label>
            <button
              type="button"
              className="amb-step-btn"
              aria-label="Sumar cliente simulado"
              disabled={simClients >= 20}
              onClick={() => setSimClients((n) => Math.min(20, n + 1))}
            >
              +1
            </button>
          </div>
        </div>

        <div className="amb-xp-bar" aria-hidden="true">
          <span className="amb-xp-bar__fill" style={{ width: `${currentTier.percent}%` }} />
        </div>

        <div className="amb-sim__stats">
          <div className="amb-sim__stat">
            <span className="small portal-muted">Clientes pagados</span>
            <strong>{simClients}</strong>
          </div>
          <div className="amb-sim__stat">
            <span className="small portal-muted">Por cada cliente</span>
            <strong className="amb-cup-inline">
              <CupMoneyIcon size={18} />
              <span>{formatCup(currentTier.cup)}</span>
            </strong>
          </div>
          <div className="amb-sim__stat">
            <span className="small portal-muted">Ganancia acumulada</span>
            <strong className="amb-cup-inline">
              <CupMoneyIcon size={18} />
              <span>{formatCup(totalCup)}</span>
            </strong>
          </div>
        </div>

        <div className="amb-sim__mix" aria-label="Simulador por mezcla de planes">
          <span className="small portal-muted">Simula por tipo de plan recomendado este mes:</span>
          <div className="amb-sim__mix-grid">
            {([
              ['basica', 'Web Básica'],
              ['avanzada', 'Web Avanzada'],
              ['bots', 'Web + Bot IA'],
              ['sistema', 'Sistema'],
            ] as const).map(([key, label]) => (
              <label key={key} className="amb-sim__mix-item">
                <span>{label}</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={mixCounts[key]}
                  onChange={(e) => applyMix({ [key]: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })}
                />
              </label>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function ProgramDocs() {
  const [activeHow, setActiveHow] = useState<number>(1);
  const [activePipe, setActivePipe] = useState<number>(1);
  const [pipeAuto, setPipeAuto] = useState<boolean>(true);
  const [pipeHover, setPipeHover] = useState<boolean>(false);

  useEffect(() => {
    if (!pipeAuto || pipeHover) return;
    const id = window.setInterval(() => {
      setActivePipe((prev) => (prev >= AMBASSADOR_STAGES.length ? 1 : prev + 1));
    }, 2600);
    return () => window.clearInterval(id);
  }, [pipeAuto, pipeHover]);

  const howStep = HOW_STEPS.find((s) => s.step === activeHow) ?? HOW_STEPS[0];
  const pipeStage = AMBASSADOR_STAGES.find((s) => s.stage === activePipe) ?? AMBASSADOR_STAGES[0];
  const pipePercent = ((activePipe - 1) / Math.max(1, AMBASSADOR_STAGES.length - 1)) * 100;

  return (
    <div className="amb-docs" aria-label="Documentación del programa">
      <section className="card amb-card amb-card--wide" aria-labelledby="amb-como-titulo">
        <div className="amb-card__head-row">
          <h2 id="amb-como-titulo" className="amb-card__title">Cómo funciona</h2>
          <span className="amb-teaser__pill">Paso {howStep.step} de {HOW_STEPS.length} · Toca cada paso</span>
        </div>

        <div className="amb-how-stage">
          <figure className="amb-figure amb-figure--transparent amb-how-stage__art">
            <img
              key={howStep.img}
              className="amb-how-stage__img"
              src={howStep.img}
              width={900}
              height={580}
              decoding="async"
              alt={howStep.alt}
            />
          </figure>
          <div className="amb-how-stage__caption" key={`cap-${howStep.step}`}>
            <span className="amb-how-stage__badge">Paso {howStep.step}</span>
            <strong>{howStep.title}</strong>
            <p className="portal-muted">{howStep.detail}</p>
          </div>
        </div>

        <ol className="amb-step-cards">
          {HOW_STEPS.map((s) => {
            const isCurrent = activeHow === s.step;
            return (
              <li key={s.step}>
                <button
                  type="button"
                  className={`amb-step-card${isCurrent ? ' is-active' : ''}`}
                  aria-pressed={isCurrent}
                  onClick={() => setActiveHow(s.step)}
                >
                  <span className="amb-step__num" aria-hidden="true">{s.step}</span>
                  <strong>{s.title}</strong>
                  <span className="portal-muted">{s.shortDesc}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      <RankScaleAndSimulator />

      <section className="card amb-card" aria-labelledby="amb-regla-titulo">
        <h2 id="amb-regla-titulo" className="amb-card__title">Regla de cobro</h2>
        <div className="amb-rule">
          <div className="amb-rule__no">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            <span>Visita o cotización</span>
            <b>Sin comisión</b>
          </div>
          <div className="amb-rule__yes">
            <CupMoneyIcon size={18} />
            <span>Pago confirmado</span>
            <b>Genera comisión</b>
          </div>
        </div>
        <p>Se aprueba y paga <strong>únicamente cuando el cliente referido contrata y realiza el pago real del servicio</strong>.</p>
        <details className="amb-details">
          <summary>Cómo vinculamos a tu cliente</summary>
          <p>Usamos un identificador de navegador durante 30 días y huella técnica anónima. Tú ves visitas y personas distintas.</p>
        </details>
      </section>

      <section className="card amb-card" aria-labelledby="amb-pago-titulo">
        <h2 id="amb-pago-titulo" className="amb-card__title">Método de pago</h2>
        <ul className="amb-chips" aria-label="Formas de cobro">
          {PAYOUT_METHODS.map((m) => (
            <li key={m} className="amb-chip-pay">
              <PayoutMethodIcon method={m} />
              <span>{m}</span>
            </li>
          ))}
        </ul>
        <p>Pagamos vía <strong>Tarjeta CUP o Transfermóvil</strong>. Tu número completo va cifrado y solo ves los últimos 4 dígitos.</p>
        <details className="amb-details">
          <summary>Privacidad de tu tarjeta</summary>
          <p>El administrador solo accede al número completo cuando existe una comisión aprobada pendiente de transferencia.</p>
        </details>
      </section>

      <section
        className="card amb-card amb-card--wide"
        aria-labelledby="amb-seguimiento-titulo"
        onMouseEnter={() => setPipeHover(true)}
        onMouseLeave={() => setPipeHover(false)}
      >
        <div className="amb-card__head-row">
          <h2 id="amb-seguimiento-titulo" className="amb-card__title">Seguimiento de tu cliente</h2>
          <div className="amb-pipe-controls">
            <span className="amb-teaser__pill">Etapa {activePipe} de {AMBASSADOR_STAGES.length}</span>
            <button
              type="button"
              className={`amb-pipe-toggle${pipeAuto ? ' is-live' : ''}`}
              aria-pressed={pipeAuto}
              onClick={() => setPipeAuto((v) => !v)}
            >
              <span className="amb-pipe-toggle__dot" aria-hidden="true" />
              {pipeAuto ? 'En vivo · Pausar' : 'Reanudar recorrido'}
            </button>
          </div>
        </div>

        <div className="amb-pipe-wrap">
          <div className="amb-pipe-rail" aria-hidden="true">
            <span className="amb-pipe-rail__fill" style={{ width: `${pipePercent}%` }} />
          </div>
          <ol className="amb-pipe" aria-label="Etapas del seguimiento de tu cliente">
            {AMBASSADOR_STAGES.map((s) => {
              const isDone = s.stage < activePipe;
              const isCurrent = s.stage === activePipe;
              const stateClass = isDone ? 'is-done' : isCurrent ? 'is-current' : '';
              return (
                <li key={s.stage} className={stateClass}>
                  <button
                    type="button"
                    className="amb-pipe__btn"
                    aria-pressed={isCurrent}
                    onClick={() => {
                      setActivePipe(s.stage);
                      setPipeAuto(false);
                    }}
                  >
                    <span className="amb-track__num" aria-hidden="true">{s.stage}</span>
                    <span className="amb-pipe__label">{s.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="amb-pipe-detail" key={activePipe}>
          <div className="amb-pipe-detail__head">
            <span className={`amb-badge${activePipe >= 4 ? ' amb-badge--ok' : ''}`}>Etapa {pipeStage.stage}</span>
            <strong>{pipeStage.label}</strong>
            {activePipe === 4 && (
              <span className="amb-pipe-unlock">
                <CupMoneyIcon size={15} /> Comisión desbloqueada
              </span>
            )}
            {activePipe === 5 && (
              <span className="amb-pipe-unlock">
                <CupMoneyIcon size={15} /> Pago completado
              </span>
            )}
          </div>
          <p className="portal-muted small">{STAGE_DETAILS[activePipe]}</p>
        </div>
      </section>
    </div>
  );
}

// ---------- Acceso y registro ----------

function AmbassadorArea({ user, ready, onGoPanel, currentHash }: { user: PortalUser | null; ready: boolean; onGoPanel: () => void; currentHash: string }) {
  const [profile, setProfile] = useState<MyAmbassador | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const userId = user?.id ?? null;

  const reloadProfile = useCallback(async (uid: string | null) => {
    if (!uid) {
      setProfile(null);
      setIsAdminUser(false);
      setLoadedUserId(null);
      return;
    }
    setLoadingProfile(true);
    setLoadError(null);
    try {
      const [amb, adm] = await Promise.all([loadMyAmbassador(), currentUserIsAdmin().catch(() => false)]);
      setIsAdminUser(adm);
      setProfile(amb);
    } catch (err) {
      const adm = await currentUserIsAdmin().catch(() => false);
      setIsAdminUser(adm);
      setProfile(null);
      if (!adm) setLoadError(err instanceof Error ? err.message : 'No pudimos cargar tu perfil.');
    } finally {
      setLoadedUserId(uid);
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    void reloadProfile(userId);
  }, [userId, reloadProfile]);

  const waitingProfile = loadingProfile || (Boolean(userId) && loadedUserId !== userId);

  useEffect(() => {
    if (user && !waitingProfile && (profile || isAdminUser) && currentHash === '#acceso') {
      onGoPanel();
    }
  }, [user, waitingProfile, profile, isAdminUser, currentHash, onGoPanel]);

  if (!ready) return <p className="portal-muted">Cargando…</p>;
  if (!user) return <AmbassadorAccess onSignedIn={onGoPanel} />;

  return (
    <div className="amb-panel">
      <div className="amb-panel__bar">
        <p className="portal-muted">Sesión: {user.email}</p>
        <button type="button" className="btn btn--ghost btn--small" onClick={() => void signOut()}>Cerrar sesión</button>
      </div>
      {waitingProfile && <p className="portal-muted">Cargando tu perfil…</p>}
      {!waitingProfile && loadError && (
        <div className="amb-empty">
          <p className="portal-note portal-note--err" role="alert">{loadError}</p>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => void reloadProfile(userId)}>Intentar de nuevo</button>
        </div>
      )}
      {!waitingProfile && !loadError && !profile && !isAdminUser && <RegisterForm onDone={onGoPanel} />}
      {!waitingProfile && !loadError && (profile || isAdminUser) && (
        <section className="card amb-card amb-session-bridge" aria-labelledby="amb-panel-bridge-titulo">
          <div className="amb-session-bridge__copy">
            <span className="eyebrow">{profile ? 'Panel activo' : 'Modo Admin Maestro'}</span>
            <h2 id="amb-panel-bridge-titulo">
              {profile ? profile.full_name : user.email}{' '}
              <span className="amb-code">{profile ? profile.code : 'Rango 5 · Desbloqueado'}</span>
            </h2>
            <p className="portal-muted">Tu panel de embajador tiene espacio propio para tu enlace, kit 9:16, referidos y cobros.</p>
          </div>
          <div className="amb-session-bridge__actions">
            <button type="button" className="btn btn--primary" onClick={onGoPanel}>
              Ir a mi panel de embajador
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

export function AmbassadorAccess({ onSignedIn }: { onSignedIn?: () => void }) {
  const [mode, setMode] = useState<'entrar' | 'crear'>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [hp, setHp] = useState('');
  const [signup, setSignup] = useState<SignupInput>({ name: '', email: '', phone: '', password: '', confirm: '', terms: false });
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const startedAt = useRef(Date.now());
  const creating = mode === 'crear';
  const full: SignupInput = { ...signup, email, password };
  const signupOk = canSubmitSignup(full);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Escribe un correo válido.');
    if (password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    if (creating) {
      setShowAll(true);
      if (!signupOk) return setError('Revisa los campos marcados antes de crear la cuenta.');
    }
    // Envío automático: no se hace nada y no se revela el motivo.
    if (looksAutomated({ honeypot: hp, startedAt: startedAt.current })) return;
    setBusy(true);
    try {
      if (mode === 'entrar') {
        await signIn(email, password);
        onSignedIn?.();
      } else {
        const hasSession = await signUp(email, password, { fullName: signup.name, phone: `${CUBA_PREFIX} ${signup.phone}` });
        if (hasSession) onSignedIn?.();
        else setInfo('Te enviamos un correo para confirmar la cuenta. Confírmala y vuelve a entrar aquí para completar tu registro.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos completar la acción. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card portal-card amb-access__card" aria-labelledby="amb-acceso-titulo">
      <h2 id="amb-acceso-titulo">Entra o regístrate como embajador</h2>
      <p className="portal-muted">Usa un correo y una contraseña. Después completas tu perfil de cobro.</p>
      <div className="seg" role="tablist" aria-label="Acceso de embajadores">
        <button type="button" role="tab" aria-selected={mode === 'entrar'} className={mode === 'entrar' ? 'seg__btn is-on' : 'seg__btn'} onClick={() => setMode('entrar')}>
          Iniciar sesión
        </button>
        <button type="button" role="tab" aria-selected={mode === 'crear'} className={mode === 'crear' ? 'seg__btn is-on' : 'seg__btn'} onClick={() => setMode('crear')}>
          Crear cuenta
        </button>
      </div>
      <form className="portal-form" onSubmit={onSubmit} noValidate>
        <Honeypot value={hp} onChange={setHp} />
        <label>
          Correo
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
          />
        </label>
        {creating && (
          <RegisterFields
            values={full}
            errors={signupOk ? ({} as SignupErrors) : validateSignup(full)}
            showAll={showAll}
            onChange={(patch) => setSignup((s) => ({ ...s, ...patch }))}
            touched={touched}
            onTouch={(f) => setTouched((t) => new Set(t).add(f))}
          />
        )}
        <button className="btn btn--primary btn--block" type="submit" disabled={busy || (creating && !signupOk)}>
          {busy ? 'Un momento…' : mode === 'entrar' ? 'Entrar' : 'Crear cuenta'}
        </button>
        {error && <p className="portal-note portal-note--err" role="alert">{error}</p>}
        {info && <p className="portal-note portal-note--ok" role="status">{info}</p>}
      </form>
    </section>
  );
}

export function RegisterForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [holder, setHolder] = useState('');
  const [card, setCard] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hp, setHp] = useState('');
  const startedAt = useRef(Date.now());

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const problem = validateRegistration({ name, phone, holder, card });
    if (problem) return setError(problem);
    if (looksAutomated({ honeypot: hp, startedAt: startedAt.current })) return;
    setBusy(true);
    try {
      await registerAmbassador({ name, phone, holder, card });
      setCard('');
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos completar el registro.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card portal-card amb-register" aria-labelledby="amb-registro-titulo">
      <h2 id="amb-registro-titulo">Completa tu registro</h2>
      <p className="portal-muted">Tu teléfono, titular y tarjeta se guardan cifrados. Después de guardarlos, solo verás los últimos 4 dígitos de tu tarjeta.</p>
      <form className="portal-form" onSubmit={onSubmit} noValidate>
        <Honeypot value={hp} onChange={setHp} />
        <label>
          Nombre completo
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} required />
        </label>
        <label>
          Teléfono (Transfermóvil)
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="+53 5 000 0000" maxLength={25} required />
        </label>
        <label>
          Titular de la tarjeta CUP
          <input value={holder} onChange={(e) => setHolder(e.target.value)} autoComplete="cc-name" maxLength={80} required />
        </label>
        <label>
          Número de tarjeta CUP (16 dígitos)
          <input
            value={card}
            onChange={(e) => setCard(formatCardInput(e.target.value))}
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            placeholder="0000 0000 0000 0000"
            maxLength={19}
            required
          />
        </label>
        <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
          {busy ? 'Guardando…' : 'Crear mi perfil de embajador'}
        </button>
        {error && <p className="portal-note portal-note--err" role="alert">{error}</p>}
      </form>
    </section>
  );
}

// ---------- Panel del embajador ----------

export function AmbassadorDashboard({ profile, onChanged }: { profile: MyAmbassador; onChanged: () => void }) {
  const tiers = useAmbassadorTiers();
  const monthlyGoal = useAmbassadorMonthlyGoal();
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedPitch, setCopiedPitch] = useState(false);
  const [storyTheme, setStoryTheme] = useState<StoryThemeId>('negocios');
  const storyCanvasRef = useRef<HTMLCanvasElement>(null);

  const loadReferrals = useCallback(async () => {
    try {
      setReferrals(await listMyReferrals());
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'No pudimos cargar tus clientes.');
    }
  }, []);

  useEffect(() => {
    void loadReferrals();
  }, [loadReferrals]);

  const summary = useMemo(() => summarizeReferrals(referrals), [referrals]);
  const tier = tierFor(summary.paid, tiers);
  const link = ambassadorLink(profile.code);

  useEffect(() => {
    const canvas = storyCanvasRef.current;
    if (!canvas) return;
    try {
      drawAmbassadorStory(canvas, { code: profile.code, link, themeId: storyTheme, minCupLabel: '36 000 CUP' });
    } catch {
      /* en navegadores sin 2D canvas se omite vista previa */
    }
  }, [profile.code, link, storyTheme]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const copyPitch = async () => {
    const text = `Te recomiendo Studio Lexair para hacer la página web o catálogo de tu negocio con pedidos por WhatsApp. Entra con mi enlace personal: ${link}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPitch(true);
      setTimeout(() => setCopiedPitch(false), 2000);
    } catch {
      setCopiedPitch(false);
    }
  };

  const downloadStory = () => {
    const canvas = storyCanvasRef.current;
    if (!canvas) return;
    drawAmbassadorStory(canvas, { code: profile.code, link, themeId: storyTheme, minCupLabel: '36 000 CUP' });
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `historia-studiolexair-${profile.code}-${storyTheme}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    }, 'image/png');
  };

  const goalPct = monthlyGoal.active && monthlyGoal.target_paid > 0
    ? Math.min(100, Math.round((summary.paid / monthlyGoal.target_paid) * 100))
    : 0;

  return (
    <div className="amb-dash">
      <div className="amb-dash__head">
        <div>
          <p className="eyebrow">Embajador</p>
          <h2 className="amb-dash__name">{profile.full_name} <span className="amb-code">{profile.code}</span></h2>
        </div>
      </div>

      {monthlyGoal.active && (
        <section className="card amb-card amb-goal-banner" aria-labelledby="amb-goal-titulo">
          <div className="amb-card__head-row">
            <div>
              <span className="amb-badge amb-badge--ok">Bono activo</span>
              <h3 id="amb-goal-titulo" className="amb-card__title">{monthlyGoal.title}</h3>
              <p className="portal-muted">
                Completa {monthlyGoal.target_paid} clientes pagados antes de {monthlyGoal.ends_label} y suma +{formatCup(monthlyGoal.bonus_cup)} extra.
              </p>
            </div>
            <strong>{summary.paid} / {monthlyGoal.target_paid}</strong>
          </div>
          <ProgressBar percent={goalPct} label="Avance del reto del mes" />
        </section>
      )}

      <div className="amb-grid">
        <section className="card amb-card amb-rank" aria-labelledby="amb-rango-titulo">
          <h3 id="amb-rango-titulo" className="amb-card__title">Tu rango</h3>
          <div className="amb-rank__hero">
            <RankEmblem rank={tier.rank} size={52} />
            <div>
              <p className="amb-rank__name">Rango {tier.rank} · {tier.name}</p>
              <p className="amb-rank__cup amb-cup-inline">
                <CupMoneyIcon size={17} />
                <span>{formatCup(tier.cup)} por cliente con pago real</span>
              </p>
            </div>
          </div>
          <ProgressBar percent={tier.percent} label={tier.next ? `Progreso hacia ${tier.next.name}` : 'Rango máximo alcanzado'} />
          <p className="portal-muted">
            {tier.next
              ? `Clientes con pago real: ${tier.paid}. Te faltan ${tier.remaining} para ${tier.next.name} (${formatCup(tier.next.cup)} por cliente).`
              : `Clientes con pago real: ${tier.paid}. Tienes la comisión máxima.`}
          </p>
        </section>

        <section className="card amb-card" aria-labelledby="amb-enlace-titulo">
          <h3 id="amb-enlace-titulo" className="amb-card__title">Tu enlace y kit 9:16</h3>
          <div className="amb-link">
            <input readOnly value={link} aria-label="Tu enlace de referido" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn btn--primary btn--small" onClick={() => void copyLink()}>
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <p className="portal-muted">Quien entre con tu enlace queda vinculado a ti durante 30 días.</p>
          <div className="amb-kit">
            <div className="amb-kit__themes" role="group" aria-label="Estilo de historia 9:16">
              {STORY_THEMES.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  className={`btn btn--small ${storyTheme === th.id ? 'btn--primary' : 'btn--ghost'}`}
                  onClick={() => setStoryTheme(th.id)}
                >
                  {th.label}
                </button>
              ))}
            </div>
            <div className="amb-kit__row">
              <canvas ref={storyCanvasRef} className="amb-kit__canvas" aria-label="Vista previa de historia 9:16 con código QR" />
              <div className="amb-kit__actions">
                <button type="button" className="btn btn--primary btn--small" onClick={downloadStory}>
                  Descargar historia 9:16 (PNG)
                </button>
                <button type="button" className="btn btn--ghost btn--small" onClick={() => void copyPitch()}>
                  {copiedPitch ? 'Mensaje copiado' : 'Copiar mensaje WhatsApp'}
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="card amb-card amb-stats" aria-labelledby="amb-stats-titulo">
          <h3 id="amb-stats-titulo" className="amb-card__title">Resumen</h3>
          <dl className="amb-stats__grid">
            <div><dt>Clientes pagados</dt><dd>{summary.paid}</dd></div>
            <div><dt>En proceso</dt><dd>{summary.inProgress}</dd></div>
            <div><dt>Visitas al enlace</dt><dd>{profile.visits}</dd></div>
            <div><dt>Personas distintas</dt><dd>{profile.visitors}</dd></div>
            <div><dt>Prospectos con tu enlace</dt><dd>{profile.leads}</dd></div>
            <div><dt>Comisión aprobada</dt><dd className="amb-cup-inline"><CupMoneyIcon size={16} />{formatCup(summary.approvedCup)}</dd></div>
            <div><dt>Transferido</dt><dd className="amb-cup-inline"><CupMoneyIcon size={16} />{formatCup(summary.transferredCup)}</dd></div>
            <div><dt>Pendiente de transferir</dt><dd className="amb-cup-inline"><CupMoneyIcon size={16} />{formatCup(summary.pendingCup)}</dd></div>
          </dl>
        </section>

        <PayoutCard profile={profile} onSaved={onChanged} />
      </div>

      <AddReferralForm onAdded={() => void loadReferrals()} />

      <section className="card amb-card amb-list-card" aria-labelledby="amb-clientes-titulo">
        <h3 id="amb-clientes-titulo" className="amb-card__title">Tus clientes referidos</h3>
        {loadError && <p className="portal-note portal-note--err" role="alert">{loadError}</p>}
        {!loadError && referrals.length === 0 && <p className="portal-muted">Todavía no tienes clientes registrados. Agrega uno arriba o espera a que alguien entre con tu enlace.</p>}
        <ul className="amb-list">
          {referrals.map((r) => (
            <ReferralItem key={r.id} referral={r} />
          ))}
        </ul>
      </section>
    </div>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const p = Math.min(100, Math.max(0, percent));
  return (
    <div className="amb-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p}>
      <svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <rect x="0" y="0" width="100" height="10" className="amb-progress__track" />
        <rect x="0" y="0" width={p} height="10" className="amb-progress__fill" />
      </svg>
      <span className="amb-progress__value">{p}%</span>
    </div>
  );
}

export function ReferralItem({ referral: r }: { referral: Referral }) {
  const current = r.stage;
  return (
    <li className="amb-ref">
      <div className="amb-ref__head">
        <div>
          <strong>{r.client_name}</strong>
          {r.client_business && <span className="portal-muted"> · {r.client_business}</span>}
        </div>
        <span className={r.paid_at ? 'amb-badge amb-badge--ok' : 'amb-badge'}>Etapa {current}</span>
      </div>
      <ol className="amb-track" aria-label={`Seguimiento de ${r.client_name}`}>
        {AMBASSADOR_STAGES.map((s) => {
          const state = s.stage < current ? 'is-done' : s.stage === current ? 'is-current' : '';
          return (
            <li key={s.stage} className={state} aria-current={s.stage === current ? 'step' : undefined}>
              <span className="amb-track__num" aria-hidden="true">{s.stage}</span>
              <span>{s.label}</span>
            </li>
          );
        })}
      </ol>
      <p className="amb-ref__meta">
        <span>{stageLabel(current)}</span>
        <span> · {STAGE_DETAILS[current] ?? ''}</span>
        {r.commission_cup !== null && <span> · Comisión: {formatCup(r.commission_cup)}</span>}
        {r.transfer_sent_at && <span> · Transferida el {shortDate(r.transfer_sent_at)}</span>}
      </p>
    </li>
  );
}

export function AddReferralForm({ onAdded }: { onAdded: () => void }) {
  const [client, setClient] = useState('');
  const [business, setBusiness] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setOk(null);
    if (client.trim().length < 2) return setError('Escribe el nombre de tu cliente.');
    setBusy(true);
    try {
      await addReferral({ client, business, note });
      setClient('');
      setBusiness('');
      setNote('');
      setOk('Cliente registrado. Yolexis actualizará su estado aquí.');
      onAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos registrar al cliente.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card amb-card" aria-labelledby="amb-agregar-titulo">
      <h3 id="amb-agregar-titulo" className="amb-card__title">Registrar un cliente</h3>
      <p className="portal-muted">Si le presentaste StudioLexair a alguien directamente, regístralo aquí para seguir su proceso.</p>
      <form className="portal-form amb-form-row" onSubmit={onSubmit} noValidate>
        <label>
          Nombre del cliente
          <input value={client} onChange={(e) => setClient(e.target.value)} maxLength={120} required />
        </label>
        <label>
          Negocio (opcional)
          <input value={business} onChange={(e) => setBusiness(e.target.value)} maxLength={120} />
        </label>
        <label>
          Nota (opcional)
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        </label>
        <button className="btn btn--primary" type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Registrar'}</button>
        {error && <p className="portal-note portal-note--err" role="alert">{error}</p>}
        {ok && <p className="portal-note portal-note--ok" role="status">{ok}</p>}
      </form>
    </section>
  );
}

export function PayoutCard({ profile, onSaved }: { profile: MyAmbassador; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState(profile.phone);
  const [holder, setHolder] = useState(profile.holder);
  const [card, setCard] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setOk(null);
    const problem = validatePayout({ phone, holder, card });
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await updatePayout({ phone, holder, card });
      setEditing(false);
      setCard('');
      setOk('Datos de cobro actualizados.');
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardar los datos.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card amb-card" aria-labelledby="amb-cobro-titulo">
      <h3 id="amb-cobro-titulo" className="amb-card__title">Datos de cobro</h3>
      <dl className="amb-stats__grid amb-stats__grid--compact">
        <div><dt>Titular</dt><dd>{profile.holder || '-'}</dd></div>
        <div><dt>Tarjeta CUP</dt><dd>{profile.last4 ? maskLast4(profile.last4) : '-'}</dd></div>
        <div><dt>Teléfono</dt><dd>{profile.phone ? maskPhone(profile.phone) : '-'}</dd></div>
      </dl>
      <p className="portal-muted">Métodos: {PAYOUT_METHODS.join(', ')}.</p>
      {!editing && (
        <button type="button" className="btn btn--ghost btn--small" onClick={() => setEditing(true)}>Actualizar datos de cobro</button>
      )}
      {editing && (
        <form className="portal-form" onSubmit={onSubmit} noValidate>
          <label>
            Teléfono (Transfermóvil)
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={25} required />
          </label>
          <label>
            Titular de la tarjeta CUP
            <input value={holder} onChange={(e) => setHolder(e.target.value)} maxLength={80} required />
          </label>
          <label>
            Nuevo número de tarjeta CUP (16 dígitos)
            <input
              value={card}
              onChange={(e) => setCard(formatCardInput(e.target.value))}
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              placeholder="0000 0000 0000 0000"
              maxLength={19}
              required
            />
          </label>
          <div className="amb-form-actions">
            <button className="btn btn--primary btn--small" type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
            <button className="btn btn--ghost btn--small" type="button" onClick={() => { setEditing(false); setError(null); }}>Cancelar</button>
          </div>
          {error && <p className="portal-note portal-note--err" role="alert">{error}</p>}
        </form>
      )}
      {!editing && ok && <p className="portal-note portal-note--ok" role="status">{ok}</p>}
    </section>
  );
}
