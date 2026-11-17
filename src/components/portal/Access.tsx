import { useRef, useState, type FormEvent } from 'react';
import { Honeypot } from '../Honeypot';
import { CODE_MAX_FAILS, CODE_WINDOW_MS, checkRate, formatWait, looksAutomated, registerAttempt } from '../../lib/guard';
import {
  checkStatus,
  INVITE_CODE_RE,
  isInviteCode,
  normalizeInviteCode,
  PHASE_NAMES,
  savePendingClaim,
  signIn,
  signUp,
  type ProjectStatus,
} from '../../lib/collab';
import { PhaseTimeline } from './Charts';
import { RegisterFields } from '../RegisterFields';
import { CUBA_PREFIX, canSubmitSignup, validateSignup, type SignupInput, type SignupErrors } from '../../lib/registration';

function errorsFor(s: SignupInput, email: string, password: string): SignupErrors {
  return validateSignup({ ...s, email, password });
}
import { paymentLabel } from './format';

type Mode = 'entrar' | 'crear';

export function AccessPanel({ onSignedIn }: { onSignedIn?: () => void } = {}) {
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [hp, setHp] = useState('');
  const [signup, setSignup] = useState<SignupInput>({ name: '', email: '', phone: '', password: '', confirm: '', terms: false });
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const startedAt = useRef(Date.now());
  const patchSignup = (patch: Partial<SignupInput>) => setSignup((s) => ({ ...s, ...patch }));
  const creating = mode === 'crear';
  const signupOk = canSubmitSignup({ ...signup, email, password, confirm: signup.confirm });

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
    const trimmedCode = code.trim();
    if (trimmedCode && !isInviteCode(trimmedCode)) return setError('El código tiene la forma LEX-XXXX-XXXX.');
    // Envío automático: no se hace nada y no se revela el motivo.
    if (looksAutomated({ honeypot: hp, startedAt: startedAt.current })) return;
    if (trimmedCode) savePendingClaim(trimmedCode);
    setBusy(true);
    try {
      if (mode === 'entrar') {
        await signIn(email, password);
        onSignedIn?.();
      } else {
        const hasSession = await signUp(email, password, { fullName: signup.name, phone: `${CUBA_PREFIX} ${signup.phone}` });
        if (hasSession) {
          onSignedIn?.();
        } else {
          setInfo('Te enviamos un correo para confirmar la cuenta. Confírmala y vuelve a entrar aquí: tu código quedó guardado.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos completar la acción. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="portal-access">
      <section className="card portal-card" aria-labelledby="acceso-titulo">
        <h2 id="acceso-titulo">Entra a tu portal</h2>
        <div className="seg" role="tablist" aria-label="Acceso">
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
              values={{ ...signup, email, password }}
              errors={canSubmitSignup({ ...signup, email, password, confirm: signup.confirm }) ? {} : errorsFor(signup, email, password)}
              showAll={showAll}
              onChange={patchSignup}
              touched={touched}
              onTouch={(f) => setTouched((t) => new Set(t).add(f))}
            />
          )}
          <label>
            Código de proyecto {creating ? '(opcional)' : '(si es tu primera vez)'}
            <input
              value={code}
              onChange={(e) => setCode(normalizeInviteCode(e.target.value))}
              placeholder="LEX-XXXX-XXXX"
              maxLength={14}
              spellCheck={false}
              autoComplete="off"
              aria-describedby="codigo-ayuda"
            />
            <small id="codigo-ayuda" className="portal-muted">Te lo entregamos al contratar. Es secreto: no lo compartas.</small>
          </label>
          <button className="btn btn--primary btn--block" type="submit" disabled={busy || (creating && !signupOk)}>
            {busy ? 'Un momento…' : mode === 'entrar' ? 'Entrar' : 'Crear cuenta'}
          </button>
          {error && <p className="portal-note portal-note--err" role="alert">{error}</p>}
          {info && <p className="portal-note portal-note--ok" role="status">{info}</p>}
        </form>
      </section>
      <StatusLookup />
    </div>
  );
}

export function StatusLookup() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProjectStatus | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    const clean = normalizeInviteCode(code);
    if (!INVITE_CODE_RE.test(clean)) return setError('Escribe el código completo: LEX-XXXX-XXXX.');
    const limit = checkRate('codigos', CODE_MAX_FAILS, CODE_WINDOW_MS);
    if (!limit.allowed) return setError(`Hay demasiados intentos con códigos. Vuelve a intentarlo en ${formatWait(limit.retryInMs)}.`);
    setBusy(true);
    try {
      const status = await checkStatus(clean);
      if (!status.found) {
        registerAttempt('codigos', CODE_WINDOW_MS);
        setError('No encontramos un proyecto con ese código.');
      }
      else setResult(status);
    } catch {
      setError('No pudimos consultar el estado ahora. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card portal-card" aria-labelledby="estado-titulo">
      <h2 id="estado-titulo">Consultar estado con mi código</h2>
      <p className="portal-muted">Ves la fase y el progreso sin iniciar sesión. Los importes solo están en tu portal.</p>
      <form className="portal-form" onSubmit={onSubmit} noValidate>
        <label>
          Código
          <input value={code} onChange={(e) => setCode(normalizeInviteCode(e.target.value))} placeholder="LEX-XXXX-XXXX" maxLength={14} spellCheck={false} autoComplete="off" />
        </label>
        <button className="btn btn--ghost btn--block" type="submit" disabled={busy}>{busy ? 'Consultando…' : 'Consultar estado'}</button>
        {error && <p className="portal-note portal-note--err" role="alert">{error}</p>}
      </form>
      {result && (
        <div className="status-result" role="status">
          <p className="portal-eyebrow">{result.business_name}</p>
          <h3>{result.project_title}</h3>
          {result.phase && <PhaseTimeline phase={result.phase} progress={result.progress_percent ?? 0} />}
          <p className="portal-muted">
            Fase actual: <strong>{result.phase_name ?? PHASE_NAMES[(result.phase ?? 1) - 1]}</strong> · Pago: <strong>{paymentLabel(result.payment_status)}</strong>
          </p>
        </div>
      )}
    </section>
  );
}
