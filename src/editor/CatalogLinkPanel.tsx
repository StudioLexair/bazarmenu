// Diálogo «Finalizar»: comprueba el nombre del enlace, pide sesión si hace falta y crea el enlace de 24 h.
// Con sesión, el enlace se crea solo. Sin sesión, se crea solo al entrar o registrarse.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { whatsappLink } from '../content';
import { currentUser, onAuthChange, signIn, signUp, type PortalUser } from '../lib/collab';
import { absoluteCatalogUrl, checkSlug, createCatalogLink, CatalogLinkError, type CatalogLink } from '../lib/catalogLink';
import { submitLead } from '../lib/leads';
import { cleanSlug, docChars, MAX_DOC_CHARS, slugProblem, suggestSlugs, type CatalogDoc } from './catalogModel';

const HOST = 'studiolexair.ddns.net';

type Step = 'check' | 'name' | 'auth' | 'creating' | 'done';

export function FinishDialog({ doc, onSlugChange, onClose }: { doc: CatalogDoc; onSlugChange?: (s: string) => void; onClose: () => void }) {
  const [slug, setSlug] = useState(() => cleanSlug(doc.name) || 'mi-catalogo');
  const [user, setUser] = useState<PortalUser | null | undefined>(undefined);
  const [step, setStep] = useState<Step>('check');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [suggest, setSuggest] = useState<string[]>([]);
  const [link, setLink] = useState<(CatalogLink & { full: string }) | null>(null);
  const [copied, setCopied] = useState(false);
  const [newName, setNewName] = useState('');
  const [renamedFrom, setRenamedFrom] = useState<string | null>(null);
  const [slugStatus, setSlugStatus] = useState<{ clean: string; ok: boolean; text: string } | null>(null);
  const [requestSent, setRequestSent] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    let alive = true;
    currentUser().then((u) => alive && setUser(u)).catch(() => alive && setUser(null));
    const off = onAuthChange((u) => setUser(u));
    return () => {
      alive = false;
      off();
    };
  }, []);

  /** Revisa formato, tamaño y disponibilidad; después pide sesión o crea el enlace. */
  const proceed = async (candidate: string) => {
    setError('');
    setNotice('');
    setSuggest([]);
    const clean = cleanSlug(candidate);
    setSlug(clean);
    onSlugChange?.(clean);
    const problem = slugProblem(clean);
    if (problem) {
      setError(problem);
      setStep('name');
      return;
    }
    if (docChars(doc) > MAX_DOC_CHARS) {
      setError('El catálogo pesa demasiado por las imágenes. Quita o reduce alguna imagen.');
      setStep('name');
      return;
    }
    setBusy(true);
    setStep('check');
    try {
      const r = await checkSlug(clean);
      if (!r.available) {
        setError(r.reason === 'invalid' ? 'Ese nombre no sirve para el enlace. Usa letras, números, _ o -.' : `«${clean}» ya lo usa otro negocio. Cambia el nombre, o agrega _ o un número.`);
        const opts = suggestSlugs(clean);
        const free: string[] = [];
        for (const o of opts) {
          const c = await checkSlug(o).catch(() => ({ available: false }));
          if (c.available) free.push(o);
        }
        setSuggest(free);
        setStep('name');
        return;
      }
      if (user) {
        await create(clean);
      } else {
        setStep('auth');
      }
    } catch (err) {
      setError((err as Error).message || 'No pudimos comprobar el nombre.');
      setStep('name');
    } finally {
      setBusy(false);
    }
  };

  // Al abrir: revisa el nombre una vez. Si ya hay sesión, el enlace se crea solo.
  useEffect(() => {
    if (user === undefined || started.current) return;
    started.current = true;
    void proceed(slug);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Sesión iniciada mientras el diálogo esperaba: crea el enlace sin más clics.
  useEffect(() => {
    if (user && step === 'auth') void create(slug);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  async function create(name: string) {
    setError('');
    setCopied(false);
    setBusy(true);
    setStep('creating');
    const previous = link?.slug ?? null;
    try {
      const r = await createCatalogLink(doc, name);
      setRenamedFrom(previous && previous !== r.slug ? previous : null);
      setLink({ ...r, full: absoluteCatalogUrl(r.url) });
      setStep('done');
    } catch (err) {
      const e = err as CatalogLinkError;
      if (e.code === 'login') {
        setStep('auth');
      } else {
        setError(e.message || 'No pudimos crear tu enlace. Intenta de nuevo.');
        setStep(e.code === 'taken' ? 'name' : 'done');
        if (e.code === 'taken') setSuggest(suggestSlugs(name).slice(0, 2));
      }
    } finally {
      setBusy(false);
    }
  }

  const submitAuth = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else {
        const active = await signUp(email, password);
        if (!active) {
          setNotice('Te enviamos un correo para confirmar tu cuenta. Confírmala y vuelve aquí: el enlace se creará al entrar.');
          setMode('login');
        }
      }
    } catch (err) {
      setError((err as Error).message || 'No pudimos iniciar sesión.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.full);
      setCopied(true);
    } catch {
      setError('No pudimos copiar. Selecciona el enlace y cópialo a mano.');
    }
  };

  const checkLiveSlug = async () => {
    const clean = cleanSlug(slug);
    setSlug(clean);
    const problem = slugProblem(clean);
    if (problem) {
      setSlugStatus({ clean, ok: false, text: problem });
      return;
    }
    try {
      const r = await checkSlug(clean);
      setSlugStatus(
        r.available
          ? { clean, ok: true, text: `Disponible: /catalogo/${clean}` }
          : { clean, ok: false, text: r.reason === 'reserved' ? `«${clean}» es una ruta reservada del sitio.` : `«${clean}» ya está ocupado.` },
      );
    } catch {
      setSlugStatus({ clean, ok: false, text: 'No pudimos comprobar ahora.' });
    }
  };

  const requestPermanentWeb = () => {
    const targetSlug = link?.slug || cleanSlug(slug) || 'mi-catalogo';
    const targetUrl = link?.full || `https://${HOST}/catalogo/${targetSlug}`;
    void submitLead({
      source: 'editor',
      business: doc.name || targetSlug,
      catalog_slug: targetSlug,
      message: `Solicitud desde /editor para publicar web permanente con enlace /${targetSlug} (${targetUrl})`,
    });
    setRequestSent(true);
    const waText = `Hola Studio Lexair, diseñé mi web en el editor (${doc.name || targetSlug}). Quiero publicarla de forma permanente con la ruta /${targetSlug}. Borrador: ${targetUrl}`;
    window.open(whatsappLink(waText), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="cx-modal-wrap" role="dialog" aria-modal="true" aria-labelledby="cx-finish-title">
      <button type="button" className="cx-drawer-bg" aria-label="Cerrar" onClick={onClose} />
      <section className="cx-modal">
        <header>
          <h2 id="cx-finish-title">Tu enlace de catálogo</h2>
          <button type="button" className="cx-x" onClick={onClose} aria-label="Cerrar">×</button>
        </header>

        <div className="cx-plan-compare" aria-label="Comparativa prueba 24 h vs plan permanente">
          <div>
            <strong>Prueba gratis · 24 h</strong>
            <small>Enlace temporal en /catalogo/{cleanSlug(slug) || 'tu-negocio'} · Sin dominio ni soporte</small>
          </div>
          <div>
            <strong>Plan permanente</strong>
            <small>Enlace fijo en StudioLexair o dominio propio · Cambios, panel y WhatsApp directo</small>
          </div>
        </div>

        {(step === 'name' || step === 'check' || step === 'creating') && (
          <form
            className="cx-stack"
            onSubmit={(e) => {
              e.preventDefault();
              void proceed(slug);
            }}
          >
            <label className="cx-field">
              <span>Nombre en el enlace</span>
              <div className="cx-slug">
                <small>{HOST}/catalogo/</small>
                <input value={slug} onChange={(e) => { setSlug(cleanSlug(e.target.value)); setSlugStatus(null); }} maxLength={40} aria-describedby="cx-slug-help" />
              </div>
              <small id="cx-slug-help" className="cx-muted">Sin espacios ni tildes. Puedes usar letras, números, _ o -.</small>
            </label>
            <div className="cx-row">
              <button type="button" className="cx-btn-ghost" onClick={() => void checkLiveSlug()} disabled={busy}>Comprobar disponibilidad</button>
              {slugStatus && <small className={slugStatus.ok ? 'cx-ok' : 'cx-error'} role="status">{slugStatus.text}</small>}
            </div>
            {step === 'check' && <p className="cx-muted" role="status">Comprobando el nombre…</p>}
            {step === 'creating' && <p className="cx-muted" role="status">Creando tu enlace…</p>}
            {error && <p className="cx-error" role="alert">{error}</p>}
            {suggest.length > 0 && (
              <div className="cx-suggest">
                <span>Puedes usar:</span>
                {suggest.map((s) => (
                  <button key={s} type="button" className="cx-chip" onClick={() => void proceed(s)}>{s}</button>
                ))}
              </div>
            )}
            <button type="submit" className="cx-btn-main" disabled={busy || step !== 'name'}>Usar este nombre</button>
          </form>
        )}

        {step === 'auth' && (
          <form className="cx-stack" onSubmit={submitAuth} aria-label="Inicia sesión para crear tu enlace">
            <p className="cx-muted">Tu enlace es <strong>{HOST}/catalogo/{slug}</strong>. Entra o regístrate y se creará solo.</p>
            <div className="cx-seg" role="tablist" aria-label="Acceso">
              <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'is-on' : ''} onClick={() => setMode('login')}>Entrar</button>
              <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'is-on' : ''} onClick={() => setMode('signup')}>Crear cuenta</button>
            </div>
            <label className="cx-field">
              <span>Correo</span>
              <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label className="cx-field">
              <span>Contraseña</span>
              <input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            {error && <p className="cx-error" role="alert">{error}</p>}
            {notice && <p className="cx-muted" role="status">{notice}</p>}
            <button type="submit" className="cx-btn-main" disabled={busy}>{busy ? 'Un momento…' : mode === 'login' ? 'Entrar y crear enlace' : 'Crear cuenta y enlace'}</button>
          </form>
        )}

        {step === 'done' && link && (
          <div className="cx-stack">
            <p className="cx-ok">{link.reused ? 'Catálogo actualizado.' : '¡Listo! Tu enlace está activo.'}</p>
            <label className="cx-field">
              <span>Tu enlace</span>
              <input readOnly value={link.full} onFocus={(e) => e.currentTarget.select()} />
            </label>
            {renamedFrom && <p className="cx-ok" role="status">Nombre cambiado. El enlace anterior (/catalogo/{renamedFrom}) dejó de funcionar.</p>}
            <p className="cx-muted">Caduca: {new Date(link.expires_at).toLocaleString('es')}. Cuando cambies el catálogo, vuelve a «Finalizar» para actualizarlo.</p>
            {error && <p className="cx-error" role="alert">{error}</p>}
            <div className="cx-row">
              <button type="button" className="cx-btn-main" onClick={copy}>{copied ? 'Copiado' : 'Copiar enlace'}</button>
              <a className="cx-btn-ghost" href={link.url} target="_blank" rel="noopener noreferrer">Abrir</a>
              <button type="button" className="cx-btn-ghost" onClick={() => void create(slug)} disabled={busy}>Actualizar catálogo</button>
            </div>
            <div className="cx-stack" style={{ paddingTop: 6 }}>
              <button type="button" className="cx-btn-main" onClick={requestPermanentWeb}>
                Solicitar esta web exacta a Studio Lexair
              </button>
              {requestSent && <p className="cx-ok" role="status">Solicitud registrada. Continuamos por WhatsApp con el enlace /{link.slug}.</p>}
            </div>
            <form
              className="cx-stack"
              aria-label="Cambiar nombre del enlace"
              onSubmit={(e) => {
                e.preventDefault();
                const next = cleanSlug(newName);
                if (next) void proceed(next);
              }}
            >
              <label className="cx-field">
                <span>Cambiar nombre del negocio en el enlace</span>
                <div className="cx-slug">
                  <small>{HOST}/catalogo/</small>
                  <input value={newName} onChange={(e) => setNewName(cleanSlug(e.target.value))} maxLength={40} placeholder={link.slug} />
                </div>
              </label>
              <p className="cx-muted">Si cambias el nombre se crea un enlace nuevo de 24 h y el anterior se borra y deja de funcionar.</p>
              <button type="submit" className="cx-btn-ghost" disabled={busy || !newName || newName === link.slug}>Cambiar nombre y crear enlace nuevo</button>
            </form>
          </div>
        )}

        {step === 'done' && !link && error && <p className="cx-error" role="alert">{error}</p>}
      </section>
    </div>
  );
}
