import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatCup } from '../data/repo';
import { BAZAR_CATEGORIES, BAZAR_PRICING, type BazarCategory } from '../data/solutions';
import {
  BAZAR_COUNTRIES,
  CUBA_PROVINCES,
  checkBazarSlug,
  createBazarBusinessForSession,
  registerBazarMerchant,
  slugifyBazar,
} from '../lib/bazar';
import { getSupabase } from '../lib/supabase';
import { BazarFooter, BazarSubHeader, useBazarHead } from './BazarChrome';
import { Icon } from './Icon';

const REG_CATEGORIES = BAZAR_CATEGORIES.filter((c) => c.id !== 'Todos') as readonly {
  id: Exclude<BazarCategory, 'Todos'>;
  label: string;
  icon: string;
}[];

export function BazarRegistroPage() {
  useBazarHead('Registrar tu negocio · Bazar Studio Lexair');
  const navigate = useNavigate();

  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [slugStatus, setSlugStatus] = useState<'idle' | 'checking' | 'ok' | 'taken'>('idle');

  const [category, setCategory] = useState<Exclude<BazarCategory, 'Todos'>>('Tienda general');
  const [catalogMode, setCatalogMode] = useState<'bazar' | 'external'>('bazar');
  const [externalUrl, setExternalUrl] = useState('');
  const [country, setCountry] = useState('Cuba');
  const [province, setProvince] = useState('Villa Clara');
  const [municipality, setMunicipality] = useState('');
  const [dial, setDial] = useState('+53');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.auth.getUser().then(({ data }) => {
      if (data.user?.email) setSessionEmail(data.user.email);
    });
  }, []);

  useEffect(() => {
    if (!slugEdited) {
      setSlug(slugifyBazar(name));
    }
  }, [name, slugEdited]);

  useEffect(() => {
    const clean = slugifyBazar(slug);
    if (clean.length < 2) {
      setSlugStatus('idle');
      return;
    }
    setSlugStatus('checking');
    const timer = window.setTimeout(() => {
      checkBazarSlug(clean)
        .then((res) => setSlugStatus(res.available ? 'ok' : 'taken'))
        .catch(() => setSlugStatus('idle'));
    }, 320);
    return () => window.clearTimeout(timer);
  }, [slug]);

  const handleCountryChange = (val: string) => {
    setCountry(val);
    const match = BAZAR_COUNTRIES.find((c) => c.name === val);
    if (match) setDial(match.dial);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Escribe el nombre de tu negocio.');
      return;
    }
    if (catalogMode === 'external' && !/^https?:\/\//i.test(externalUrl.trim())) {
      setError('Escribe la URL de tu tienda externa empezando por https://.');
      return;
    }
    if (phoneDigits.replace(/\D/g, '').length < 6) {
      setError('Escribe un teléfono o WhatsApp válido para recibir pedidos.');
      return;
    }
    if (!acceptTerms) {
      setError('Debes aceptar las condiciones del servicio para continuar.');
      return;
    }

    const fullPhone = `${dial} ${phoneDigits.replace(/[^\d]/g, '')}`.trim();

    setSubmitting(true);
    try {
      const biz = sessionEmail
        ? await createBazarBusinessForSession({
            name: name.trim(),
            slug: slugifyBazar(slug) || undefined,
            category,
            catalog_mode: catalogMode,
            external_url: externalUrl.trim(),
            country,
            province: province.trim() || 'Cuba',
            municipality: municipality.trim(),
            phone: fullPhone,
          })
        : await registerBazarMerchant({
            name: name.trim(),
            slug: slugifyBazar(slug) || undefined,
            category,
            catalog_mode: catalogMode,
            external_url: externalUrl.trim(),
            country,
            province: province.trim() || 'Cuba',
            municipality: municipality.trim(),
            phone: fullPhone,
            email: email.trim(),
            password,
          });

      navigate(`/bazar/bienvenida?s=${encodeURIComponent(biz.slug)}&n=${encodeURIComponent(biz.name)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos completar el registro.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bazar-market">
      <BazarSubHeader
        title="Bazar Studio Lexair"
        subtitle="Alta de comercios y catálogos"
        right={
          <>
            <Link to="/bazar" className="btn btn--ghost btn--small">Explorar Bazar</Link>
            <Link to="/bazar/acceder" className="btn bazar-btn-sky btn--small">Acceder a mi panel</Link>
          </>
        }
      />

      <main className="bazar-auth-main">
        <div className="container">
          <div className="bazar-reg-grid">
            <aside className="bazar-reg-info">
              <span className="bazar-pill-sky">7 días gratis · $583.33 CUP de bienvenida</span>
              <h1>Publica tu negocio en Bazar Studio Lexair</h1>
              <p className="bazar-reg-lead">
                Crea tu vitrina comercial con enlace propio, gestiona tu catálogo en vivo, recibe pedidos directos por WhatsApp y controla tu saldo de permanencia desde un panel claro.
              </p>

              <ul className="bazar-reg-benefits">
                <li>
                  <span className="bazar-reg-benefits__ico"><Icon name="check" size={16} /></span>
                  <div>
                    <strong>Catálogo listo al instante</strong>
                    <p>Sube productos, precios CUP/USD, variantes y stock sin pagar desarrollo inicial.</p>
                  </div>
                </li>
                <li>
                  <span className="bazar-reg-benefits__ico"><Icon name="clock" size={16} /></span>
                  <div>
                    <strong>Créditos de permanencia transparentes</strong>
                    <p>Arrancas con 7 días libres ($583.33 CUP). Luego recargas desde 83,33 CUP/día según el ciclo.</p>
                  </div>
                </li>
                <li>
                  <span className="bazar-reg-benefits__ico"><Icon name="whatsapp" size={16} /></span>
                  <div>
                    <strong>Pedidos sin comisiones</strong>
                    <p>Todo lo que vendes entra directo a tu negocio por WhatsApp o en el panel de órdenes.</p>
                  </div>
                </li>
              </ul>

              <div id="planes" className="bazar-reg-plans">
                <h2>Ciclos de permanencia luego de la prueba</h2>
                <div className="bazar-reg-plans__list">
                  {BAZAR_PRICING.cycles.map((c) => (
                    <div key={c.id} className="bazar-reg-plan-row">
                      <div>
                        <strong>{c.label} {c.badge ? `(${c.badge})` : ''}</strong>
                        <small>{c.savingCup > 0 ? `Ahorras ${formatCup(c.savingCup)}` : 'Pago estándar mensual'}</small>
                      </div>
                      <div className="bazar-reg-plan-row__price">
                        <strong>{formatCup(c.totalCup)}</strong>
                        <small>{formatCup(c.monthlyEqCup)}/mes</small>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="bazar-reg-plans__foot">
                  ¿Prefieres dominio propio separado + inclusión en el Bazar? Escríbenos desde <Link to="/bazar/ayuda">Ayuda y Planes</Link>.
                </p>
              </div>
            </aside>

            <section className="bazar-reg-card" aria-label="Formulario de registro de negocio">
              <div className="bazar-reg-card__head">
                <h2>Crea tu tienda ahora</h2>
                <p>Rellena los datos de tu negocio para activar tu enlace al instante.</p>
              </div>

              {sessionEmail && (
                <div className="bazar-info-banner">
                  <Icon name="user" size={16} />
                  <span>Sesión activa como <strong>{sessionEmail}</strong>. Este negocio quedará vinculado a tu cuenta.</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="bazar-form">
                <div className="bazar-field">
                  <label htmlFor="bz-name">Nombre de tu negocio *</label>
                  <input
                    id="bz-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej. Amanda Repostería, Moda Clara..."
                  />
                </div>

                <div className="bazar-field">
                  <label htmlFor="bz-slug">Enlace directo de tu tienda *</label>
                  <div className="bazar-slug-input">
                    <span className="bazar-slug-prefix">/bazar/tienda/</span>
                    <input
                      id="bz-slug"
                      type="text"
                      value={slug}
                      onChange={(e) => {
                        setSlugEdited(true);
                        setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                      }}
                      placeholder="mi-tienda"
                    />
                  </div>
                  <div className="bazar-slug-status">
                    {slugStatus === 'checking' && <span className="is-muted">Comprobando disponibilidad...</span>}
                    {slugStatus === 'ok' && <span className="is-ok">Disponible · listo para usar</span>}
                    {slugStatus === 'taken' && <span className="is-err">Ese enlace ya existe. Elige otro.</span>}
                  </div>
                </div>

                <div className="bazar-field">
                  <label>¿Cómo quieres publicar? *</label>
                  <div className="bazar-mode-switch">
                    <button
                      type="button"
                      className={catalogMode === 'bazar' ? 'is-active' : ''}
                      onClick={() => setCatalogMode('bazar')}
                    >
                      <strong>Catálogo dentro del Bazar</strong>
                      <small>Gestionas productos, fotos y pedidos aquí</small>
                    </button>
                    <button
                      type="button"
                      className={catalogMode === 'external' ? 'is-active' : ''}
                      onClick={() => setCatalogMode('external')}
                    >
                      <strong>Enlazar mi web existente</strong>
                      <small>El Bazar abre tu tienda externa directo</small>
                    </button>
                  </div>
                </div>

                {catalogMode === 'external' && (
                  <div className="bazar-field">
                    <label htmlFor="bz-ext">URL de tu tienda online *</label>
                    <input
                      id="bz-ext"
                      type="url"
                      required
                      value={externalUrl}
                      onChange={(e) => setExternalUrl(e.target.value)}
                      placeholder="https://mitienda.com"
                    />
                  </div>
                )}

                <div className="bazar-field">
                  <label htmlFor="bz-cat">Categoría principal *</label>
                  <select
                    id="bz-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Exclude<BazarCategory, 'Todos'>)}
                  >
                    {REG_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>

                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label htmlFor="bz-country">País *</label>
                    <select id="bz-country" value={country} onChange={(e) => handleCountryChange(e.target.value)}>
                      {BAZAR_COUNTRIES.map((c) => (
                        <option key={c.name} value={c.name}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="bazar-field">
                    <label htmlFor="bz-province">Provincia / Estado *</label>
                    {country === 'Cuba' ? (
                      <select id="bz-province" value={province} onChange={(e) => setProvince(e.target.value)}>
                        {CUBA_PROVINCES.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id="bz-province"
                        type="text"
                        value={province}
                        onChange={(e) => setProvince(e.target.value)}
                        placeholder="Ciudad o provincia"
                      />
                    )}
                  </div>
                </div>

                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label htmlFor="bz-muni">Municipio / Zona</label>
                    <input
                      id="bz-muni"
                      type="text"
                      value={municipality}
                      onChange={(e) => setMunicipality(e.target.value)}
                      placeholder="Ej. Santa Clara, Playa..."
                    />
                  </div>
                  <div className="bazar-field">
                    <label htmlFor="bz-phone">WhatsApp para pedidos *</label>
                    <div className="bazar-phone-input">
                      <span>{dial}</span>
                      <input
                        id="bz-phone"
                        type="tel"
                        required
                        value={phoneDigits}
                        onChange={(e) => setPhoneDigits(e.target.value)}
                        placeholder="54218939"
                      />
                    </div>
                  </div>
                </div>

                {!sessionEmail && (
                  <div className="bazar-field-row">
                    <div className="bazar-field">
                      <label htmlFor="bz-email">Correo electrónico *</label>
                      <input
                        id="bz-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="negocio@correo.com"
                      />
                    </div>
                    <div className="bazar-field">
                      <label htmlFor="bz-pass">Contraseña (mín. 8) *</label>
                      <div className="bazar-pass-input">
                        <input
                          id="bz-pass"
                          type={showPass ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                        />
                        <button type="button" onClick={() => setShowPass((v) => !v)} aria-label="Mostrar u ocultar contraseña">
                          {showPass ? 'Ocultar' : 'Ver'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <label className="bazar-checkbox">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                  />
                  <span>
                    Acepto las <Link to="/condiciones" target="_blank">condiciones del servicio</Link> de Bazar Studio Lexair.
                  </span>
                </label>

                {error && <p className="bazar-form-err" role="alert">{error}</p>}

                <button
                  type="submit"
                  className="btn bazar-btn-sky bazar-btn-block"
                  disabled={submitting || slugStatus === 'taken'}
                >
                  {submitting ? 'Activando tu negocio...' : 'Crear mi negocio gratis · 7 días de prueba'}
                </button>

                <p className="bazar-auth-switch">
                  ¿Ya tienes cuenta en el Bazar? <Link to="/bazar/acceder">Inicia sesión aquí</Link>
                </p>
              </form>
            </section>
          </div>
        </div>
      </main>

      <BazarFooter showAds={false} />
    </div>
  );
}
