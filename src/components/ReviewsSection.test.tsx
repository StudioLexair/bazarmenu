import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { summarizeReviews, type WebReview } from '../lib/reviews';

const mockState = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  reviews: [] as WebReview[],
  myReview: null as WebReview | null,
  submitReview: vi.fn(),
}));

vi.mock('../lib/collab', () => ({
  currentUser: async () => mockState.user,
  onAuthChange: () => () => {},
}));

vi.mock('../lib/reviews', async () => {
  const actual = await vi.importActual<typeof import('../lib/reviews')>('../lib/reviews');
  return {
    ...actual,
    loadPublicReviews: async () => mockState.reviews,
    loadMyReview: async () => mockState.myReview,
    submitVerifiedReview: (input: unknown) => mockState.submitReview(input),
  };
});

import { ReviewsSection } from './ReviewsSection';

const SAMPLE_REVIEWS: WebReview[] = [
  {
    id: 'r1',
    user_id: 'u1',
    author_name: 'Airien Rojas',
    business_name: 'PequeModas',
    author_role: 'Cliente verificado',
    verified_account: true,
    ambassador_rank: 0,
    ambassador_tier_name: '',
    rating: 5,
    comment: 'Nos entregaron el catálogo funcionando rápido y los clientes ya piden directo por WhatsApp.',
    visible: true,
    featured: true,
    created_at: '2026-11-10T10:00:00Z',
    updated_at: '2026-11-10T10:00:00Z',
  },
  {
    id: 'r2',
    user_id: 'u2',
    author_name: 'Carlos Díaz',
    business_name: '',
    author_role: 'Embajador verificado',
    verified_account: true,
    ambassador_rank: 4,
    ambassador_tier_name: 'Oro',
    rating: 4,
    comment: 'Excelente atención al cliente y comisiones claras desde el primer referido.',
    visible: true,
    featured: false,
    created_at: '2026-11-12T10:00:00Z',
    updated_at: '2026-11-12T10:00:00Z',
  },
];

describe('summarizeReviews', () => {
  it('calcula promedio, verificadas y distribución por estrella', () => {
    const s = summarizeReviews(SAMPLE_REVIEWS);
    expect(s.count).toBe(2);
    expect(s.verifiedCount).toBe(2);
    expect(s.average).toBe(4.5);
    expect(s.countsByStar).toEqual([0, 0, 0, 1, 1]);
  });
});

describe('ReviewsSection', () => {
  beforeEach(() => {
    mockState.user = null;
    mockState.reviews = [...SAMPLE_REVIEWS];
    mockState.myReview = null;
    mockState.submitReview.mockReset();
  });

  it('muestra las reseñas públicas, cuentas verificadas, rango de embajador y restringe publicar sin cuenta', async () => {
    render(<ReviewsSection />);
    await waitFor(() => expect(screen.getByText('4.5')).toBeInTheDocument());
    expect(screen.getByText('Airien Rojas')).toBeInTheDocument();
    expect(screen.getByText('Cliente verificado')).toBeInTheDocument();
    expect(screen.getByText('Embajador verificado')).toBeInTheDocument();
    expect(screen.getByText('Rango 4 · Oro')).toBeInTheDocument();
    expect(screen.getByText('2 cuentas verificadas')).toBeInTheDocument();
    expect(screen.getAllByLabelText('Cuenta verificada')).toHaveLength(2);

    expect(screen.getByRole('link', { name: /Entrar como cliente/i })).toHaveAttribute('href', '/colaboradores');
    expect(screen.getByRole('link', { name: /Entrar como embajador/i })).toHaveAttribute('href', '/embajadores#acceso');
    expect(screen.queryByRole('button', { name: /Publicar valoración/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clientes' }));
    expect(screen.getByText('Airien Rojas')).toBeInTheDocument();
    expect(screen.queryByText('Carlos Díaz')).not.toBeInTheDocument();
    expect(screen.queryByText('Rango 4 · Oro')).not.toBeInTheDocument();
  });

  it('permite valorar y publicar a una cuenta activa de StudioLexair', async () => {
    mockState.user = { id: 'u3', email: 'cliente@negocio.cu' };
    mockState.submitReview.mockResolvedValue({
      id: 'r3',
      user_id: 'u3',
      author_name: 'Elena Morales',
      business_name: 'Dulce Atelier',
      author_role: 'Cliente verificado',
      rating: 4,
      comment: 'Muy fácil de usar y mi tienda quedó profesional desde el primer día.',
      visible: true,
      featured: false,
      created_at: '2026-11-16T12:00:00Z',
      updated_at: '2026-11-16T12:00:00Z',
    });

    render(<ReviewsSection />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Publicar valoración/i })).toBeInTheDocument());

    fireEvent.click(screen.getByRole('radio', { name: '4 estrellas' }));
    fireEvent.change(screen.getByLabelText('Tu nombre'), { target: { value: 'Elena Morales' } });
    fireEvent.change(screen.getByLabelText('Negocio o proyecto (opcional)'), { target: { value: 'Dulce Atelier' } });
    fireEvent.change(screen.getByLabelText('Tu experiencia con StudioLexair'), {
      target: { value: 'Muy fácil de usar y mi tienda quedó profesional desde el primer día.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Publicar valoración/i }));

    await waitFor(() => expect(mockState.submitReview).toHaveBeenCalledWith({
      rating: 4,
      authorName: 'Elena Morales',
      businessName: 'Dulce Atelier',
      comment: 'Muy fácil de usar y mi tienda quedó profesional desde el primer día.',
    }));
    expect(await screen.findByText(/Gracias\. Tu valoración ya aparece publicada\./i)).toBeInTheDocument();
  });
});
