// Ilustración plana sin fondo para cabeceras de portales.
export function PortalVisual({ variant = 'colaboradores' }: { variant?: 'colaboradores' | 'embajadores' }) {
  const src = variant === 'embajadores' ? '/brand/portal-embajadores.webp' : '/brand/portal-colab.webp';
  const alt =
    variant === 'embajadores'
      ? 'Ilustración del programa de embajadores: enlace compartido y cobro en tarjeta CUP'
      : 'Ilustración del portal de colaboradores: código QR, estadísticas y WhatsApp';
  return (
    <figure className="portal-visual">
      <img
        className="portal-visual__img"
        src={src}
        width={550}
        height={355}
        alt={alt}
        loading="eager"
        decoding="async"
      />
    </figure>
  );
}
