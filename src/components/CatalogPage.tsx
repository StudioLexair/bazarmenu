// Página pública del catálogo (/catalogo/nombre). Solo lectura para el visitante, con menú, botones y carrito funcionando.
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CatalogRender } from '../editor/CatalogRender';
import { useCatalogDevice } from '../editor/useCatalogDevice';
import { CartDrawer, useCart } from '../editor/CatalogCart';
import { findPage, homePage, parseDoc, type CatalogDoc, type Page, type ProductoObj } from '../editor/catalogModel';
import { CatalogLinkError, fetchCatalogBy } from '../lib/catalogLink';
import { setRobots } from '../lib/pageMeta';
import { findTemplate, templateDoc } from '../editor/templates';
import './templates.css';
import '../editor/catalog.css';

function pageFromHash(doc: CatalogDoc): Page {
  const slug = typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') : '';
  return doc.pages.find((p) => p.slug === slug) ?? homePage(doc);
}


export function CatalogPage({ template = false }: { template?: boolean }) {
  const { slug = '' } = useParams();
  const [doc, setDoc] = useState<CatalogDoc | null>(null);
  const [pageId, setPageId] = useState<string | null>(null);
  const [productId, setProductId] = useState<string | null>(null);
  const returnRef = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const device = useCatalogDevice();
  const cart = useCart(template ? `plantilla-${slug}` : slug);

  useEffect(() => {
    setRobots('noindex, nofollow');
    let alive = true;
    setDoc(null);
    setError(null);
    (template ? Promise.resolve(templateDoc(slug)) : fetchCatalogBy(slug))
      .then((raw) => {
        if (!alive) return;
        const d = parseDoc(raw);
        if (!d) {
          setError(template ? 'No encontramos esta plantilla.' : 'Este catálogo usa una versión anterior. Pide a quien te lo compartió un enlace nuevo.');
          return;
        }
        setDoc(d);
        setPageId(pageFromHash(d).id);
        document.title = `${d.name || 'Catálogo'} · StudioLexair`;
      })
      .catch((e) => alive && setError(e instanceof CatalogLinkError ? e.message : 'No pudimos cargar el catálogo.'));
    return () => {
      alive = false;
    };
  }, [slug, template]);

  // El fragmento de producto permite volver/avanzar y no modifica el enlace de catálogo.
  useEffect(() => {
    if (!doc) return;
    const syncLocation = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#producto=')) {
        let id = '';
        try { id = decodeURIComponent(hash.slice('#producto='.length)); } catch { /* enlace inválido */ }
        const source = doc.pages.find((p) => p.objects.some((o) => o.type === 'producto' && o.id === id && !o.hidden && (device === 'desktop' || !o.responsive?.[device]?.hidden)));
        const detail = doc.pages.find((p) => p.objects.some((o) => o.type === 'detalle' && !o.hidden && (device === 'desktop' || !o.responsive?.[device]?.hidden)));
        if (source && detail) {
          returnRef.current = source.id;
          setProductId(id);
          setPageId(detail.id);
          return;
        }
      }
      setProductId(null);
      setPageId(pageFromHash(doc).id);
    };
    syncLocation();
    window.addEventListener('hashchange', syncLocation);
    window.addEventListener('popstate', syncLocation);
    return () => { window.removeEventListener('hashchange', syncLocation); window.removeEventListener('popstate', syncLocation); };
  }, [doc, device]);

  if (error) {
    return (
      <main className="cx-msg">
        <h1>{error}</h1>
        <p>Pide a quien te compartió el catálogo un enlace nuevo.</p>
        <a href="/">Ir a StudioLexair</a>
      </main>
    );
  }
  if (!doc || !pageId) return <main className="cx-msg"><p>Cargando catálogo…</p></main>;

  const page = findPage(doc, pageId) ?? homePage(doc);
  const detailPage = doc.pages.find((p) => p.objects.some((o) => o.type === 'detalle' && !o.hidden && (device === 'desktop' || !o.responsive?.[device]?.hidden)));
  const product = productId ? (doc.pages.flatMap((p) => p.objects).find((o) => o.type === 'producto' && o.id === productId) as ProductoObj | undefined) ?? null : null;
  const openProduct = (id: string) => {
    if (!detailPage) return;
    returnRef.current = page.id;
    setProductId(id);
    const next = `#producto=${encodeURIComponent(id)}`;
    window.history.pushState(null, '', `${window.location.pathname}${window.location.search}${next}`);
    setPageId(detailPage.id);
    window.scrollTo({ top: 0 });
  };
  const goBack = () => {
    const back = returnRef.current;
    goPage(back && findPage(doc, back) ? back : doc.homeId);
  };
  const goPage = (id: string) => {
    const target = findPage(doc, id);
    if (!target) return;
    const next = target.id === doc.homeId ? '' : `#${target.slug}`;
    if (window.location.hash !== next) window.history.pushState(null, '', `${window.location.pathname}${window.location.search}${next}`);
    setProductId(null);
    setPageId(target.id);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="cx-public">
      {template && <div className="template-notice"><span><strong>Ejemplo · {findTemplate(slug)?.category}</strong> — imágenes y precios ilustrativos; no se realizan pedidos.</span><div><a href="/catalogo/plantilla">Ver ejemplos</a><a className="template-notice-cta" href={`/editor?plantilla=${encodeURIComponent(slug)}`}>Usar esta plantilla</a></div></div>}
      <CatalogRender
        key={page.id}
        page={page}
        mode="view"
        flow={device !== 'desktop'}
        flowDevice={device === 'desktop' ? undefined : device}
        goPage={goPage}
        product={product}
        shareUrl={product && page.id === detailPage?.id ? `${window.location.origin}${window.location.pathname}#producto=${encodeURIComponent(product.id)}` : undefined}
        onOpenProduct={openProduct}
        goBack={goBack}
        homeId={doc.homeId}
        whatsapp={doc.whatsapp}
        cart={{ count: cart.count, add: cart.add, open: () => cart.setOpen(true) }}
        bizName={doc.name}
      />
      <CartDrawer cart={cart} bizName={doc.name} whatsapp={doc.whatsapp} />
    </div>
  );
}
