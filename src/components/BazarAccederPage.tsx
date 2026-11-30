import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { whatsappLink } from '../content';
import { signInBazarMerchant, signOutBazarMerchant } from '../lib/bazar';
import { getSupabase } from '../lib/supabase';
import { BazarFooter, BazarSubHeader, useBazarHead } from './BazarChrome';
import { Icon } from './Icon';

export function BazarAccederPage() {
  useBazarHead('Acceder a mi negocio · Bazar Studio Lexair');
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
      navigate('/bazar/panel');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bazar-market">
      <BazarSubHeader
        title="Bazar Studio Lexair"
        subtitle="Acceso para comercios"
        right={
          <>
            <Link to="/bazar" className="btn btn--ghost btn--small">Explorar Bazar</Link>
            <Link to="/bazar/registro" className="btn bazar-btn-sky btn--small">+ Crear negocio</Link>
          </>
        }
      />

      <main className="bazar-auth-main">
        <div className="container">
          <div className="bazar-login-wrap">
            <section className="bazar-reg-card">
              <div className="bazar-reg-card__head">
                <span className="bazar-pill-sky">Panel de gestión comercial</span>
                <h1>Acceder a tu negocio</h1>
                <p>Administra tu catálogo, pedidos, inventario y créditos de permanencia.</p>
              </div>

              {activeEmail ? (
                <div className="bazar-active-session-box">
                  <Icon name="user" size={24} />
                  <p>Ya tienes sesión iniciada como <strong>{activeEmail}</strong>.</p>
                  <div className="bazar-empty-state__actions">
                    <Link to="/bazar/panel" className="btn bazar-btn-sky">Ir a mi panel</Link>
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
                    <Link to="/bazar/registro">Registrar un negocio nuevo</Link>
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
