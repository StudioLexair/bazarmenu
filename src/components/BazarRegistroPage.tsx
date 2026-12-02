import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import logoBazarInline from '../assets/logo-bazar-square-256.webp?inline';
import { bazarSupportLink as whatsappLink, isOfficialBazar } from '../lib/bazarSupport';
import { BAZAR_CATEGORIES, type BazarCategory } from '../data/bazarCategories';
import {
  BAZAR_COUNTRIES,
  BAZAR_PRIVACY_VERSION,
  BAZAR_TERMS_VERSION,
  CUBA_PROVINCES,
  checkBazarSlug,
  clearBazarBusinessDraft,
  loadBazarBusinessDraft,
  provisionBazarBusiness,
  registerBazarMerchant,
  saveBazarBusinessDraft,
  slugifyBazar,
  type BazarBusinessDraft,
} from '../lib/bazar';
import { bazarPath } from '../lib/bazarHost';
import { getSupabase } from '../lib/supabase';
import { BazarFooter, BazarSubHeader, useBazarHead } from './BazarChrome';
import { CategoryIconSelect, CountryFlagIcon, CountryFlagSelect } from './BazarVisualControls';
import { BazarIcon as Icon } from './BazarIcon';

const REG_CATEGORIES = BAZAR_CATEGORIES.filter((c) => c.id !== 'Todos') as readonly {
  id: Exclude<BazarCategory, 'Todos'>;
  label: string;
  icon: string;
}[];

export function BazarRegistroPage() {
  useBazarHead('Registra tu negocio · Bazar');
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
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [verificationSent, setVerificationSent] = useState('');
  const [resumed, setResumed] = useState(false);
  const startedAt = useRef(Date.now());
  // One provisioning reference per business attempt: retries after a network error reuse it (no duplicate business).
  const requestId = useRef<string>('');

  useEffect(() => {
    const pending = loadBazarBusinessDraft();
    if (pending) {
      const d = pending.draft;
      requestId.current = pending.requestId;
      setName(d.name);
      if (d.slug) { setSlug(d.slug); setSlugEdited(true); }
      setCategory(d.category);
      setCatalogMode(d.catalog_mode);
      setExternalUrl(d.external_url ?? '');
      setCountry(d.country);
      const match = BAZAR_COUNTRIES.find((c) => c.name === d.country);
      if (match) { setDial(match.dial); setCountryCode(match.code); }
      setProvince(d.province);
      setMunicipality(d.municipality);
      const digits = match && d.phone.startsWith(match.dial) ? d.phone.slice(match.dial.length) : d.phone;
      setPhoneDigits(digits.replace(/[^\d]/g, ''));
    }
    const sb = getSupabase();
    if (!sb) return;
    sb.auth.getUser().then(({ data }) => {
      if (data.user?.email) {
        setSessionEmail(data.user.email);
        if (pending) setResumed(true);
      }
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
      setError('Acepta las condiciones del servicio y la política de privacidad para continuar.');
      return;
    }

    const fullPhone = `${dial} ${phoneDigits.replace(/[^\d]/g, '')}`.trim();
    const draft: BazarBusinessDraft = {
      name: name.trim(),
      slug: slugifyBazar(slug) || undefined,
      category,
      catalog_mode: catalogMode,
      external_url: externalUrl.trim(),
      country,
      province: province.trim() || 'Cuba',
      municipality: municipality.trim(),
      phone: fullPhone,
    };
    if (!requestId.current) requestId.current = crypto.randomUUID();

    setSubmitting(true);
    try {
      if (sessionEmail) {
        const biz = await provisionBazarBusiness(draft, requestId.current);
        clearBazarBusinessDraft();
        requestId.current = '';
        navigate(bazarPath(`/bienvenida?s=${encodeURIComponent(biz.slug)}&n=${encodeURIComponent(biz.name)}&bono=${biz.welcome_bonus === false ? 0 : 1}`));
        return;
      }
      // Nothing is provisioned before the e-mail is verified: the form waits locally (without the password).
      saveBazarBusinessDraft(draft, requestId.current);
      const sent = await registerBazarMerchant({
        email: email.trim(),
        password,
        name: name.trim(),
        phone: fullPhone,
        website: honeypot,
        elapsed_ms: Date.now() - startedAt.current,
      });
      setPassword('');
      setVerificationSent(sent.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos completar el registro.');
    } finally {
      setSubmitting(false);
    }
  };

  const brandUrlSample = typeof window !== 'undefined' && window.location.hostname === 'bazar.ddns.net'
    ? 'bazar.ddns.net/tu-marca'
    : 'bazarmenu.pages.dev/tu-marca';

  return (
    <div className="bazar-market">
      <BazarSubHeader
        title="Bazar"
        subtitle="Alta de comercios y catálogos"
        right={
          <>
            <Link to={bazarPath('/')} className="btn btn--ghost btn--small">Explorar Bazar</Link>
            <Link to={bazarPath('/acceder')} className="btn bazar-btn-sky btn--small">Acceder</Link>
          </>
        }
      />

      <main className="bazar-auth-main">
        <div className="container">
          <div className="bazar-signup-center">
            {/* Tarjeta hero azul cielo */}
            <section className="bazar-signup-hero">
              <div className="bazar-signup-hero__emblem">
                <img src={logoBazarInline} alt="Bazar" width={72} height={72} />
              </div>
              <span className="bazar-signup-hero__who">Plataforma comercial independiente</span>
              <h1>Publica tu negocio en Bazar</h1>
              <p className="bazar-signup-hero__msg">
                Crea tu vitrina profesional en <strong>{brandUrlSample}</strong> con precios en varias monedas, ubicación callejera exacta y pedidos directo a tu WhatsApp.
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
                  {isOfficialBazar ? "Soporte oficial de Bazar" : "Hablar con soporte por WhatsApp"}
                </a>
              </div>

              <div className="bazar-signup-awning" aria-hidden="true">
                <svg viewBox="0 0 220 176" width="200" height="160">
                  {/* Sombra suave en el suelo */}
                  <ellipse cx="110" cy="168" rx="92" ry="5" fill="rgba(12,74,110,0.28)" />
                  {/* Cuerpo vertical proporcionado de la tienda */}
                  <rect x="26" y="72" width="168" height="94" rx="10" fill="#ffffff" />
                  {/* Rótulo superior de tienda */}
                  <rect x="38" y="80" width="144" height="14" rx="4" fill="#f1f5f9" />
                  <rect x="74" y="84" width="72" height="6" rx="3" fill="#0284c7" opacity="0.45" />
                  {/* Escaparate amplio con reflejos */}
                  <rect x="38" y="102" width="84" height="50" rx="8" fill="#e0f2fe" stroke="#bae6fd" strokeWidth="2" />
                  <path d="M48 112 L68 112 M48 122 L82 122" stroke="#0284c7" strokeWidth="4" strokeLinecap="round" opacity="0.38" />
                  <rect x="48" y="132" width="32" height="10" rx="4" fill="#38bdf8" opacity="0.45" />
                  {/* Puerta de acceso con marco */}
                  <rect x="132" y="102" width="50" height="64" rx="6" fill="#0ea5e9" opacity="0.18" stroke="#7dd3fc" strokeWidth="2" />
                  <rect x="139" y="110" width="36" height="24" rx="4" fill="#e0f2fe" />
                  <circle cx="173" cy="138" r="3.2" fill="#0284c7" />
                  {/* Techo inclinado y toldo alto con rayas */}
                  <path d="M16 40 L38 10 H182 L204 40 Z" fill="#0369a1" />
                  <path d="M38 10 H70 L52 40 H16 Z" fill="#0c4a6e" />
                  <path d="M70 10 H102 L90 40 H52 Z" fill="#f8fafc" />
                  <path d="M102 10 H118 L130 40 H90 Z" fill="#0c4a6e" />
                  <path d="M118 10 H150 L168 40 H130 Z" fill="#f8fafc" />
                  <path d="M150 10 H182 L204 40 H168 Z" fill="#0c4a6e" />
                  {/* Ondas del toldo */}
                  <path d="M16 40 H54 V62 A19 16 0 0 1 16 62 Z" fill="#0c4a6e" />
                  <path d="M54 40 H92 V62 A19 16 0 0 1 54 62 Z" fill="#f8fafc" />
                  <path d="M92 40 H130 V62 A19 16 0 0 1 92 62 Z" fill="#0c4a6e" />
                  <path d="M130 40 H168 V62 A19 16 0 0 1 130 62 Z" fill="#f8fafc" />
                  <path d="M168 40 H204 V62 A18 16 0 0 1 168 62 Z" fill="#0c4a6e" />
                  {/* Base escalón */}
                  <rect x="20" y="162" width="180" height="6" rx="3" fill="#cbd5e1" />
                </svg>
              </div>
            </section>

            {/* Bloque de ventajas original */}
            <section className="bazar-signup-why">
              <span className="bazar-signup-eyebrow">
                <Icon name="sparkle" size={14} /> VENTAJAS REALES DE BAZAR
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
                    <small>700 BAZR de visibilidad (100/día · 7 días) y 7,000 BAZ acumulativos para personalizar, crear catálogo y usar el Modo Agente. Se entrega una sola vez por cuenta, con tu primer negocio verificado.</small>
                  </div>
                </div>
              </div>
              <Link to={bazarPath('/')} className="btn bazar-btn-sky">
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
                <p>Completa estos datos, verifica tu correo y tendrás tu enlace directo {brandUrlSample}.</p>
              </div>

              {verificationSent && (
                <div className="bazar-info-banner" role="status" id="bz-verify-sent">
                  <Icon name="user" size={16} />
                  <span><strong>Revisa tu correo.</strong> {verificationSent}</span>
                </div>
              )}
              {resumed && (
                <div className="bazar-info-banner" role="status" id="bz-verified">
                  <Icon name="user" size={16} />
                  <span>Correo verificado. Revisa los datos y pulsa <strong>Crear mi negocio</strong> para terminar.</span>
                </div>
              )}

              {sessionEmail && (
                <div className="bazar-info-banner">
                  <Icon name="user" size={16} />
                  <span>Sesión activa como <strong>{sessionEmail}</strong>. Tu nuevo catálogo quedará en tu cuenta.</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="bazar-form" hidden={Boolean(verificationSent)}>
                <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
                  <label htmlFor="bz-website">Sitio web</label>
                  <input id="bz-website" name="website" type="text" tabIndex={-1} autoComplete="off"
                    value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
                </div>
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
                    <span className="bazar-slug-prefix">/</span>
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
                    {slugStatus === 'ok' && <span className="is-ok">Disponible · /{slug}</span>}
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
                    Acepto las <Link to="/condiciones" target="_blank">condiciones del servicio</Link> (versión {BAZAR_TERMS_VERSION}) y
                    la <Link to="/privacidad" target="_blank">política de privacidad</Link> (versión {BAZAR_PRIVACY_VERSION}) de Bazar.
                  </span>
                </label>

                {error && <p className="bazar-form-err" role="alert">{error}</p>}

                <button
                  type="submit"
                  className="btn bazar-btn-sky bazar-btn-block"
                  disabled={submitting || slugStatus === 'taken'}
                >
                  {submitting ? 'Procesando…' : sessionEmail ? 'Crear mi negocio' : 'Registrarme y verificar correo'}
                </button>

                <p className="bazar-auth-switch">
                  ¿Ya tienes cuenta en el Bazar? <Link to={bazarPath('/acceder')}>Inicia sesión aquí</Link>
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
