// Panel de «Finalizar»: inicia sesión (o se registra) y crea el enlace temporal de 24 h de tu catálogo.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { currentUser, onAuthChange, signIn, signUp, type PortalUser } from '../lib/collab';
import { absoluteCatalogUrl, createCatalogLink, type CatalogLink } from '../lib/catalogLink';
import type { EditorDoc } from './editorState';

export function CatalogLinkPanel({ doc }: { doc: EditorDoc }) {
  const [user, setUser] = useState<PortalUser | null | undefined>(undefined);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [link, setLink] = useState<(CatalogLink & { full: string }) | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    currentUser().then((u) => alive && setUser(u)).catch(() => alive && setUser(null));
    const off = onAuthChange((u) => setUser(u));
    return () => {
      alive = false;
      off();
    };
  }, []);

  // Con sesión iniciada, el enlace se crea solo (una sola vez por apertura del panel).
  const autoRef = useRef(false);
  useEffect(() => {
    if (user && !autoRef.current) {
      autoRef.current = true;
      void create();
    }
    // create usa el doc actual; se dispara al obtener sesión.
  }, [user]);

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
          setNotice('Te enviamos un correo para confirmar tu cuenta. Confírmala y vuelve aquí para crear tu enlace.');
          setMode('login');
        }
      }
    } catch (err) {
      setError((err as Error).message || 'No pudimos iniciar sesión.');
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    setError('');
    setCopied(false);
    setBusy(true);
    try {
      const r = await createCatalogLink(doc);
      setLink({ ...r, full: absoluteCatalogUrl(r.url) });
    } catch (err) {
      setError((err as Error).message || 'No pudimos crear tu enlace.');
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
      setCopied(false);
      setError('No pudimos copiar. Selecciona el enlace y cópialo a mano.');
    }
  };

  if (user === undefined) return <p className="ed-hint">Revisando tu sesión…</p>;

  if (!user) {
    return (
      <form className="ed-link-panel" onSubmit={submitAuth} aria-label="Inicia sesión para crear tu enlace">
        <p className="ed-hint">Para crear el enlace de 24 h entra o regístrate. Al entrar, el enlace se crea solo y queda uno por cliente.</p>
        <div className="ed-seg" role="tablist" aria-label="Acceso">
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'is-on' : ''} onClick={() => setMode('login')}>Iniciar sesión</button>
          <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'is-on' : ''} onClick={() => setMode('signup')}>Crear cuenta</button>
        </div>
        <label className="ed-field">
          <span>Correo</span>
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="ed-field">
          <span>Contraseña</span>
          <input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="ed-error" role="alert">{error}</p>}
        {notice && <p className="ed-hint" role="status">{notice}</p>}
        <button type="submit" className="ed-primary" disabled={busy}>{busy ? 'Un momento…' : mode === 'login' ? 'Entrar' : 'Crear cuenta'}</button>
      </form>
    );
  }

  return (
    <div className="ed-link-panel">
      <p className="ed-hint">Sesión iniciada como {user.email}. El enlace caduca 24 horas después de crearlo.</p>
      {!link && busy && <p className="ed-hint" role="status">Creando tu enlace…</p>}
      {!link && !busy && error && (
        <button type="button" className="ed-primary" onClick={create}>Reintentar</button>
      )}
      {link && (
        <div className="ed-link-result">
          <label className="ed-field">
            <span>{link.reused ? 'Tu enlace (catálogo actualizado)' : 'Tu enlace nuevo'}</span>
            <input readOnly value={link.full} onFocus={(e) => e.currentTarget.select()} />
          </label>
          <p className="ed-hint">Caduca: {new Date(link.expires_at).toLocaleString('es')}</p>
          <div className="ed-row__actions">
            <button type="button" className="ed-primary" onClick={copy}>{copied ? 'Copiado' : 'Copiar enlace'}</button>
            <a className="ed-ghost" href={link.url} target="_blank" rel="noopener">Abrir</a>
            <button type="button" onClick={create} disabled={busy}>Actualizar catálogo</button>
          </div>
        </div>
      )}
      {error && <p className="ed-error" role="alert">{error}</p>}
    </div>
  );
}
