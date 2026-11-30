import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import logoBazarInline from '../assets/logo-bazar-square-256.webp?inline';
import { whatsappLink } from '../content';
import { BAZAR_CATEGORIES, type BazarCategory } from '../data/solutions';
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
import { CategoryIconSelect, CountryFlagIcon, CountryFlagSelect } from './BazarVisualControls';
import { Icon } from './Icon';

const REG_CATEGORIES = BAZAR_CATEGORIES.filter((c) => c.id !== 'Todos') as readonly {
  id: Exclude<BazarCategory, 'Todos'>;
  label: string;
  icon: string;
}[];

export function BazarRegistroPage() {
  useBazarHead('Registra tu negocio · Bazar Studio Lexair');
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
  const [countryCode, setCountryCode] = useState('CU');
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
    if (!slugEdited) setSlug(slugifyBazar(name));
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
    if (match) {
      setDial(match.dial);
      setCountryCode(match.code);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Escribe el nombre de tu catálogo.');
      return;
    }
    if (catalogMode === 'external' && !/^https?:\/\//i.test(externalUrl.trim())) {
      setError('Escribe la URL de tu tienda externa empezando por https://.');
      return;
    }
    if (phoneDigits.replace(/\D/g, '').length < 6) {
      setError('Escribe un número de teléfono o WhatsApp válido.');
      return;
    }
    if (!acceptTerms) {
      setError('Acepta las condiciones del servicio para continuar.');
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
            <Link to="/bazar/acceder" className="btn bazar-btn-sky btn--small">Acceder</Link>
          </>
        }
      />

      <main className="bazar-auth-main">
        <div className="container">
          <div className="bazar-signup-center">
            {/* Tarjeta hero original azul cielo */}
            <section className="bazar-signup-hero">
              <div className="bazar-signup-hero__emblem">
                <img src={logoBazarInline} alt="Bazar Studio Lexair" width={72} height={72} />
              </div>
              <span className="bazar-signup-hero__who">Ecosistema comercial · Studio Lexair</span>
              <h1>Publica tu negocio en Bazar Studio Lexair</h1>
              <p className="bazar-signup-hero__msg">
                Crea tu vitrina profesional en <strong>studiolexair.ddns.net/bazar/tu-marca</strong> con precios en varias monedas, ubicación callejera exacta y pedidos directo a tu WhatsApp.
              </p>

              <div className="bazar-signup-hero__cta">
                <a href="#crear-catalogo" className="bazar-signup-scrollbtn">
                  ↓ Regístrate
                </a>
              </div>

              <div className="bazar-signup-hero__help">
                <span>¿Necesitas ayuda personalizada?</span>
                <a
                  href={whatsappLink('Hola Studio Lexair, quiero ayuda para registrar mi negocio en Bazar.')}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Hablar con soporte por WhatsApp
                </a>
              </div>

              <div className="bazar-signup-awning" aria-hidden="true">
                <svg viewBox="0 0 320 150" width="248" height="116">
                  {/* Techo inclinado */}
                  <path d="M22 34 L46 6 H274 L298 34 Z" fill="#0369a1" />
                  {/* Cuerpo principal de la tienda */}
                  <rect x="28" y="64" width="264" height="86" rx="10" fill="#ffffff" />
                  {/* Vitrina y puerta */}
                  <rect x="46" y="84" width="128" height="48" rx="8" fill="#e0f2fe" stroke="#bae6fd" strokeWidth="2" />
                  <rect x="60" y="96" width="52" height="10" rx="5" fill="#38bdf8" opacity="0.55" />
                  <rect x="60" y="112" width="38" height="8" rx="4" fill="#0284c7" opacity="0.3" />
                  <rect x="192" y="84" width="82" height="66" rx="8" fill="#0284c7" opacity="0.14" stroke="#7dd3fc" strokeWidth="2" />
                  <circle cx="260" cy="118" r="4" fill="#0284c7" />
                  {/* Toldo con ondas altas y definidas */}
                  <g>
                    <path d="M18 34 H64 V60 A23 20 0 0 1 18 60 Z" fill="#0c4a6e" />
                    <path d="M64 34 H110 V60 A23 20 0 0 1 64 60 Z" fill="#f8fafc" />
                    <path d="M110 34 H156 V60 A23 20 0 0 1 110 60 Z" fill="#0c4a6e" />
                    <path d="M156 34 H202 V60 A23 20 0 0 1 156 60 Z" fill="#f8fafc" />
                    <path d="M202 34 H248 V60 A23 20 0 0 1 202 60 Z" fill="#0c4a6e" />
                    <path d="M248 34 H302 V60 A27 20 0 0 1 248 60 Z" fill="#f8fafc" />
                  </g>
                </svg>
              </div>
            </section>

            {/* Bloque de ventajas original */}
            <section className="bazar-signup-why">
              <span className="bazar-signup-eyebrow">
                <Icon name="sparkle" size={14} /> VENTAJAS REALES DE BAZAR LEXAIR
              </span>
              <h2>Vitrina propia, mapa real y cobro multi-moneda</h2>
              <div className="bazar-why-grid">
                <div className="bazar-why-item">
                  <Icon name="wallet" size={18} />
                  <div>
                    <strong>Precios en múltiples monedas</strong>
                    <small>Muestra CUP, USD, MLC, EUR o Zelle con conversión automática.</small>
                  </div>
                </div>
                <div className="bazar-why-item">
                  <Icon name="globe" size={18} />
                  <div>
                    <strong>Ubicación callejera interactiva</strong>
                    <small>Mapa real con pin exacto por provincia y municipio.</small>
                  </div>
                </div>
                <div className="bazar-why-item">
                  <Icon name="whatsapp" size={18} />
                  <div>
                    <strong>Bono doble acumulativo (700 BAZR + 7,000 BAZ)</strong>
                    <small>700 BAZR de visibilidad (100/día · 7 días) y 7,000 BAZ acumulativos para personalizar, crear catálogo y usar el Modo Agente.</small>
                  </div>
                </div>
              </div>
              <Link to="/bazar" className="btn bazar-btn-sky">
                Explorar vitrinas del Bazar →
              </Link>
            </section>

            {/* Formulario centrado */}
            <section id="crear-catalogo" className="bazar-reg-card bazar-signup-formcard" aria-label="Formulario de registro de negocio">
              <div className="bazar-reg-card__head">
                <span className="bazar-signup-eyebrow">
                  <Icon name="store" size={14} /> ALTA RÁPIDA DE NEGOCIO
                </span>
                <h2>Registra tu negocio</h2>
                <p>Completa estos datos y tendrás tu enlace directo /bazar/tu-marca listo al instante.</p>
              </div>

              {sessionEmail && (
                <div className="bazar-info-banner">
                  <Icon name="user" size={16} />
                  <span>Sesión activa como <strong>{sessionEmail}</strong>. Tu nuevo catálogo quedará en tu cuenta.</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="bazar-form">
                <div className="bazar-field">
                  <label htmlFor="bz-name">Nombre del catálogo *</label>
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
                    <span className="bazar-slug-prefix">/bazar/</span>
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
                    {slugStatus === 'ok' && <span className="is-ok">Disponible · /bazar/{slug}</span>}
                    {slugStatus === 'taken' && <span className="is-err">Ese enlace ya existe. Elige otro.</span>}
                  </div>
                </div>

                <div className="bazar-field">
                  <label htmlFor="bz-cat">Tipo de negocio *</label>
                  <p className="bazar-field-hint">
                    Elige el rubro principal con su icono. Podrás añadir hasta 3 categorías dentro de tu panel.
                  </p>
                  <CategoryIconSelect
                    id="bz-cat"
                    value={category}
                    categories={REG_CATEGORIES}
                    onChange={(id) => setCategory(id as Exclude<BazarCategory, 'Todos'>)}
                  />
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

                <div className="bazar-field-row">
                  <div className="bazar-field">
                    <label htmlFor="bz-country">País *</label>
                    <CountryFlagSelect id="bz-country" value={country} onChange={handleCountryChange} />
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
                    <label htmlFor="bz-phone">Teléfono / WhatsApp *</label>
                    <div className="bazar-phone-input">
                      <span className="bazar-phone-prefix">
                        <CountryFlagIcon code={countryCode} size={18} />
                        <strong>{dial}</strong>
                      </span>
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
                          autoComplete="new-password"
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
                  {submitting ? 'Activando tu catálogo...' : 'Registrar mi negocio'}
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
