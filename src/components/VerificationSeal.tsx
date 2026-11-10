// Sello SVG de verificación de Studio Lexair. Arte propio con gradiente; sin emojis ni imágenes externas.
import { shortHash } from '../lib/contracts';

export function VerificationSeal({ contractNumber, signedAt, signatureHash }: { contractNumber: string; signedAt: string | null; signatureHash: string | null }) {
  const date = signedAt ? new Date(signedAt).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Havana' }) : '';
  return (
    <svg className="seal" viewBox="0 0 240 240" role="img" aria-label={`Sello de verificación del contrato ${contractNumber}`}>
      <defs>
        <linearGradient id="lx-seal-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#38bdf8" />
          <stop offset="1" stopColor="#1d4ed8" />
        </linearGradient>
        <path id="lx-seal-ring" d="M120,120 m-88,0 a88,88 0 1,1 176,0 a88,88 0 1,1 -176,0" />
      </defs>
      <circle cx="120" cy="120" r="116" fill="url(#lx-seal-grad)" />
      <circle cx="120" cy="120" r="104" fill="none" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="2" />
      <text fill="#ffffff" fontSize="15" fontWeight="700" letterSpacing="3">
        <textPath href="#lx-seal-ring" startOffset="0">STUDIO LEXAIR · VERIFICADO · STUDIO LEXAIR · VERIFICADO ·</textPath>
      </text>
      <circle cx="120" cy="120" r="68" fill="#0b1f3a" />
      <path d="M96,132 L120,96 L144,132 Z" fill="none" stroke="#38bdf8" strokeWidth="5" strokeLinejoin="round" />
      <text x="120" y="152" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="700">{date}</text>
      <text x="120" y="172" textAnchor="middle" fill="#7dd3fc" fontSize="9" letterSpacing="1">{contractNumber}</text>
      <text x="120" y="186" textAnchor="middle" fill="#7dd3fc" fontSize="8" letterSpacing="1">HUELLA {shortHash(signatureHash)}</text>
    </svg>
  );
}
