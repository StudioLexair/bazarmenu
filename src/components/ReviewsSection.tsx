import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { currentUser, onAuthChange, type PortalUser } from '../lib/collab';
import {
  authorInitials,
  formatReviewDate,
  isVerifiedReview,
  loadMyReview,
  loadPublicReviews,
  reviewAmbassadorRank,
  submitVerifiedReview,
  summarizeReviews,
  type WebReview,
} from '../lib/reviews';
import { Icon } from './Icon';
import { CardGridSkeleton } from './Skeleton';

type RoleFilter = 'all' | 'client' | 'ambassador';

function StarRow({ rating, size = 16 }: { rating: number; size?: number }) {
  const rounded = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className="rev-stars" aria-label={`${rating} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg
          key={n}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          className={n <= rounded ? 'rev-star is-filled' : 'rev-star'}
          aria-hidden="true"
          focusable="false"
        >
          <path d="M12 2.5l2.7 5.8 6.4.8-4.7 4.4 1.2 6.3-5.6-3.1-5.6 3.1 1.2-6.3-4.7-4.4 6.4-.8z" />
        </svg>
      ))}
    </span>
  );
}

function matchesRoleFilter(role: string, filter: RoleFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'client') return /cliente/i.test(role);
  return /embajador/i.test(role);
}

export function ReviewsSection({
  reviews: externalReviews,
  onReviewsChanged,
}: {
  reviews?: WebReview[];
  onReviewsChanged?: (next: WebReview[]) => void;
} = {}) {
  const [internalReviews, setInternalReviews] = useState<WebReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(!externalReviews);
  const reviews = externalReviews ?? internalReviews;

  const [user, setUser] = useState<PortalUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [myReview, setMyReview] = useState<WebReview | null>(null);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const [rating, setRating] = useState<number>(5);
  const [authorName, setAuthorName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const refreshPublic = useCallback(async () => {
    const list = await loadPublicReviews();
    if (!externalReviews) setInternalReviews(list);
    onReviewsChanged?.(list);
  }, [externalReviews, onReviewsChanged]);

  useEffect(() => {
    if (externalReviews) {
      setLoadingReviews(false);
      return;
    }
    const ac = new AbortController();
    setLoadingReviews(true);
    void loadPublicReviews(ac.signal).then((list) => {
      if (!ac.signal.aborted) {
        setInternalReviews(list);
        setLoadingReviews(false);
      }
    });
    return () => ac.abort();
  }, [externalReviews]);

  useEffect(() => {
    let alive = true;
    void currentUser()
      .catch(() => null)
      .then((u) => {
        if (!alive) return;
        setUser(u);
        setAuthReady(true);
      });
    const stop = onAuthChange((u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => {
      alive = false;
      stop();
    };
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setMyReview(null);
      return;
    }
    let alive = true;
    void loadMyReview(user.id).then((mine) => {
      if (!alive || !mine) return;
      setMyReview(mine);
      setRating(mine.rating);
      setAuthorName(mine.author_name);
      setBusinessName(mine.business_name);
      setComment(mine.comment);
    });
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const summary = useMemo(() => summarizeReviews(reviews), [reviews]);

  const filteredReviews = useMemo(
    () => reviews.filter((r) => matchesRoleFilter(r.author_role, roleFilter)),
    [reviews, roleFilter],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!user) {
      setFeedback({ kind: 'err', text: 'Inicia sesión con tu cuenta de StudioLexair para publicar tu reseña.' });
      return;
    }
    setBusy(true);
    try {
      const saved = await submitVerifiedReview({
        rating,
        authorName,
        businessName,
        comment,
      });
      setMyReview(saved);
      setFeedback({
        kind: 'ok',
        text: myReview ? 'Tu valoración verificada fue actualizada.' : 'Gracias. Tu valoración ya aparece publicada.',
      });
      if (externalReviews) {
        const merged = [saved, ...externalReviews.filter((r) => r.user_id !== saved.user_id)];
        onReviewsChanged?.(merged);
      } else {
        setInternalReviews((prev) => [saved, ...prev.filter((r) => r.user_id !== saved.user_id)]);
      }
      void refreshPublic();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'No pudimos guardar tu reseña.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="resenas" className="section section--alt" aria-labelledby="resenas-title">
      <div className="container">
        <header className="section-head section-head--center">
          <span className="eyebrow-pill">
            <Icon name="shield_check" size={14} /> Reseñas verificadas
          </span>
          <h2 id="resenas-title" className="section-title">
            Opiniones reales de nuestra comunidad.
          </h2>
          <p className="lead">
            Solo las cuentas activas de clientes, colaboradores y embajadores de StudioLexair pueden dejar una valoración. El sistema verifica identidad y rango automáticamente.
          </p>
        </header>

        <div className="rev-layout">
          <div className="rev-board">
            <div className="card rev-summary">
              <div className="rev-summary__top">
                <div className="rev-summary__score">
                  <strong>{summary.count > 0 ? summary.average.toFixed(1) : '—'}</strong>
                  <div>
                    <StarRow rating={summary.count > 0 ? summary.average : 5} size={18} />
                    <span>
                      {summary.count > 0
                        ? `${summary.count} ${summary.count === 1 ? 'reseña verificada' : 'reseñas verificadas'}`
                        : 'Aún sin valoraciones publicadas'}
                    </span>
                  </div>
                </div>
                {summary.count > 0 && (
                  <div className="rev-summary__trust">
                    <span className="rev-trust-pill">
                      <Icon name="shield_check" size={14} /> {summary.verifiedCount} cuentas verificadas
                    </span>
                  </div>
                )}
              </div>

              <ul className="rev-bars" aria-label="Distribución de estrellas">
                {[5, 4, 3, 2, 1].map((star) => {
                  const qty = summary.countsByStar[star - 1];
                  const pct = summary.count > 0 ? Math.round((qty / summary.count) * 100) : 0;
                  return (
                    <li key={star} className="rev-bar-row">
                      <span>{star}</span>
                      <div className="rev-bar-track" aria-hidden="true">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                      <small>{qty}</small>
                    </li>
                  );
                })}
              </ul>

              {summary.count > 0 && (
                <div className="rev-filters" role="group" aria-label="Filtrar reseñas por tipo">
                  <button type="button" className={`repo-filter${roleFilter === 'all' ? ' is-on' : ''}`} aria-pressed={roleFilter === 'all'} onClick={() => setRoleFilter('all')}>
                    Todas ({summary.count})
                  </button>
                  <button type="button" className={`repo-filter${roleFilter === 'client' ? ' is-on' : ''}`} aria-pressed={roleFilter === 'client'} onClick={() => setRoleFilter('client')}>
                    Clientes
                  </button>
                  <button type="button" className={`repo-filter${roleFilter === 'ambassador' ? ' is-on' : ''}`} aria-pressed={roleFilter === 'ambassador'} onClick={() => setRoleFilter('ambassador')}>
                    Embajadores
                  </button>
                </div>
              )}
            </div>

            {loadingReviews ? (
              <CardGridSkeleton cards={2} />
            ) : filteredReviews.length === 0 ? (
              <div className="card rev-empty">
                <Icon name="shield_check" size={24} />
                <div>
                  <h3>
                    {summary.count === 0
                      ? 'Sé el primero en compartir tu experiencia real'
                      : 'No hay reseñas en esta categoría'}
                  </h3>
                  <p className="portal-muted">
                    {summary.count === 0
                      ? 'Si ya contrataste o colaboras con StudioLexair, entra con tu cuenta y publica tu valoración verificada.'
                      : 'Prueba seleccionando Todas para ver todas las valoraciones verificadas.'}
                  </p>
                </div>
              </div>
            ) : (
              <ul className="rev-grid">
                {filteredReviews.map((rev) => {
                  const safeUrl = rev.project_url && /^https:\/\//i.test(rev.project_url) ? rev.project_url : '';
                  const internalHref = rev.project_slug ? `/?ver=${encodeURIComponent(rev.project_slug)}#repositorio` : '';
                  const verified = isVerifiedReview(rev);
                  const ambRank = reviewAmbassadorRank(rev);
                  const cardClasses = [
                    'card',
                    'rev-card',
                    verified ? 'is-verified' : '',
                    ambRank ? `is-rank-${ambRank.rank}` : '',
                    rev.featured ? 'is-featured' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <li key={rev.id} className={cardClasses}>
                      <div className="rev-card__head">
                        <div className="rev-card__stars-row">
                          <StarRow rating={rev.rating} size={15} />
                          {rev.featured && (
                            <span className="rev-featured-pill">Destacada</span>
                          )}
                        </div>
                        <div className="rev-badges">
                          <span className={`rev-role-badge${verified ? ' is-verified' : ''}`}>
                            <Icon name={verified ? 'shield_check' : 'checkCircle'} size={13} /> {rev.author_role}
                          </span>
                          {ambRank && (
                            <span
                              className={`rev-rank-badge rev-rank-badge--${ambRank.rank}`}
                              title={`Embajador rango ${ambRank.rank} (${ambRank.name})`}
                            >
                              <Icon name="award" size={13} /> Rango {ambRank.rank} · {ambRank.name}
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="rev-card__comment">{rev.comment}</p>

                      {(safeUrl || internalHref) && (
                        <div className="rev-card__project">
                          <a
                            href={safeUrl || internalHref}
                            target={safeUrl ? '_blank' : undefined}
                            rel={safeUrl ? 'noopener noreferrer' : undefined}
                            className="rev-project-link"
                          >
                            Ver web de este cliente <Icon name="external" size={13} />
                          </a>
                        </div>
                      )}

                      <footer className="rev-card__foot">
                        <div className="rev-author">
                          <span className={`rev-avatar${verified ? ' is-verified' : ''}`} aria-hidden="true">
                            {authorInitials(rev.author_name)}
                          </span>
                          <div className="rev-author__meta">
                            <span className="rev-author__name">
                              <strong>{rev.author_name}</strong>
                              {verified && (
                                <span className="rev-verified-check" title="Cuenta verificada por StudioLexair" aria-label="Cuenta verificada">
                                  <Icon name="check" size={11} />
                                </span>
                              )}
                            </span>
                            {rev.business_name && <span className="rev-author__biz">{rev.business_name}</span>}
                          </div>
                        </div>
                        <time dateTime={rev.created_at}>{formatReviewDate(rev.created_at)}</time>
                      </footer>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <aside className="card rev-composer" aria-labelledby="rev-form-title">
            <div className="rev-composer__head">
              <div className="rev-composer__badge-row">
                <span className="rev-composer__pill">
                  <Icon name="shield_check" size={13} /> Verificación automática
                </span>
              </div>
              <h3 id="rev-form-title">{myReview ? 'Tu reseña publicada' : 'Deja tu valoración'}</h3>
              <p className="portal-muted">
                {user
                  ? `Sesión activa: ${user.email}`
                  : 'Verificada por cuenta: solo miembros con sesión en StudioLexair pueden opinar.'}
              </p>
            </div>

            {!authReady && <p className="portal-muted">Comprobando sesión…</p>}

            {authReady && !user && (
              <div className="rev-gate">
                <p>
                  Inicia sesión con tu cuenta de cliente, colaborador o embajador para dejar de 1 a 5 estrellas, mostrar tu sello verificado y, si eres embajador, tu rango actual.
                </p>
                <div className="rev-gate__actions">
                  <a href="/colaboradores" className="btn btn--primary btn--small">
                    <Icon name="key" size={14} /> Entrar como cliente
                  </a>
                  <a href="/embajadores#acceso" className="btn btn--ghost btn--small">
                    <Icon name="users" size={14} /> Entrar como embajador
                  </a>
                </div>
              </div>
            )}

            {authReady && user && (
              <form className="portal-form" onSubmit={handleSubmit} noValidate>
                <div className="rev-verify-hint">
                  <Icon name="award" size={15} />
                  <span>
                    Tu sello de cuenta verificada y tu rango de embajador (si aplica) se asignan automáticamente al guardar.
                  </span>
                </div>

                <div>
                  <span className="rev-picker-label">Tu puntuación</span>
                  <div className="rev-picker" role="radiogroup" aria-label="Puntuación en estrellas">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={rating === n}
                        aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`}
                        className={`rev-picker__btn${n <= rating ? ' is-on' : ''}`}
                        onClick={() => setRating(n)}
                      >
                        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 2.5l2.7 5.8 6.4.8-4.7 4.4 1.2 6.3-5.6-3.1-5.6 3.1 1.2-6.3-4.7-4.4 6.4-.8z" />
                        </svg>
                      </button>
                    ))}
                    <span className="rev-picker__text">{rating} / 5</span>
                  </div>
                </div>

                <label>
                  Tu nombre
                  <input
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Ej.: María González"
                    maxLength={80}
                    required
                  />
                </label>

                <label>
                  Negocio o proyecto (opcional)
                  <input
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Ej.: PequeModas"
                    maxLength={90}
                  />
                </label>

                <div className="rev-field">
                  <div className="rev-label-row">
                    <label htmlFor="rev-comment">Tu experiencia con StudioLexair</label>
                    <small className="portal-muted" aria-live="polite">{comment.length}/500</small>
                  </div>
                  <textarea
                    id="rev-comment"
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Cuéntale a otros negocios cómo te ayudó tu web o nuestro servicio…"
                    maxLength={500}
                    required
                  />
                </div>

                <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
                  {busy ? 'Guardando…' : myReview ? 'Actualizar valoración' : 'Publicar valoración'}
                </button>

                {feedback && (
                  <p
                    className={`portal-note ${feedback.kind === 'ok' ? 'portal-note--ok' : 'portal-note--err'}`}
                    role={feedback.kind === 'ok' ? 'status' : 'alert'}
                  >
                    <Icon name={feedback.kind === 'ok' ? 'checkCircle' : 'alertCircle'} size={16} />{' '}
                    <span>{feedback.text}</span>
                  </p>
                )}
              </form>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
