import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import logoBazarInline from '../assets/logo-bazar-square-256.webp?inline';
import { bazarSupportLink as whatsappLink } from '../lib/bazarSupport';
import { signInBazarMerchant, signOutBazarMerchant } from '../lib/bazar';
import { bazarPath } from '../lib/bazarHost';
import { getSupabase } from '../lib/supabase';
import { BazarFooter, BazarSubHeader, useBazarHead } from './BazarChrome';
import { BazarIcon as Icon } from './BazarIcon';

export function BazarAccederPage() {
  useBazarHead('Acceder a mi negocio · Bazar');
  const navigate = useNavigate();

  const [activeEmail, setActiveEmail] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.auth.getUser().then(({ data }) => {
      if (data.user?.email) setActiveEmail(data.user.email);
    });
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signInBazarMerchant(email, password);
      navigate(bazarPath('/panel'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bazar-market">
      <BazarSubHeader
        title="Bazar"
        subtitle="Acceso para comercios"
        right={
          <>
            <Link to={bazarPath('/')} className="btn btn--ghost btn--small">Explorar Bazar</Link>
            <Link to={bazarPath('/registro')} className="btn bazar-btn-sky btn--small">+ Crear negocio</Link>
          </>
        }
      />

      <main className="bazar-auth-main">
        <div className="container">
          <div className="bazar-login-wrap">
            <section className="bazar-reg-card bazar-login-card">
              <div className="bazar-login-brand">
                <img src={logoBazarInline} alt="Bazar" width={54} height={54} className="bazar-brand-pill__img" />
                <div>
                  <span className="bazar-pill-sky">Panel comercial verificado</span>
                  <h1>Acceder a tu negocio</h1>
                  <p>Gestiona productos, monedas, ubicación en mapa, QR y pedidos.</p>
                </div>
              </div>

              <div className="bazar-login-highlights" aria-label="Herramientas incluidas en tu panel">
                <span><Icon name="shopbag" size={14} /> Catálogo</span>
                <span><Icon name="wallet" size={14} /> Monedas</span>
                <span><Icon name="globe" size={14} /> Mapa real</span>
                <span><Icon name="qr" size={14} /> Código QR</span>
              </div>

              {activeEmail ? (
                <div className="bazar-active-session-box">
                  <div className="bazar-active-session-box__avatar">
                    <Icon name="store" size={24} />
                  </div>
                  <p>Ya tienes sesión iniciada como <strong>{activeEmail}</strong>.</p>
                  <div className="bazar-empty-state__actions">
                    <Link to={bazarPath('/panel')} className="btn bazar-btn-sky">
                      <Icon name="home" size={15} /> Ir a mi panel
                    </Link>
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={async () => {
                        await signOutBazarMerchant();
                        setActiveEmail(null);
                      }}
                    >
                      Cambiar de cuenta
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleLogin} className="bazar-form">
                  <div className="bazar-field">
                    <label htmlFor="bz-login-email">Correo electrónico</label>
                    <input
                      id="bz-login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="negocio@correo.com"
                    />
                  </div>

                  <div className="bazar-field">
                    <label htmlFor="bz-login-pass">Contraseña</label>
                    <div className="bazar-pass-input">
                      <input
                        id="bz-login-pass"
                        type={showPass ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                      />
                      <button type="button" onClick={() => setShowPass((v) => !v)}>
                        {showPass ? 'Ocultar' : 'Ver'}
                      </button>
                    </div>
                  </div>

                  {error && <p className="bazar-form-err" role="alert">{error}</p>}

                  <button type="submit" className="btn bazar-btn-sky bazar-btn-block" disabled={loading}>
                    {loading ? 'Entrando...' : 'Entrar a mi panel'}
                  </button>

                  <div className="bazar-login-links">
                    <a
                      href={whatsappLink('Hola Studio Lexair, necesito ayuda para recuperar el acceso a mi tienda en Bazar.')}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      ¿Olvidaste tu contraseña?
                    </a>
                    <Link to={bazarPath('/registro')}>Registrar un negocio nuevo</Link>
                  </div>
                </form>
              )}
            </section>
          </div>
        </div>
      </main>

      <BazarFooter showAds={false} />
    </div>
  );
}
