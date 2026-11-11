// Página pública del catálogo (/catalogo/nombre). Solo lectura para el visitante, con menú, botones y carrito funcionando.
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CatalogRender } from '../editor/CatalogRender';
import { CartDrawer, useCart } from '../editor/CatalogCart';
import { findPage, homePage, parseDoc, type CatalogDoc, type Page, type ProductoObj } from '../editor/catalogModel';
import { CatalogLinkError, fetchCatalogBy } from '../lib/catalogLink';
import { setRobots } from '../lib/pageMeta';
import '../editor/catalog.css';

function pageFromHash(doc: CatalogDoc): Page {
  const slug = typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') : '';
  return doc.pages.find((p) => p.slug === slug) ?? homePage(doc);
}

function useMobile(): boolean {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 759px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 759px)');
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}

export function CatalogPage() {
  const { slug = '' } = useParams();
  const [doc, setDoc] = useState<CatalogDoc | null>(null);
  const [pageId, setPageId] = useState<string | null>(null);
  const [productId, setProductId] = useState<string | null>(null);
  const returnRef = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mobile = useMobile();
  const cart = useCart(slug);

  useEffect(() => {
    setRobots('noindex, nofollow');
    let alive = true;
    setDoc(null);
    setError(null);
    fetchCatalogBy(slug)
      .then((raw) => {
        if (!alive) return;
        const d = parseDoc(raw);
        if (!d) {
          setError('Este catálogo usa una versión anterior. Pide a quien te lo compartió un enlace nuevo.');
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
  }, [slug]);

  // Navegación por páginas con el hash (#nombre-de-la-pagina): el botón atrás funciona.
  useEffect(() => {
    if (!doc) return;
    const onHash = () => setPageId(pageFromHash(doc).id);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [doc]);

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
  const detailPage = doc.pages.find((p) => p.objects.some((o) => o.type === 'detalle'));
  const product = productId ? (doc.pages.flatMap((p) => p.objects).find((o) => o.type === 'producto' && o.id === productId) as ProductoObj | undefined) ?? null : null;
  const openProduct = (id: string) => {
    if (!detailPage) return;
    returnRef.current = page.id;
    setProductId(id);
    goPage(detailPage.id);
  };
  const goBack = () => {
    const back = returnRef.current;
    goPage(back && findPage(doc, back) ? back : doc.homeId);
  };
  const goPage = (id: string) => {
    const target = findPage(doc, id);
    if (!target) return;
    const next = target.id === doc.homeId ? '' : `#${target.slug}`;
    if (window.location.hash !== next) window.history.pushState(null, '', `${window.location.pathname}${next}`);
    setPageId(target.id);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="cx-public">
      <CatalogRender
        key={page.id}
        page={page}
        mode="view"
        flow={mobile}
        goPage={goPage}
        product={product}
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
