// Imagen de cabecera de los portales: muestra la versión clara u oscura según el tema.
export function PortalVisual() {
  return (
    <figure className="portal-visual">
      <img
        className="portal-visual__img portal-visual__img--light"
        src="/brand/hero-devices-light-1280.webp"
        srcSet="/brand/hero-devices-light-720.webp 720w, /brand/hero-devices-light-1280.webp 1280w"
        sizes="(min-width: 880px) 50vw, 100vw"
        width={1280}
        height={796}
        alt="Laptop y teléfono mostrando el panel de una web de Studio Lexair"
        loading="eager"
        decoding="async"
      />
      <img
        className="portal-visual__img portal-visual__img--dark"
        src="/brand/hero-devices-1280.webp"
        srcSet="/brand/hero-devices-720.webp 720w, /brand/hero-devices-1280.webp 1280w"
        sizes="(min-width: 880px) 50vw, 100vw"
        width={1280}
        height={796}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
      />
    </figure>
  );
}
