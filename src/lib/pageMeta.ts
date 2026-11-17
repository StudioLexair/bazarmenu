// Ajustes de <head> por ruta: título y robots. Las rutas privadas o personales no se indexan.
export function setRobots(content: 'index, follow' | 'noindex, nofollow'): void {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'robots';
    document.head.appendChild(meta);
  }
  meta.content = content;
}

export function isPrivatePath(pathname: string): boolean {
  return (
    pathname === '/colaboradores' ||
    pathname === '/colaboradores/panel' ||
    pathname === '/embajadores/panel' ||
    pathname === '/admin' ||
    pathname === '/editor' ||
    pathname.startsWith('/para/') ||
    pathname.startsWith('/contrato/')
  );
}
