import { useEffect, useRef, useState } from 'react';

export type BazarProductDraft = {
  id?: string;
  title: string;
  description: string;
  store_category_id: string;
  bazar_category: string;
  price_cup: string;
  compare_price_cup: string;
  stock_qty: string;
  variantsText: string;
  image_url: string;
  is_featured: boolean;
  active: boolean;
};
type StoredDraft = { version: 1; updatedAt: number; draft: BazarProductDraft };
const PREFIX = 'bazar:product-draft:v1:';
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
export function productDraftKey(userId: string, businessId: string, productId?: string) {
  return PREFIX + [userId, businessId, productId || 'new'].map(encodeURIComponent).join(':');
}
function valid(value: unknown, baseline: BazarProductDraft): value is StoredDraft {
  if (!value || typeof value !== 'object') return false;
  const v = value as StoredDraft;
  return v.version === 1 && Number.isFinite(v.updatedAt) && v.updatedAt <= Date.now() + 60000 && Date.now() - v.updatedAt < MAX_AGE &&
    !!v.draft && typeof v.draft === 'object' && v.draft.id === baseline.id &&
    ['title','description','store_category_id','bazar_category','price_cup','compare_price_cup','stock_qty','variantsText','image_url'].every(k => typeof v.draft[k as keyof BazarProductDraft] === 'string') &&
    typeof v.draft.is_featured === 'boolean' && typeof v.draft.active === 'boolean';
}

// Local only: opening, recovering and discarding never publish or consume BAZ.
export function useBazarProductDraft(draft: BazarProductDraft, setDraft: (draft: BazarProductDraft) => void, open: boolean, scope: string) {
  const session = useRef<{ key: string; scope: string; baseline: string; last: string } | null>(null);
  const [pending, setPending] = useState<StoredDraft | null>(null);
  const [status, setStatus] = useState('');
  const begin = (initial: BazarProductDraft, userId: string, businessId: string) => {
    const key = productDraftKey(userId, businessId, initial.id);
    const baseline = JSON.stringify(initial);
    session.current = { key, scope, baseline, last: baseline };
    setPending(null); setStatus('Los cambios se guardan solo en este dispositivo.');
    setDraft(initial);
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      if (raw.length > 750000) { localStorage.removeItem(key); return; }
      const stored: unknown = JSON.parse(raw);
      if (valid(stored, initial)) setPending(stored);
      else localStorage.removeItem(key);
    } catch { setStatus('No se pudo leer el borrador local. Mantén abierto el editor hasta guardar.'); }
  };
  useEffect(() => {
    const current = session.current;
    if (!open || pending || !current || current.scope !== scope) return;
    const serialized = JSON.stringify(draft);
    if (serialized === current.last) return;
    try {
      if (serialized === current.baseline) {
        localStorage.removeItem(current.key);
        setStatus('Sin cambios pendientes.');
      } else {
        localStorage.setItem(current.key, JSON.stringify({ version: 1, updatedAt: Date.now(), draft }));
        setStatus('Borrador guardado en este dispositivo.');
      }
      current.last = serialized;
    } catch { setStatus('No se pudo guardar el borrador local. Mantén abierto el editor hasta guardar.'); }
  }, [draft, open, pending, scope]);
  const recover = () => {
    if (!pending) return;
    setDraft(pending.draft);
    setPending(null);
    setStatus('Borrador recuperado. Revisa los cambios antes de guardar.');
  };
  const discard = () => {
    try {
      if (session.current) localStorage.removeItem(session.current.key);
      setPending(null); setStatus('Borrador descartado.');
    } catch { setStatus('No se pudo descartar el borrador. Comprueba el almacenamiento del navegador.'); }
  };
  const clear = () => {
    try { if (session.current) localStorage.removeItem(session.current.key); } catch { /* publication already succeeded */ }
    session.current = null; setPending(null); setStatus('');
  };
  return { begin, pending, status, recover, discard, clear };
}
