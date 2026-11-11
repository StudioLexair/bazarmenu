// Página pública del catálogo temporal (/catalogo/:token). Solo lectura, sin indexar.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CatalogCanvas } from '../editor/CatalogCanvas';
import type { EditorDoc } from '../editor/editorState';
import { CatalogLinkError, fetchCatalog } from '../lib/catalogLink';
import { setRobots } from '../lib/pageMeta';
import '../editor/editor.css';

export function CatalogPage() {
  const { token = '' } = useParams();
  const [doc, setDoc] = useState<EditorDoc | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRobots('noindex, nofollow');
    document.title = 'Catálogo · StudioLexair';
    let alive = true;
    fetchCatalog(token)
      .then((d) => alive && setDoc(d))
      .catch((e) => alive && setError(e instanceof CatalogLinkError ? e.message : 'No pudimos cargar el catálogo.'));
    return () => {
      alive = false;
    };
  }, [token]);

  if (error) {
    return (
      <main className="ed-catalog-msg">
        <h1>{error}</h1>
        <p>Pide a quien te compartió el catálogo un enlace nuevo.</p>
        <a href="/">Ir a StudioLexair</a>
      </main>
    );
  }
  if (!doc) return <main className="ed-catalog-msg"><p>Cargando catálogo…</p></main>;

  return (
    <div className="ed">
      <main className="ed-canvas-wrap">
        <CatalogCanvas doc={doc} theme="light" />
      </main>
    </div>
  );
}
