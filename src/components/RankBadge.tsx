// Emblemas vectoriales de rangos estilo juego e icono de dinero CUP (sin emojis Unicode).
import { AMBASSADOR_TIERS, commissionForNextPayment, type Tier } from '../lib/ambassadors';

export function CupMoneyIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      className="cup-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2" y="6" width="16" height="11" rx="2.2" fill="#dcfce7" stroke="#15803d" strokeWidth="1.7" />
      <circle cx="10" cy="11.5" r="2.6" fill="#22c55e" stroke="#15803d" strokeWidth="1.2" />
      <circle cx="18.5" cy="15.5" r="4.2" fill="#fef08a" stroke="#b45309" strokeWidth="1.5" />
      <path d="M18.5 13.4v4.2M17.2 14.7h2.6" stroke="#b45309" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function RankEmblem({
  rank,
  size = 40,
  locked = false,
}: {
  rank: number;
  size?: number;
  locked?: boolean;
}) {
  return (
    <svg
      className={`rank-emblem${locked ? ' rank-emblem--locked' : ''}`}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      {rank === 1 && (
        <>
          {/* Inicial: escudo azul pizarra */}
          <path
            d="M24 5L39 10.5V23.5C39 33 32.5 39.5 24 43C15.5 39.5 9 33 9 23.5V10.5L24 5Z"
            fill="#dbeafe"
            stroke="#1e40af"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M24 10L34 13.8V23C34 29.8 29.5 34.8 24 37.5C18.5 34.8 14 29.8 14 23V13.8L24 10Z"
            fill="#3b82f6"
          />
          <path d="M24 15.5L26.5 21L32 23.5L26.5 26L24 31.5L21.5 26L16 23.5L21.5 21L24 15.5Z" fill="#ffffff" />
        </>
      )}

      {rank === 2 && (
        <>
          {/* Bronce: medalla cálida con laurel */}
          <path d="M10 30C8 24 10 17 15 14M38 30C40 24 38 17 33 14" fill="none" stroke="#b45309" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="24" cy="24" r="15.5" fill="#fde68a" stroke="#92400e" strokeWidth="2.4" />
          <circle cx="24" cy="24" r="11" fill="#d97706" />
          <path d="M24 15.5L26.8 21.2L32.5 24L26.8 26.8L24 32.5L21.2 26.8L15.5 24L21.2 21.2L24 15.5Z" fill="#fef3c7" />
        </>
      )}

      {rank === 3 && (
        <>
          {/* Plata: escudo alado con gema */}
          <path d="M9 17L4 14L7 22L12 24M39 17L44 14L41 22L36 24" fill="#e2e8f0" stroke="#475569" strokeWidth="2" strokeLinejoin="round" />
          <path
            d="M24 6L37 11.5V24C37 32.5 31.5 38.5 24 42C16.5 38.5 11 32.5 11 24V11.5L24 6Z"
            fill="#f1f5f9"
            stroke="#334155"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <polygon points="24,13 31,22 24,33 17,22" fill="#94a3b8" stroke="#334155" strokeWidth="1.6" />
          <polygon points="24,13 31,22 24,22" fill="#e2e8f0" />
        </>
      )}

      {rank === 4 && (
        <>
          {/* Oro: escudo coronado con laureles */}
          <path d="M13 13L16 6L21 10L24 5L27 10L32 6L35 13Z" fill="#fbbf24" stroke="#92400e" strokeWidth="2" strokeLinejoin="round" />
          <path
            d="M24 12L37 16V26C37 33.8 31.5 39.2 24 42.5C16.5 39.2 11 33.8 11 26V16L24 12Z"
            fill="#fef08a"
            stroke="#b45309"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <polygon points="24,18 29.5,25 24,35 18.5,25" fill="#f59e0b" stroke="#92400e" strokeWidth="1.6" />
          <path d="M10 34C12 38 15 41 19 43M38 34C36 38 33 41 29 43" fill="none" stroke="#b45309" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}

      {rank >= 5 && (
        <>
          {/* Máximo Élite: corona real y diamante azul brillante */}
          <path d="M10 15L14 6L20 11L24 4L28 11L34 6L38 15Z" fill="#60a5fa" stroke="#1e3a8a" strokeWidth="2" strokeLinejoin="round" />
          <path d="M9 21L4 17L7 26L13 28M39 21L44 17L41 26L35 28" fill="#93c5fd" stroke="#1e3a8a" strokeWidth="1.8" strokeLinejoin="round" />
          <path
            d="M24 13L37 17.5V26C37 34 31.5 39.8 24 43.5C16.5 39.8 11 34 11 26V17.5L24 13Z"
            fill="#0b5ed7"
            stroke="#1e3a8a"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <polygon points="24,17 32,24 24,36 16,24" fill="#93c5fd" stroke="#ffffff" strokeWidth="1.5" strokeLinejoin="round" />
          <polygon points="24,17 32,24 24,24" fill="#dbeafe" />
          <circle cx="24" cy="8.5" r="2" fill="#fbbf24" />
        </>
      )}
    </svg>
  );
}

/** Suma exacta de comisiones progresivas por N clientes pagados según la escala vigente. */
export function cumulativeCommissionCup(paidCount: number, tiers: readonly Tier[] = AMBASSADOR_TIERS): number {
  const n = Math.max(0, Math.floor(paidCount));
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    total += commissionForNextPayment(i, tiers);
  }
  return total;
}
