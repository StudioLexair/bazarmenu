import { useState } from 'react';
import type { BazarProduct } from '../lib/bazar';
import { BazarImage } from './BazarImage';
import { BazarIcon as Icon } from './BazarIcon';
import { BazarTokenLabel } from './BazarTokenLabel';

type Props = { products: BazarProduct[]; loading: boolean; busyIds: string[]; onNew: () => void; onEdit: (p: BazarProduct) => void; onDelete: (p: BazarProduct) => void };
export function BazarProducts({ products, loading, busyIds, onNew, onEdit, onDelete }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'out'>('all');
  const counts = { all: products.length, active: products.filter(p => p.active).length, out: products.filter(p => p.stock_qty === 0).length };
  const shown = products.filter(p => (filter === 'all' || (filter === 'active' ? p.active : p.stock_qty === 0)) && `${p.title} ${p.bazar_category} ${p.description}`.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')));
  function reset() { setQuery(''); setFilter('all'); }
  return <section className="bazar-panel-section bazar-products-view" aria-label="Gestión de productos">
    <header className="bazar-products-heading"><div><h2>Mis productos</h2><span>{products.length} en tu catálogo</span></div><button type="button" className="btn bazar-btn-sky" data-bazar-focus-fallback onClick={onNew}><Icon name="plus" size={18}/> Nuevo producto</button></header>
    <div className="bazar-products-toolbar"><div className="bazar-products-search"><Icon name="search" size={20}/><input type="search" value={query} aria-label="Buscar productos" placeholder="Buscar productos" onChange={e => setQuery(e.target.value)}/>{query && <button type="button" aria-label="Limpiar búsqueda de productos" onClick={() => setQuery('')}><Icon name="close" size={17}/></button>}</div>
      <nav aria-label="Filtrar productos">{([['all','Todos'],['active','Visibles'],['out','Sin stock']] as const).map(([id,label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}<span>{counts[id]}</span></button>)}</nav>
    </div>
    <p className="bazar-visually-hidden" role="status">{loading ? 'Cargando productos' : `${shown.length} productos encontrados`}</p>
    {loading ? <div className="bazar-admin-prod-grid" aria-hidden="true">{[0,1,2,3].map(id => <div key={id} className="bazar-product-skeleton"><div/><span/><span/></div>)}</div> : !shown.length ? <div className="bazar-products-empty"><span><Icon name={products.length ? 'search' : 'shopbag'} size={34}/></span><h3>{products.length ? 'No hay coincidencias' : 'Tu catálogo empieza aquí'}</h3><p>{products.length ? 'Prueba otra búsqueda o quita los filtros.' : 'Añade tu primer producto con foto y precio.'}</p><button type="button" className="btn btn--ghost" onClick={products.length ? reset : onNew}>{products.length ? 'Quitar filtros' : 'Crear producto'}</button></div> : <div className="bazar-admin-prod-grid">{shown.map(product => <article key={product.id} className="bazar-admin-prod-card" aria-busy={busyIds.includes(product.id)}>
      <div className="bazar-product-photo"><BazarImage src={product.thumb_url || product.image_url} alt={product.title} loading="lazy"/><span className={`bazar-product-visibility ${product.active ? '' : 'is-hidden'}`}><span/>{product.active ? 'Visible' : 'Oculto'}</span></div>
      <div className="bazar-admin-prod-card__body"><h3>{product.title}</h3><div className="bazar-product-value"><strong>{Number(product.price_cup).toLocaleString('es-ES', { maximumFractionDigits: 2 })}</strong><BazarTokenLabel code="CUP" size={21}/></div><span className={`bazar-product-stock ${product.stock_qty === 0 ? 'is-empty' : ''}`}><Icon name="layers" size={15}/>{product.stock_qty === null ? 'Stock ilimitado' : product.stock_qty === 0 ? 'Sin stock' : `${product.stock_qty} disponibles`}</span>
      <div className="bazar-row-actions"><button type="button" className="btn btn--ghost btn--small" aria-label={`Editar ${product.title}`} disabled={busyIds.includes(product.id)} onClick={() => onEdit(product)}><Icon name="edit" size={16}/> Editar</button><button type="button" className="bazar-product-delete" aria-label={`Borrar ${product.title}`} title="Borrar producto" disabled={busyIds.includes(product.id)} onClick={() => onDelete(product)}><Icon name="trash" size={18}/></button></div></div>
    </article>)}</div>}
  </section>;
}
