import { SiteStatus } from './components/SiteStatus';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Icon } from './components/Icon';
import { ClientsAdmin } from './admin/ClientsAdmin';
import { AmbassadorsAdmin } from './admin/AmbassadorsAdmin';
import { RateEditor } from './admin/RateEditor';
import { ContractsAdmin } from './admin/ContractsAdmin';
import { RepoViewer } from './components/RepoViewer';
import { getSupabase, SUPABASE_URL } from './lib/supabase';
import { selloHtml } from './lib/viral';
import { formatQuoteDate, type QuoteRecord } from './lib/quotes';
import {
  PROJECT_CATEGORIES,
  formatCup,
  type ProjectCategory,
  type RepoPlan,
  type RepoProject,
} from './data/repo';

// Panel privado /admin. El acceso real lo decide Supabase: solo un perfil con rol ADMIN
// puede leer o escribir en las tablas web_* (políticas RLS con is_admin()).
type Tab = 'publicar' | 'proyectos' | 'planes' | 'prospectos' | 'clientes' | 'embajadores' | 'contratos' | 'estado';
type Lead = {
  id: string; created_at: string; name: string | null; phone: string | null; email: string | null;
  business: string | null; source: string; plan_code: string | null; modules: string[]; message: string | null; status: string;
  ambassador_code: string | null;
};

const LEAD_STATUS = ['nuevo', 'contactado', 'cerrado'] as const;

function slugify(s: string): string {
  return s
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'proyecto';
}

function isValidUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidImage(v: string): boolean {
  return v.startsWith('/') || isValidUrl(v);
}

export function AdminPage() {
  const sb = getSupabase();
  const [session, setSession] = useState<{ email: string; id: string } | null>(null);
  const [checking, setChecking] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('publicar');

  useEffect(() => {
    document.title = 'Panel Studio Lexair';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';
  }, []);

  const verify = useCallback(async () => {
    if (!sb) return;
    const { data } = await sb.auth.getUser();
    if (!data.user) {
      setSession(null);
      setChecking(false);
      return;
    }
    const { data: prof } = await sb.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
    if (prof?.role === 'ADMIN') {
      setSession({ email: data.user.email ?? '', id: data.user.id });
    } else {
      await sb.auth.signOut();
      setLoginError('Esta cuenta no tiene acceso al panel.');
      setSession(null);
    }
    setChecking(false);
  }, [sb]);

  useEffect(() => {
    if (!sb) {
      setChecking(false);
      return;
    }
    void verify();
    const { data: sub } = sb.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setSession(null);
    });
    return () => sub.subscription.unsubscribe();
  }, [sb, verify]);

  if (!sb) {
    return (
      <Shell>
        <div className="adm-card adm-card--narrow">
          <h1>Panel no configurado</h1>
          <p className="adm-muted">Falta la clave publicable de Supabase en la configuración de la web.</p>
        </div>
      </Shell>
    );
  }

  if (checking) {
    return (
      <Shell>
        <p className="adm-muted">Verificando acceso...</p>
      </Shell>
    );
  }

  if (!session) {
    return (
      <Shell>
        <LoginForm
          error={loginError}
          onSignedIn={() => {
            setLoginError(null);
            setChecking(true);
            void verify();
          }}
        />
      </Shell>
    );
  }

  return (
    <Shell
      right={
        <div className="adm-session">
          <span className="adm-muted">{session.email}</span>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => void sb.auth.signOut()}>
            Salir
          </button>
        </div>
      }
    >
      <nav className="adm-tabs" aria-label="Secciones del panel">
        {(
          [
            ['publicar', 'Publicar proyecto', 'send'],
            ['proyectos', 'Proyectos', 'grid'],
            ['planes', 'Planes', 'cart'],
            ['prospectos', 'Prospectos', 'users'],
            ['clientes', 'Clientes', 'key'],
            ['embajadores', 'Embajadores', 'users'],
            ['contratos', 'Contratos', 'doc'],
            ['estado', 'Estado', 'grid'],
          ] as const
        ).map(([id, label, icon]) => (
          <button key={id} type="button" className="adm-tab" aria-pressed={tab === id} onClick={() => setTab(id)}>
            <Icon name={icon} size={16} /> {label}
          </button>
        ))}
      </nav>
      {tab === 'publicar' && <PublishForm />}
      {tab === 'proyectos' && <ProjectsList />}
      {tab === 'planes' && <PlansEditor />}
      {tab === 'prospectos' && <LeadsList />}
      {tab === 'clientes' && <ClientsAdmin />}
      {tab === 'embajadores' && <AmbassadorsAdmin />}
      {tab === 'contratos' && <ContractsAdmin />}
      {tab === 'estado' && <SiteStatus />}
    </Shell>
  );
}

function Shell({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="adm">
      <header className="adm-top">
        <a href="/" className="adm-brand" aria-label="Volver a la web">
          <span className="adm-brand__mark">SL</span>
          <span>Panel <strong>StudioLexair</strong></span>
        </a>
        {right}
      </header>
      <main className="adm-main">{children}</main>
    </div>
  );
}

function LoginForm({ error, onSignedIn }: { error: string | null; onSignedIn: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(error);
  const sb = getSupabase();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!sb) return;
    setBusy(true);
    setMsg(null);
    const { error: err } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) {
      setMsg('Correo o contraseña incorrectos.');
      return;
    }
    setPassword('');
    onSignedIn();
  };

  return (
    <form className="adm-card adm-card--narrow adm-login" onSubmit={submit}>
      <span className="adm-login__icon">
        <Icon name="shield" size={26} />
      </span>
      <h1>Acceso privado</h1>
      <p className="adm-muted">Solo para la administración de Studio Lexair.</p>
      <label className="field">
        <span>Correo</span>
        <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="field">
        <span>Contraseña</span>
        <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {msg && <p className="config__error" role="alert">{msg}</p>}
      <button type="submit" className="btn btn--primary btn--lg" disabled={busy}>
        {busy ? 'Entrando...' : 'Entrar'}
      </button>
      <p className="adm-muted adm-small">Base de datos: {new URL(SUPABASE_URL).host}</p>
    </form>
  );
}

function PublishForm() {
  const sb = getSupabase();
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('Catálogo Avanzado');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [image, setImage] = useState('');
  const [note, setNote] = useState('');
  const [embeddable, setEmbeddable] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [preview, setPreview] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const draft: RepoProject = useMemo(
    () => ({
      id: 'draft', slug: slugify(title), title: title || 'Vista previa', description, project_url: url,
      image_url: image || null, category, tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
      note: note || null, embeddable, featured, active: true, sort_order: 0,
    }),
    [title, url, category, description, tags, image, note, embeddable, featured],
  );

  const validate = (): string | null => {
    if (title.trim().length < 2) return 'Escribe el nombre del proyecto.';
    if (!isValidUrl(url.trim())) return 'El enlace debe empezar por https://';
    if (image && !isValidImage(image.trim())) return 'La imagen debe ser un enlace https o una ruta que empiece por /';
    if (description.length > 400) return 'La descripción no puede pasar de 400 caracteres.';
    return null;
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!sb) return;
    const problem = validate();
    if (problem) {
      setStatus({ kind: 'err', text: problem });
      return;
    }
    setBusy(true);
    setStatus(null);
    const base = slugify(title);
    // Evita colisiones de slug añadiendo un sufijo corto.
    const slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
    const { error } = await sb.from('web_projects').insert({
      slug, title: title.trim(), description: description.trim(), project_url: url.trim(),
      image_url: image.trim() || null, category, tags: draft.tags, note: note.trim() || null,
      embeddable, featured, active: true, sort_order: 100,
    });
    setBusy(false);
    if (error) {
      setStatus({ kind: 'err', text: `No se pudo publicar: ${error.message}` });
      return;
    }
    setStatus({ kind: 'ok', text: `«${title.trim()}» ya está en el repositorio.` });
    setTitle(''); setUrl(''); setDescription(''); setTags(''); setImage(''); setNote(''); setFeatured(false); setEmbeddable(true);
  };

  return (
    <section className="adm-grid">
      <form className="adm-card" onSubmit={submit}>
        <h2>Publicar en el repositorio</h2>
        <p className="adm-muted">Pega el enlace del sitio terminado, pon el nombre y la categoría. Aparecerá en la web al instante.</p>

        <label className="field">
          <span>Enlace del proyecto (https)</span>
          <input type="url" placeholder="https://cliente.vercel.app" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <div className="adm-row">
          <label className="field">
            <span>Nombre del negocio</span>
            <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field">
            <span>Categoría</span>
            <select value={category} onChange={(e) => setCategory(e.target.value as ProjectCategory)}>
              {PROJECT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          <span>Descripción corta</span>
          <textarea rows={3} maxLength={400} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="adm-row">
          <label className="field">
            <span>Etiquetas (separadas por coma)</span>
            <input placeholder="PWA, Catálogo, Bot IA" value={tags} onChange={(e) => setTags(e.target.value)} />
          </label>
          <label className="field">
            <span>Imagen (opcional)</span>
            <input placeholder="https://... o /portfolio/archivo.webp" value={image} onChange={(e) => setImage(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>Nota visible (opcional)</span>
          <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </label>

        <div className="adm-checks">
          <label className="check">
            <input type="checkbox" checked={embeddable} onChange={(e) => setEmbeddable(e.target.checked)} />
            Se puede ver dentro de la web
          </label>
          <label className="check">
            <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
            Destacado
          </label>
        </div>
        <p className="adm-muted adm-small">
          Desactívalo si el sitio muestra un error al abrirse dentro de otra página. En ese caso el visor muestra la vista previa y un botón para abrirlo aparte.
        </p>

        {status && <p className={status.kind === 'ok' ? 'adm-ok' : 'config__error'} role="status">{status.text}</p>}

        <div className="adm-actions">
          <button type="button" className="btn btn--ghost" onClick={() => setPreview(true)} disabled={!isValidUrl(url.trim())}>
            Vista previa en vivo
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Publicando...' : 'Publicar en repositorio'}
          </button>
        </div>
      </form>

      <aside className="adm-card adm-tips">
        <h3>Antes de publicar</h3>
        <ul>
          <li>Revisa que el sitio abre en https y se ve bien en celular.</li>
          <li>Usa la vista previa para comprobar si se puede ver dentro de la web.</li>
          <li>Los datos de contacto de terceros no deben aparecer en la captura.</li>
        </ul>
      </aside>

      {preview && isValidUrl(url.trim()) && <RepoViewer project={{ ...draft, project_url: url.trim() }} onClose={() => setPreview(false)} />}
    </section>
  );
}

function ProjectsList() {
  const sb = getSupabase();
  const [rows, setRows] = useState<RepoProject[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [referrals, setReferrals] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!sb) return;
    const { data, error } = await sb.from('web_projects').select('*').order('sort_order', { ascending: true });
    if (error) setMsg(error.message);
    else setRows((data ?? []) as RepoProject[]);
    // Prospectos atribuidos por el sello de cada proyecto (solo el slug, sin datos personales).
    const leads = await sb.from('web_leads').select('referred_by_slug').not('referred_by_slug', 'is', null).limit(5000);
    if (!leads.error) {
      const counts: Record<string, number> = {};
      for (const r of (leads.data ?? []) as Array<{ referred_by_slug: string | null }>) {
        if (r.referred_by_slug) counts[r.referred_by_slug] = (counts[r.referred_by_slug] ?? 0) + 1;
      }
      setReferrals(counts);
    }
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = async (id: string, fields: Partial<RepoProject>) => {
    if (!sb) return;
    const { error } = await sb.from('web_projects').update(fields).eq('id', id);
    if (error) setMsg(error.message);
    else void load();
  };

  // Consentimiento y verificación: quitar cualquiera de los dos saca el proyecto del directorio.
  const setConsent = (p: RepoProject, on: boolean) =>
    void patch(p.id, on
      ? { directory_consent_at: new Date().toISOString() }
      : { directory_consent_at: null, listed_in_directory: false });
  const setVerified = (p: RepoProject, on: boolean) =>
    void patch(p.id, on
      ? { verified_at: new Date().toISOString() }
      : { verified_at: null, listed_in_directory: false });

  const copySello = async (p: RepoProject) => {
    const html = selloHtml(p.slug);
    if (!html) return setMsg('El identificador del proyecto no es válido para el sello.');
    try {
      await navigator.clipboard.writeText(html);
      setCopied(p.id);
      setMsg(null);
    } catch {
      setMsg('No se pudo copiar automáticamente. Revisa que el navegador permita el portapapeles.');
    }
  };

  const remove = async (p: RepoProject) => {
    if (!sb || !window.confirm(`¿Eliminar «${p.title}» del repositorio?`)) return;
    const { error } = await sb.from('web_projects').delete().eq('id', p.id);
    if (error) setMsg(error.message);
    else void load();
  };

  return (
    <section className="adm-card">
      <h2>Proyectos publicados</h2>
      {msg && <p className="config__error" role="alert">{msg}</p>}
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr><th>Proyecto</th><th>Categoría</th><th>Activo</th><th>Destacado</th><th>Visor</th><th>Consentimiento escrito</th><th>Verificado</th><th>En directorio</th><th>Prospectos por sello</th><th>Sello viral</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td><strong>{p.title}</strong><br /><a className="adm-small" href={p.project_url} target="_blank" rel="noopener noreferrer">{p.project_url}</a></td>
                <td>{p.category}</td>
                <td><input type="checkbox" aria-label={`Activo: ${p.title}`} checked={p.active} onChange={(e) => void patch(p.id, { active: e.target.checked })} /></td>
                <td><input type="checkbox" aria-label={`Destacado: ${p.title}`} checked={p.featured} onChange={(e) => void patch(p.id, { featured: e.target.checked })} /></td>
                <td><input type="checkbox" aria-label={`Se puede ver dentro: ${p.title}`} checked={p.embeddable} onChange={(e) => void patch(p.id, { embeddable: e.target.checked })} /></td>
                <td><input type="checkbox" aria-label={`Consentimiento escrito: ${p.title}`} checked={!!p.directory_consent_at} onChange={(e) => setConsent(p, e.target.checked)} /></td>
                <td><input type="checkbox" aria-label={`Verificado por Studio Lexair: ${p.title}`} checked={!!p.verified_at} onChange={(e) => setVerified(p, e.target.checked)} /></td>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Listar en el directorio: ${p.title}`}
                    checked={!!p.listed_in_directory}
                    disabled={!p.directory_consent_at || !p.verified_at}
                    title={!p.directory_consent_at || !p.verified_at ? 'Requiere consentimiento escrito y verificación' : undefined}
                    onChange={(e) => void patch(p.id, { listed_in_directory: e.target.checked })}
                  />
                </td>
                <td>{referrals[p.slug] ?? 0}</td>
                <td><button type="button" className="btn btn--ghost btn--small" onClick={() => void copySello(p)} aria-label={`Copiar sello viral de ${p.title}`}>{copied === p.id ? 'Copiado' : 'Copiar sello'}</button></td>
                <td><button type="button" className="btn btn--ghost btn--small" onClick={() => void remove(p)}>Eliminar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PlansEditor() {
  const sb = getSupabase();
  const [plans, setPlans] = useState<RepoPlan[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!sb) return;
    void sb.from('web_plans').select('*').order('position').then(({ data, error }) => {
      if (error) setMsg(error.message);
      else setPlans((data ?? []) as RepoPlan[]);
    });
  }, [sb]);

  const update = (code: string, fields: Partial<RepoPlan>) =>
    setPlans((cur) => cur.map((p) => (p.code === code ? { ...p, ...fields } : p)));

  const save = async (p: RepoPlan) => {
    if (!sb) return;
    const price = Math.round(Number(p.price_cup));
    if (!Number.isFinite(price) || price < 0) {
      setMsg('El precio debe ser un número positivo.');
      return;
    }
    const { error } = await sb
      .from('web_plans')
      .update({ name: p.name, subtitle: p.subtitle, price_cup: price, badge: p.badge || null, points: p.points.filter(Boolean).slice(0, 3), active: p.active })
      .eq('code', p.code);
    setMsg(error ? error.message : `${p.name} guardado. Precio: ${formatCup(price)}.`);
  };

  return (
    <section className="adm-plans">
      <RateEditor />
      {msg && <p className="adm-ok" role="status">{msg}</p>}
      {plans.map((p) => (
        <article key={p.code} className="adm-card">
          <h2>Plan {p.position}</h2>
          <label className="field"><span>Nombre</span><input value={p.name} onChange={(e) => update(p.code, { name: e.target.value })} /></label>
          <label className="field"><span>Frase corta</span><input value={p.subtitle} onChange={(e) => update(p.code, { subtitle: e.target.value })} /></label>
          <div className="adm-row">
            <label className="field"><span>Precio (CUP)</span><input type="number" min={0} step={1000} value={p.price_cup} onChange={(e) => update(p.code, { price_cup: Number(e.target.value) })} /></label>
            <label className="field"><span>Etiqueta</span><input value={p.badge ?? ''} placeholder="Más popular" onChange={(e) => update(p.code, { badge: e.target.value })} /></label>
          </div>
          {[0, 1, 2].map((i) => (
            <label key={i} className="field"><span>Punto {i + 1}</span><input value={p.points[i] ?? ''} onChange={(e) => {
              const next = [...p.points]; next[i] = e.target.value; update(p.code, { points: next });
            }} /></label>
          ))}
          <label className="check"><input type="checkbox" checked={p.active} onChange={(e) => update(p.code, { active: e.target.checked })} /> Visible en la web</label>
          <div className="adm-actions"><button type="button" className="btn btn--primary" onClick={() => void save(p)}>Guardar plan</button></div>
        </article>
      ))}
    </section>
  );
}

function LeadsList() {
  const sb = getSupabase();
  const [rows, setRows] = useState<Lead[]>([]);
  const [quotes, setQuotes] = useState<Array<QuoteRecord & { client_name: string; client_phone: string; referred_by_slug: string | null }>>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sb) return;
    const { data, error } = await sb.from('web_leads').select('*').order('created_at', { ascending: false }).limit(200);
    if (error) setMsg(error.message);
    else setRows((data ?? []) as Lead[]);
    const q = await sb
      .from('web_quotes')
      .select('folio,client_name,client_phone,plan_name,payment_mode,cycle,total_cup,first_payment_cup,periodic_cup,referred_by_slug,created_at,expires_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (!q.error) setQuotes((q.data ?? []) as typeof quotes);
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (id: string, status: string) => {
    if (!sb) return;
    const { error } = await sb.from('web_leads').update({ status }).eq('id', id);
    if (error) setMsg(error.message);
    else void load();
  };

  return (
    <section className="adm-card">
      <h2>Prospectos</h2>
      {msg && <p className="config__error" role="alert">{msg}</p>}
      {rows.length === 0 && <p className="adm-muted">Todavía no hay prospectos.</p>}
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr><th>Fecha</th><th>Origen</th><th>Contacto</th><th>Interés</th><th>Mensaje</th><th>Estado</th></tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.id}>
                <td className="adm-small">{new Date(l.created_at).toLocaleString('es-ES')}</td>
                <td>{l.source}{l.ambassador_code && <><br /><span className="adm-small">Embajador {l.ambassador_code}</span></>}</td>
                <td>{l.name ?? '-'}<br /><span className="adm-small">{l.phone ?? l.email ?? ''}</span></td>
                <td className="adm-small">{[l.plan_code, l.business, ...(l.modules ?? [])].filter(Boolean).join(', ') || '-'}</td>
                <td className="adm-small">{l.message ?? ''}</td>
                <td>
                  <select value={l.status} aria-label="Estado del prospecto" onChange={(e) => void setStatus(l.id, e.target.value)}>
                    {LEAD_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="adm-subtitle">Cotizaciones con folio</h2>
      {quotes.length === 0 && <p className="adm-muted">Todavía no hay cotizaciones.</p>}
      {quotes.length > 0 && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr><th>Creada</th><th>Folio</th><th>Cliente</th><th>Plan y modalidad</th><th>Total</th><th>Vence</th><th>Origen</th></tr>
            </thead>
            <tbody>
              {quotes.map((c) => (
                <tr key={c.folio}>
                  <td className="adm-small">{formatQuoteDate(c.created_at ?? '')}</td>
                  <td><strong>{c.folio}</strong></td>
                  <td>{c.client_name}<br /><span className="adm-small">{c.client_phone}</span></td>
                  <td className="adm-small">{c.plan_name} · {c.payment_mode === 'unico' ? 'Pago único' : `Inicial + cuotas (${c.cycle ?? ''})`}</td>
                  <td>{formatCup(c.total_cup)}{c.periodic_cup ? <span className="adm-small"><br />Cuota {formatCup(c.periodic_cup)}</span> : null}</td>
                  <td className="adm-small">{formatQuoteDate(c.expires_at)}</td>
                  <td className="adm-small">{c.referred_by_slug ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
