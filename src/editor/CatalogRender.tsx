// Renderiza una página del catálogo. Lo usan el editor (modo «edit») y la página pública (modo «view»).
// Todo se dibuja en unidades de diseño (1200 de ancho) y se escala con el contenedor (cqw).
// El carrito y el panel del menú hamburguesa se montan en <body> (portal) para quedar fijos en la ventana,
// aunque la página tenga scroll. En móvil (vista pública) la página pasa a columna (clase cx-flow).
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { businessHoursStatus, validTime, WEEKDAYS } from './businessHours';
import { contactEmailHref, contactMapHref, contactPhoneHref } from './contact';
import {
  FONTS,
  ICON_PATHS,
  formatMoney,
  productCartEntry,
  productSearchKey,
  normalizeProductCategory,
  defaultDeviceRect,
  DEVICE_CANVAS_WIDTH,
  normalizeFlowGroups,
  type FlowGroup,
  pageHeight,
  safeImage,
  safeUrl,
  type BtnAction,
  type CatalogObj,
  type Corner,
  type ResponsiveDevice,
  type FormaShape,
  type Guides,
  type Handle,
  type Link,
  type MenuObj,
  type NavItem,
  type Page,
  type ProductoObj,
  type Align,
  type BotonObj,
  type CarritoObj,
  type DetalleObj,
  BLOQUE_INFO,
  type BloqueObj,
} from './catalogModel';

export type RenderMode = 'edit' | 'view';

export type CartApi = {
  count: number;
  add: (p: { id: string; name: string; price: number; currency: string }) => void;
  open: () => void;
};

export type RenderProps = {
  page: Page;
  mode: RenderMode;
  flow?: boolean;
  flowDevice?: ResponsiveDevice;
  pageRef?: Ref<HTMLDivElement>;
  cart?: CartApi;
  /** Lleva a otra página del catálogo (vista pública). */
  goPage?: (pageId: string) => void;
  homeId?: string;
  /** Producto que muestra la ficha de producto (detalle). */
  product?: ProductoObj | null;
  /** Solo catálogo publicado: enlace directo del producto. */
  shareUrl?: string;
  /** Abre la ficha de un producto al tocar su tarjeta. */
  onOpenProduct?: (id: string) => void;
  /** Vuelve a la escena desde la que se abrió la ficha. */
  goBack?: () => void;
  /** Número de WhatsApp del negocio, para el botón «Pedir por WhatsApp». */
  whatsapp?: string;
  selectedId?: string | null;
  selectedIds?: readonly string[];
  editingId?: string | null;
  /** Solo edición: muestra la cuadrícula. */
  grid?: boolean;
  /** Solo edición: guías de alineación activas mientras se arrastra. */
  guides?: Guides;
  /** Solo edición: menú hamburguesa abierto en el lienzo (vista previa). */
  menuOpenId?: string | null;
  onObjPointerDown?: (id: string, e: PointerEvent<HTMLDivElement>) => void;
  onObjDoubleClick?: (id: string) => void;
  onTextCommit?: (id: string, text: string) => void;
  onHandlePointerDown?: (handle: Handle, e: PointerEvent<HTMLDivElement>) => void;
  onPagePointerDown?: (e: PointerEvent<HTMLDivElement>) => void;
  onPageDragOver?: (e: React.DragEvent<HTMLDivElement>) => void;
  onPageDrop?: (e: React.DragEvent<HTMLDivElement>) => void;
  bizName: string;
};

/** Unidades de diseño → CSS. El escalado lo da --cu (ancho del contenedor / 1200). */
const U = (v: number) => `calc(${Math.round(v * 100) / 100} * var(--cu))`;

function openLink(link: Link, goPage?: (id: string) => void) {
  if (link.type === 'page' && goPage) goPage(link.pageId);
  if (link.type === 'url') {
    const u = safeUrl(link.url);
    if (!u) return;
    if (/^https?:/i.test(u)) window.open(u, '_blank', 'noopener,noreferrer');
    else window.location.href = u;
  }
}

/** Acción de un botón: enlace, carrito, inicio o WhatsApp. */
function runAction(o: BotonObj, p: RenderProps) {
  const action: BtnAction = o.accion ?? 'enlace';
  if (action === 'carrito') return p.cart?.open();
  if (action === 'inicio') return p.homeId && p.goPage?.(p.homeId);
  if (action === 'llamar') {
    const num = (p.whatsapp ?? '').replace(/\D/g, '');
    if (num) window.location.href = `tel:+${num}`;
    return;
  }
  if (action === 'whatsapp') {
    const num = (p.whatsapp ?? '').replace(/\D/g, '');
    if (num) window.open(`https://wa.me/${num}?text=${encodeURIComponent(`Hola, quiero hacer un pedido. ${p.bizName}`)}`, '_blank', 'noopener,noreferrer');
    else p.cart?.open();
    return;
  }
  openLink(o.link, p.goPage);
}

function bgImage(src: string): CSSProperties {
  const s = safeImage(src);
  return s ? { backgroundImage: `url("${s}")`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' } : {};
}

const SHAPE_CLIP: Record<FormaShape, string | undefined> = {
  rect: undefined,
  circulo: undefined,
  triangulo: 'polygon(50% 0, 100% 100%, 0 100%)',
  rombo: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
  estrella: 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)',
};

export function CatalogRender(p: RenderProps) {
  const { page, mode, flow = false } = p;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (mode === 'edit' || !page.objects.some((o) => o.type === 'horario')) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [mode, page.id, page.objects]);
  const [filterState, setFilterState] = useState({ pageId: page.id, query: '', category: '' });
  const filter = filterState.pageId === page.id ? filterState : { pageId: page.id, query: '', category: '' };
  const edit = mode === 'edit';
  const selected = p.selectedId ? page.objects.find((o) => o.id === p.selectedId) : undefined;
  // En móvil (vista pública) el fondo va primero y el resto sigue el orden de arriba abajo.
  const device = flow ? (p.flowDevice ?? 'mobile') : null;
  const manual = !!device && page.deviceLayout?.[device] === 'free';
  const layerIndex = new Map(page.objects.map((o, index) => [o.id, index + 1]));
  const baseVisibleObjects = page.objects.filter((o) => o.type === 'carrito' || (!o.hidden && !(device && o.responsive?.[device]?.hidden)));
  const products = baseVisibleObjects.filter((o): o is ProductoObj => o.type === 'producto');
  const categories = new Map<string, string>();
  for (const product of products) {
    const label = normalizeProductCategory(product.category);
    const key = productSearchKey(label);
    if (key && !categories.has(key)) categories.set(key, label);
  }
  const activeFilters = !edit && page.productFilters === true;
  const category = categories.has(filter.category) ? filter.category : '';
  const query = productSearchKey(filter.query);
  const matches = (o: ProductoObj) => (!query || productSearchKey(o.name).includes(query)) && (!category || productSearchKey(o.category) === category);
  const filteredObjects = activeFilters ? baseVisibleObjects.filter((o) => o.type !== 'producto' || matches(o)) : baseVisibleObjects;
  const grid = !edit ? filteredObjects.find((o) => o.type === 'cuadricula') : undefined;
  const gridProducts = grid ? filteredObjects.filter((o): o is ProductoObj => o.type === 'producto') : [];
  // Las tarjetas originales son las fuentes de datos; se dibujan una sola vez en la cuadrícula visible.
  const visibleObjects = grid ? filteredObjects.filter((o) => o.type !== 'producto' && (o.type !== 'cuadricula' || o.id === grid.id)) : filteredObjects;
  const resultCount = activeFilters ? products.filter(matches).length : 0;
  const rank = (o: CatalogObj) => o.type === 'fondo' ? -2 : o.responsive?.[device ?? 'mobile']?.order === 'first' ? -1 : o.responsive?.[device ?? 'mobile']?.order === 'last' ? 1 : 0;
  gridProducts.sort((a, b) => rank(a) - rank(b) || a.y - b.y || a.x - b.x);
  const ordered = flow && !manual
    ? [...visibleObjects].sort((a, b) => rank(a) - rank(b) || a.y - b.y || a.x - b.x)
    : visibleObjects;
  // En la vista pública el carrito es fijo en la ventana: se monta aparte, en <body>.
  const floating = ordered.filter((o): o is CarritoObj => o.type === 'carrito' && !edit);
  const inPage = ordered.filter((o) => !(o.type === 'carrito' && !edit));
  type FlowEntry = { type: 'object'; object: CatalogObj } | { type: 'group'; group: FlowGroup; objects: CatalogObj[] };
  const groups = flow && !manual ? normalizeFlowGroups(page.flowGroups, page.objects) : [];
  const byObject = new Map(groups.flatMap((g) => g.objectIds.map((id) => [id, g] as const)));
  const groupEntries = new Map<string, Extract<FlowEntry, { type: 'group' }>>();
  const entries: FlowEntry[] = [];
  for (const object of inPage) {
    const group = byObject.get(object.id);
    if (!group) { entries.push({ type: 'object', object }); continue; }
    let entry = groupEntries.get(group.id);
    if (!entry) { entry = { type: 'group', group, objects: [] }; groupEntries.set(group.id, entry); entries.push(entry); }
    entry.objects.push(object);
  }
  const renderObject = (o: CatalogObj, grouped = false) => (
    <ObjectView key={o.id} o={o} z={layerIndex.get(o.id) ?? 1} edit={edit} flow={flow} manual={manual} grouped={grouped}
      selected={o.id === p.selectedId || !!p.selectedIds?.includes(o.id)} editing={o.id === p.editingId}
      menuOpen={edit && p.menuOpenId === o.id} gridProducts={gridProducts} now={now} props={p} />
  );

  const referenceWidth = device ? DEVICE_CANVAS_WIDTH[device] : 1200;
  const manualHeight = manual && device ? Math.max(400, ...inPage.filter((o) => o.type !== 'fondo').map((o) => {
    const r = o.responsive?.[device]?.rect ?? defaultDeviceRect(o, device);
    return r.y + r.h + 80;
  })) : 0;
  return (
    <div className="cx-stage">
      {activeFilters && <section className="cx-product-filters" aria-label="Buscar y filtrar productos">
        <label>Buscar productos<input type="search" maxLength={80} placeholder="Buscar por nombre" value={filter.query} onChange={(e) => setFilterState({ ...filter, pageId: page.id, query: e.target.value })} /></label>
        <label>Categoría<select value={category} onChange={(e) => setFilterState({ ...filter, pageId: page.id, category: e.target.value })}>
          <option value="">Todas las categorías</option>
          {[...categories].sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <p aria-live="polite" role="status">{resultCount === 1 ? '1 producto encontrado' : `${resultCount} productos encontrados`}</p>
      </section>}
      <div
        ref={p.pageRef}
        className={`cx-page${flow && !manual ? ' cx-flow' : ''}${manual ? ' cx-manual' : ''}`}
        style={{ background: page.bg, height: manual ? `calc(${manualHeight} * 100cqw / ${referenceWidth})` : flow ? undefined : U(pageHeight(page)) }}
        onPointerDown={p.onPagePointerDown}
        onDragOver={p.onPageDragOver}
        onDrop={p.onPageDrop}
        data-mode={mode}
        data-anim={mode === 'view' ? page.transition ?? 'fundido' : 'ninguna'}
      >
        {edit && p.grid && <div className="cx-grid" aria-hidden="true" />}
        {entries.map((entry) => entry.type === 'object' ? renderObject(entry.object) : (
          <div key={entry.group.id} className={`cx-flow-group cx-flow-group--${entry.group.direction}`}
            role="group" aria-label={entry.group.name} style={{ gap: entry.group.gap }}>
            {entry.objects.map((o) => renderObject(o, true))}
          </div>
        ))}
        {edit &&
          p.menuOpenId &&
          page.objects
            .filter((o): o is MenuObj => o.type === 'hamburguesa' && o.id === p.menuOpenId)
            .map((m) => <MenuPanel key={m.id} o={m} open portal={false} onClose={() => undefined} props={p} />)}
        {edit &&
          p.guides?.xs.map((x) => <div key={`gx${x}`} className="cx-guide cx-guide--v" style={{ left: U(x) }} aria-hidden="true" />)}
        {edit &&
          p.guides?.ys.map((y) => <div key={`gy${y}`} className="cx-guide cx-guide--h" style={{ top: U(y) }} aria-hidden="true" />)}
        {edit && selected && <Selection o={selected} onHandle={p.onHandlePointerDown} />}
      </div>
      {floating.map((o) => (
        <CartFloat key={o.id} o={o} cart={p.cart} />
      ))}
    </div>
  );
}

function Selection({ o, onHandle }: { o: CatalogObj; onHandle?: (h: Handle, e: PointerEvent<HTMLDivElement>) => void }) {
  const handles: Handle[] = ['nw', 'ne', 'sw', 'se'];
  return (
    <div className="cx-sel" style={{ left: U(o.x), top: U(o.y), width: U(o.w), height: U(o.h) }} aria-hidden="true">
      {handles.map((h) => (
        <div key={h} className={`cx-handle cx-handle--${h}`} data-handle={h} onPointerDown={(e) => onHandle?.(h, e)} />
      ))}
    </div>
  );
}

/** Carrito fijo en la ventana (vista pública y prueba). */
function CartFloat({ o, cart }: { o: CarritoObj; cart?: CartApi }) {
  const size = Math.min(96, Math.max(56, Math.round(o.w * 0.62)));
  const at = (o.pos ?? 'br') as Corner;
  const place: CSSProperties = {
    ...(at[0] === 't' ? { top: 20 } : { bottom: 20 }),
    ...(at[1] === 'l' ? { left: 20 } : { right: 20 }),
  };
  const count = cart?.count ?? 0;
  return createPortal(
    <button
      type="button"
      aria-label={`Carrito, ${count} artículos`}
      onClick={() => cart?.open()}
      style={{
        position: 'fixed',
        width: size,
        height: size,
        ...place,
        zIndex: 900,
        borderRadius: '50%',
        border: 0,
        padding: 0,
        background: o.bg,
        color: o.color,
        display: 'grid',
        placeItems: 'center',
        cursor: 'pointer',
        boxShadow: '0 10px 30px rgba(15,23,42,.25)',
      }}
    >
      <svg width="46%" height="46%" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={ICON_PATHS.carrito} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {count > 0 && (
        <span
          style={{
            position: 'absolute',
            top: -4,
            right: -4,
            minWidth: 22,
            height: 22,
            padding: '0 6px',
            boxSizing: 'border-box',
            borderRadius: 999,
            background: '#ef4444',
            color: '#fff',
            fontSize: 13,
            fontWeight: 700,
            display: 'grid',
            placeItems: 'center',
          }}
        >
          {count}
        </span>
      )}
    </button>,
    document.body,
  );
}

function ObjectView({
  o,
  z,
  edit,
  flow,
  manual,
  grouped,
  selected,
  editing,
  menuOpen,
  gridProducts,
  now,
  props,
}: {
  o: CatalogObj;
  z: number;
  edit: boolean;
  flow: boolean;
  manual: boolean;
  grouped: boolean;
  selected: boolean;
  editing: boolean;
  menuOpen: boolean;
  gridProducts: ProductoObj[];
  now: number;
  props: RenderProps;
}) {
  const device = props.flowDevice ?? 'mobile';
  const rect = manual ? (o.responsive?.[device]?.rect ?? defaultDeviceRect(o, device)) : null;
  const du = (n: number) => `calc(${n} * 100cqw / ${DEVICE_CANVAS_WIDTH[device]})`;
  const base: CSSProperties = manual && o.type === 'fondo' ? { left: 0, top: 0, width: '100%', height: '100%', zIndex: z } : {
    left: rect ? du(rect.x) : U(o.x),
    top: rect ? du(rect.y) : U(o.y),
    width: rect ? du(rect.w) : U(o.w),
    height: rect ? du(rect.h) : U(o.h),
    zIndex: z,
  };
  const flowBand = flow && !manual && !grouped && o.type === 'forma' && o.x === 0 && o.y <= 100 && o.w >= 1000 && o.h >= 240;
  const canAdjustWidth = !['fondo', 'forma', 'icono', 'emoji', 'hamburguesa', 'carrito'].includes(o.type);
  const flowWidth = flow && !manual && canAdjustWidth ? o.responsive?.[props.flowDevice ?? 'mobile']?.width : undefined;
  const cls = `cx-o cx-o--${o.type}${flowWidth ? ' cx-o--custom-width' : ''}${selected ? ' is-sel' : ''}${o.locked ? ' is-locked' : ''}${flow ? ' cx-o--flow' : ''}${flowBand ? ' cx-o--flow-band' : ''}`;
  const pe: CSSProperties = edit ? { pointerEvents: 'none' } : {};
  // En móvil el tamaño sigue al contenido: se pasa el alto de referencia como proporción.
  const ratio: CSSProperties = flow && !manual && ['imagen', 'forma', 'icono', 'emoji', 'hamburguesa'].includes(o.type) ? { aspectRatio: `${o.w} / ${o.h}` } : {};

  const wrapProps = edit
    ? {
        onPointerDown: (e: PointerEvent<HTMLDivElement>) => props.onObjPointerDown?.(o.id, e),
        onDoubleClick: () => props.onObjDoubleClick?.(o.id),
        'data-id': o.id,
        role: 'group' as const,
        'aria-label': `${o.type}`,
      }
    : {};

  let content: ReactNode = null;
  switch (o.type) {
    case 'fondo':
      // El fondo ocupa toda la página detrás de los demás objetos.
      return (
        <div className={cls} style={{ ...base, background: o.color }} {...wrapProps}>
          {safeImage(o.image) && <div style={{ position: 'absolute', inset: 0, ...bgImage(o.image), backgroundSize: o.fit }} />}
          {o.overlay > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${o.overlay / 100})` }} />}
        </div>
      );
    case 'texto':
      content = (
        <TextBlock
          o={o}
          editing={editing}
          flow={flow}
          onCommit={(t) => props.onTextCommit?.(o.id, t)}
        />
      );
      break;
    case 'imagen': {
      const src = safeImage(o.src);
      const link = o.link;
      content = src ? (
        <img
          src={src}
          alt=""
          draggable={false}
          onClick={!edit && link.type !== 'none' ? () => openLink(link, props.goPage) : undefined}
          style={{ width: '100%', height: '100%', objectFit: o.fit, borderRadius: U(o.radius), display: 'block', pointerEvents: edit ? 'none' : 'auto', cursor: !edit && link.type !== 'none' ? 'pointer' : undefined }}
        />
      ) : edit ? (
        <div className="cx-placeholder" style={{ borderRadius: U(o.radius) }}>Imagen: elígela en Propiedades</div>
      ) : null;
      break;
    }
    case 'boton': {
      const icon = o.icon ? ICON_PATHS[o.icon] : '';
      const iconSvg = icon ? (
        <svg viewBox="0 0 24 24" width={U(o.size * 1.1)} height={U(o.size * 1.1)} aria-hidden="true" focusable="false" style={{ flex: '0 0 auto' }}>
          <path d={icon} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null;
      const shadow = { ninguna: 'none', suave: '0 6px 16px rgba(15,23,42,.18)', fuerte: '0 14px 30px rgba(15,23,42,.35)' }[o.shadow ?? 'ninguna'];
      content = (
        <button
          type="button"
          tabIndex={edit ? -1 : 0}
          onClick={edit ? undefined : () => runAction(o, props)}
          className={`cx-btn cx-anim--${o.anim ?? 'ninguna'} cx-hover--${o.hover ?? 'ninguno'}`}
          style={{
            ...pe,
            width: '100%',
            height: '100%',
            background: o.bg,
            color: o.color,
            borderRadius: U(o.radius),
            border: o.borderWidth > 0 ? `${U(o.borderWidth)} solid ${o.borderColor}` : '0',
            boxShadow: shadow,
            fontSize: U(o.size),
            fontFamily: FONTS.sans.css,
            fontWeight: 700,
            cursor: edit ? 'move' : 'pointer',
            padding: `0 ${U(24)}`,
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: U(12),
          }}
        >
          {o.iconSide !== 'derecha' && iconSvg}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.label || 'Botón'}</span>
          {o.iconSide === 'derecha' && iconSvg}
        </button>
      );
      break;
    }
    case 'navbar':
      content = (
        <header
          className="cx-nav"
          style={{ ...pe, width: '100%', height: '100%', background: o.bg, color: o.color, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: U(24), padding: `0 ${U(40)}`, boxSizing: 'border-box', fontFamily: FONTS.sans.css }}
        >
          <strong style={{ fontSize: U(34), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.brand || props.bizName}</strong>
          <nav className="cx-navlinks" style={{ display: 'flex', alignItems: 'center', gap: U(34), flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {o.links.map((l) => (
              <button
                key={l.id}
                type="button"
                tabIndex={edit ? -1 : 0}
                onClick={edit ? undefined : () => openLink(l.link, props.goPage)}
                style={{ ...pe, background: 'none', border: 0, padding: 0, color: 'inherit', fontSize: U(26), cursor: edit ? 'move' : 'pointer', fontFamily: 'inherit' }}
              >
                {l.label || 'Enlace'}
              </button>
            ))}
          </nav>
        </header>
      );
      break;
    case 'forma': {
      const shape = o.shape ?? 'rect';
      const clip = SHAPE_CLIP[shape];
      content = (
        <div
          style={{
            width: '100%',
            height: '100%',
            background: o.fill,
            borderRadius: shape === 'circulo' ? '50%' : shape === 'rect' ? U(o.radius) : undefined,
            clipPath: clip,
          }}
        />
      );
      break;
    }
    case 'contacto': {
      const map = contactMapHref(o.address);
      const phone = contactPhoneHref(o.phone);
      const email = contactEmailHref(o.email);
      const link = (label: string, href: string | null, external = false) => href && (edit
        ? <span className="cx-contact-link">{label}</span>
        : <a className="cx-contact-link" href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{label}</a>);
      content = <section className="cx-contact" aria-label={o.title || 'Ficha de contacto'} tabIndex={edit ? -1 : 0}
        style={{ background: o.bg, color: o.color, '--contact-accent': o.accent, pointerEvents: edit ? 'none' : undefined } as CSSProperties}>
        {o.title && <h2>{o.title}</h2>}
        <ul>
          {o.address.trim() && <li><strong>Dirección</strong><span>{o.address}</span>{link('Ver en el mapa', map, true)}</li>}
          {o.phone.trim() && <li><strong>Teléfono</strong><span>{o.phone}</span>{link('Llamar', phone)}</li>}
          {o.email.trim() && <li><strong>Correo</strong><span>{o.email}</span>{link('Enviar correo', email)}</li>}
        </ul>
        {!o.address.trim() && !o.phone.trim() && !o.email.trim() && <p>Datos de contacto sin configurar.</p>}
      </section>;
      break;
    }
    case 'horario': {
      const status = businessHoursStatus(o.days, o.timeZone, new Date(now));
      const statusText = { open: 'Abierto ahora', closed: 'Cerrado ahora', unconfigured: 'Horario sin configurar', invalid: 'Horario no válido' }[status];
      content = <section className="cx-hours" aria-label={o.title || 'Horario de atención'} tabIndex={edit ? -1 : 0}
        style={{ background: o.bg, color: o.color, '--hours-accent': o.accent, pointerEvents: edit ? 'none' : undefined } as CSSProperties}>
        {o.title && <h2>{o.title}</h2>}
        <p className={`cx-hours-status cx-hours-status--${status}`} role="status">{statusText}</p>
        <p className="cx-hours-zone">Zona horaria: {o.timeZone || 'sin configurar'}</p>
        <dl>{o.days.map((day, i) => {
          const valid = validTime(day.start) && validTime(day.end) && day.start !== day.end;
          const text = !day.enabled ? 'Cerrado' : !valid ? 'Horario incompleto' : `${day.start} – ${day.end}${day.start > day.end ? ' (día siguiente)' : ''}`;
          return <div key={WEEKDAYS[i]}><dt>{WEEKDAYS[i]}</dt><dd>{text}</dd></div>;
        })}</dl>
        {o.days.some((day) => day.enabled && validTime(day.start) && validTime(day.end) && day.start > day.end) && <small>Los turnos nocturnos terminan al día siguiente.</small>}
        <small>El estado usa el reloj de tu dispositivo y puede variar en festivos.</small>
      </section>;
      break;
    }
    case 'faq_lista':
      content = <section className="cx-faq-list" aria-label={o.title || 'Preguntas frecuentes'} tabIndex={edit ? -1 : 0}
        style={{ background: o.bg, color: o.color, '--faq-accent': o.accent, pointerEvents: edit ? 'none' : undefined } as CSSProperties}>
        {o.title && <h2>{o.title}</h2>}
        {o.items.map((item, index) => <details key={index}>
          <summary>{item.question || 'Pregunta sin título'}</summary>
          <p>{item.answer}</p>
        </details>)}
        {!o.items.length && edit && <p>Añade preguntas desde el panel de propiedades.</p>}
      </section>;
      break;
    case 'cuadricula':
      content = edit ? <div className="cx-placeholder" style={{ pointerEvents: 'none' }}>Cuadrícula de productos de esta página. Configúrala y abre «Probar» para verla.</div> : (
        <section className="cx-product-grid" aria-label="Cuadrícula de productos" tabIndex={0} style={{ '--grid-columns': o.columns } as CSSProperties}>
          {gridProducts.length ? <div className="cx-product-grid-items">
            {gridProducts.map((product) => <div className="cx-grid-product" key={product.id}>
              <ProductCard o={product} edit={false}
                onAdd={props.cart ? (entry) => props.cart?.add(entry) : undefined}
                onOpen={props.onOpenProduct ? () => props.onOpenProduct?.(product.id) : undefined} />
            </div>)}
          </div> : <p className="cx-product-grid-empty">No hay productos para mostrar.</p>}
        </section>
      );
      break;
    case 'producto':
      content = (
        <ProductCard
          o={o}
          edit={edit}
          onAdd={props.cart && !edit ? (entry) => props.cart?.add(entry) : undefined}
          onOpen={props.onOpenProduct && !edit ? () => props.onOpenProduct?.(o.id) : undefined}
        />
      );
      break;
    case 'carrito':
      // Solo en edición: en la vista pública va fijo en la ventana (CartFloat).
      content = (
        <div
          style={{ width: '100%', height: '100%', borderRadius: '50%', background: o.bg, color: o.color, display: 'grid', placeItems: 'center', boxShadow: '0 10px 30px rgba(15,23,42,.25)', cursor: 'move' }}
        >
          <svg width="46%" height="46%" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d={ICON_PATHS.carrito} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );
      break;
    case 'icono':
      content = (
        <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" focusable="false" style={{ ...pe, color: o.color, display: 'block', overflow: 'visible' }}>
          <path d={ICON_PATHS[o.icon] ?? ICON_PATHS.estrella} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
      break;
    case 'emoji':
      content = (
        <div
          role="img"
          aria-label={o.glyph}
          style={{ ...pe, width: '100%', height: '100%', display: 'grid', placeItems: 'center', fontSize: U(Math.min(o.w, o.h) * 0.8), lineHeight: 1, fontFamily: '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif', overflow: 'hidden' }}
        >
          {o.glyph}
        </div>
      );
      break;
    case 'detalle':
      content = <DetailView key={props.product?.id ?? 'none'} o={o} edit={edit} product={props.product ?? null} cart={props.cart} goBack={props.goBack} shareUrl={props.shareUrl} />;
      break;
    case 'bloque':
      content = <BloqueView o={o} edit={edit} props={props} />;
      break;
    case 'hamburguesa':
      content = <MenuTrigger o={o} edit={edit} menuOpen={menuOpen} props={props} />;
      break;
  }

  return (
    <div className={cls} style={{ ...base, ...ratio, ...(flowWidth ? { '--cx-flow-width': `${flowWidth}%` } : {}) } as CSSProperties} {...wrapProps}>
      {content}
    </div>
  );
}

/** Bloque de contenido: una de las 20 plantillas (`o.kind`). En edición no responde al puntero. */
function BloqueView({ o, edit, props }: { o: BloqueObj; edit: boolean; props: RenderProps }) {
  const lines = o.texto.split('\n').map((l) => l.trim()).filter(Boolean);
  const target: Link | null = o.kind === 'video'
    ? (safeUrl(o.texto) ? { type: 'url', url: o.texto } : null)
    : (o.kind === 'banner' || o.kind === 'tarjeta' || o.kind === 'insignia') && o.link.type !== 'none' ? o.link : null;
  const go = !edit && target ? () => openLink(target, props.goPage) : undefined;
  const transparent = o.kind === 'insignia' || o.kind === 'separador';
  const ext: CSSProperties =
    o.kind === 'tarjeta' ? { boxShadow: '0 8px 24px rgba(15,23,42,.10)', border: `${U(1)} solid rgba(15,23,42,.08)` }
    : o.kind === 'titulo' ? { borderLeft: `${U(10)} solid ${o.accent}` }
    : {};
  const box: CSSProperties = {
    width: '100%',
    height: '100%',
    boxSizing: 'border-box',
    background: transparent ? 'transparent' : o.bg,
    color: o.color,
    fontFamily: FONTS.sans.css,
    borderRadius: U(20),
    padding: o.kind === 'separador' ? 0 : U(24),
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: o.kind === 'insignia' ? 'center' : undefined,
    gap: U(12),
    cursor: go ? 'pointer' : undefined,
    pointerEvents: edit ? 'none' : undefined,
    ...ext,
  };
  const h = (fs: number): CSSProperties => ({ margin: 0, fontSize: U(fs), fontWeight: 800, lineHeight: 1.1 });
  const sub: CSSProperties = { margin: 0, fontSize: U(28), opacity: 0.8, lineHeight: 1.3 };
  const chip: CSSProperties = { display: 'inline-block', padding: `${U(10)} ${U(22)}`, borderRadius: 999, background: o.accent, color: '#fff', fontSize: U(26), fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap' };
  const pin = (
    <svg viewBox="0 0 24 24" width={U(64)} height={U(64)} aria-hidden="true" focusable="false" style={{ flex: '0 0 auto', color: o.accent }}>
      <path d={ICON_PATHS.ubicacion} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  let body: ReactNode = null;
  switch (o.kind) {
    case 'titulo':
      body = (<><h2 style={h(64)}>{o.titulo}</h2>{o.texto && <p style={sub}>{o.texto}</p>}</>);
      break;
    case 'cita':
      body = (<>
        <div style={{ fontSize: U(90), lineHeight: 0.6, color: o.accent, fontWeight: 800 }} aria-hidden="true">“</div>
        <p style={{ ...sub, fontSize: U(34), fontStyle: 'italic', opacity: 1 }}>{o.texto}</p>
        <strong style={{ fontSize: U(26) }}>— {o.titulo}</strong>
      </>);
      break;
    case 'beneficios':
      body = (<>
        <h3 style={h(40)}>{o.titulo}</h3>
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: U(10) }}>
          {lines.map((l, i) => (
            <li key={i} style={{ display: 'flex', gap: U(12), alignItems: 'center', fontSize: U(30) }}>
              <span style={{ color: o.accent, fontWeight: 800 }} aria-hidden="true">✓</span>{l}
            </li>
          ))}
        </ul>
      </>);
      break;
    case 'pasos':
      body = (<>
        <h3 style={h(40)}>{o.titulo}</h3>
        <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: U(10) }}>
          {lines.map((l, i) => (
            <li key={i} style={{ display: 'flex', gap: U(14), alignItems: 'center', fontSize: U(30) }}>
              <span style={{ width: U(48), height: U(48), borderRadius: '50%', background: o.accent, color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: U(26), flex: '0 0 auto' }}>{i + 1}</span>{l}
            </li>
          ))}
        </ol>
      </>);
      break;
    case 'faq':
      body = (<><h3 style={h(44)}><span style={{ color: o.accent }}>? </span>{o.titulo}</h3><p style={sub}>{o.texto}</p></>);
      break;
    case 'testimonio':
      body = (<>
        <div style={{ color: o.accent, fontSize: U(36), letterSpacing: U(4) }} aria-hidden="true">★★★★★</div>
        <p style={{ ...sub, fontSize: U(30), opacity: 1 }}>{o.texto}</p>
        <strong style={{ fontSize: U(26) }}>{o.titulo}</strong>
      </>);
      break;
    case 'estadisticas':
      body = (<><strong style={{ fontSize: U(96), lineHeight: 1, color: o.accent }}>{o.titulo}</strong><span style={sub}>{o.texto}</span></>);
      break;
    case 'contador':
      body = (<><h3 style={h(38)}>{o.titulo}</h3><Countdown target={o.texto} edit={edit} accent={o.accent} /></>);
      break;
    case 'cupon':
      body = (<>
        <div style={{ border: `${U(4)} dashed ${o.accent}`, borderRadius: U(16), padding: U(20), textAlign: 'center' }}>
          <strong style={{ fontSize: U(60), letterSpacing: U(6), fontFamily: 'ui-monospace, Menlo, Consolas, monospace' }}>{o.titulo}</strong>
        </div>
        <span style={{ ...sub, textAlign: 'center' }}>{o.texto}</span>
      </>);
      break;
    case 'insignia':
      body = (<span style={{ background: o.bg, color: o.color, borderRadius: 999, padding: `${U(12)} ${U(28)}`, fontSize: U(28), fontWeight: 700, whiteSpace: 'nowrap' }}>{o.titulo}</span>);
      break;
    case 'separador':
      body = <div style={{ height: U(6), background: o.accent, borderRadius: U(3) }} />;
      break;
    case 'banner':
      body = (<><h3 style={h(48)}>{o.titulo}</h3>{o.texto && <p style={sub}>{o.texto}</p>}{go && <span style={{ fontWeight: 700, color: o.accent }}>Ver más →</span>}</>);
      break;
    case 'tarjeta':
      body = (<><h3 style={h(40)}>{o.titulo}</h3><p style={sub}>{o.texto}</p></>);
      break;
    case 'redes':
      body = (<>
        <h3 style={h(40)}>{o.titulo}</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: U(10) }}>
          {lines.map((l, i) => {
            const [name, url = ''] = l.split('|').map((x) => x.trim());
            const href = safeUrl(url);
            return edit || !href
              ? <span key={i} style={chip}>{name}</span>
              : <a key={i} href={href} target="_blank" rel="noopener noreferrer" style={chip}>{name}</a>;
          })}
        </div>
      </>);
      break;
    case 'mapa': {
      const href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.titulo)}`;
      body = (<>
        <div style={{ display: 'flex', gap: U(16), alignItems: 'center' }}>
          {pin}<strong style={{ fontSize: U(34), lineHeight: 1.2 }}>{o.titulo}</strong>
        </div>
        {edit ? <span style={{ ...chip, alignSelf: 'flex-start' }}>Ver en el mapa</span>
          : <a href={href} target="_blank" rel="noopener noreferrer" style={{ ...chip, alignSelf: 'flex-start' }}>Ver en el mapa</a>}
      </>);
      break;
    }
    case 'video':
      body = (<>
        <div style={{ flex: 1, minHeight: 0, borderRadius: U(16), background: `linear-gradient(135deg, ${o.accent}, #111827)`, display: 'grid', placeItems: 'center' }}>
          <div style={{ width: U(110), height: U(110), borderRadius: '50%', background: 'rgba(255,255,255,.92)', display: 'grid', placeItems: 'center' }}>
            <svg viewBox="0 0 24 24" width={U(50)} height={U(50)} aria-hidden="true"><path d="M8 5v14l11-7z" fill={o.accent} /></svg>
          </div>
        </div>
        <strong style={{ fontSize: U(30) }}>{o.titulo}</strong>
      </>);
      break;
    case 'precios':
      body = (<>
        <h3 style={h(40)}>{o.titulo}</h3>
        {lines.map((l, i) => {
          const [name, price = ''] = l.split('|').map((x) => x.trim());
          return (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: U(16), borderBottom: `${U(1)} solid rgba(15,23,42,.12)`, padding: `${U(10)} 0`, fontSize: U(30) }}>
              <span>{name}</span><strong style={{ color: o.accent, whiteSpace: 'nowrap' }}>{price}</strong>
            </div>
          );
        })}
      </>);
      break;
    case 'llamada': {
      const digits = o.texto.replace(/[^\d+]/g, '');
      const tel = digits.replace(/\D/g, '').length >= 6 ? safeUrl(`tel:${digits}`) : null;
      body = (<>
        <h3 style={h(40)}>{o.titulo}</h3>
        <strong style={{ fontSize: U(44), color: o.accent }}>{o.texto}</strong>
        {tel && !edit ? <a href={tel} style={{ ...chip, alignSelf: 'flex-start' }}>Llamar</a> : <span style={{ ...chip, alignSelf: 'flex-start' }}>Llamar</span>}
      </>);
      break;
    }
    case 'marquesina':
      body = <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: U(34), fontWeight: 800, textAlign: 'center', letterSpacing: U(1) }}>{o.titulo}</div>;
      break;
    case 'caracteristica':
      body = (<>
        <span style={{ width: U(72), height: U(72), borderRadius: '50%', background: o.accent, display: 'grid', placeItems: 'center' }} aria-hidden="true">
          <svg viewBox="0 0 24 24" width={U(40)} height={U(40)}><path d={ICON_PATHS[BLOQUE_INFO[o.kind].icon]} fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <h3 style={h(40)}>{o.titulo}</h3><p style={sub}>{o.texto}</p>
      </>);
      break;
  }
  return <div style={box} onClick={go} onKeyDown={go ? (e) => {
    if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); go(); }
  } : undefined} role={go ? 'link' : undefined} tabIndex={go ? 0 : undefined}>{body}</div>;
}

/** Cuenta atrás hasta el final del día indicado (AAAA-MM-DD). En edición muestra los números sin avanzar. */
function Countdown({ target, edit, accent }: { target: string; edit: boolean; accent: string }) {
  const end = new Date(`${target.trim()}T23:59:59`).getTime();
  const valid = Number.isFinite(end);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (edit || !valid) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [edit, valid]);
  if (!valid) return <p style={{ margin: 0, fontSize: U(28) }}>Fecha no válida (usa AAAA-MM-DD)</p>;
  const left = Math.max(0, end - now);
  const parts: [string, number][] = [
    ['días', Math.floor(left / 86400000)],
    ['horas', Math.floor((left % 86400000) / 3600000)],
    ['min', Math.floor((left % 3600000) / 60000)],
    ['seg', Math.floor((left % 60000) / 1000)],
  ];
  return (
    <div style={{ display: 'flex', gap: U(12) }}>
      {parts.map(([label, n]) => (
        <div key={label} style={{ flex: 1, background: 'rgba(255,255,255,.12)', borderRadius: U(12), padding: `${U(12)} 0`, textAlign: 'center' }}>
          <strong style={{ display: 'block', fontSize: U(54), lineHeight: 1, color: accent }}>{String(n).padStart(2, '0')}</strong>
          <span style={{ fontSize: U(20), opacity: 0.8 }}>{label}</span>
        </div>
      ))}
    </div>
  );
}

function TextBlock({ o, editing, flow, onCommit }: { o: Extract<CatalogObj, { type: 'texto' }>; editing: boolean; flow: boolean; onCommit: (t: string) => void }) {
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    fontFamily: FONTS[o.font].css,
    fontSize: flow ? `max(15px, ${U(o.size)})` : U(o.size),
    fontWeight: o.bold ? 700 : 400,
    fontStyle: o.italic ? 'italic' : 'normal',
    color: o.color,
    textAlign: o.align as Align,
    lineHeight: 1.15,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    outline: 'none',
  };
  if (editing) {
    return (
      <div
        className="cx-editable"
        contentEditable
        suppressContentEditableWarning
        autoFocus
        style={{ ...style, pointerEvents: 'auto', cursor: 'text' }}
        onBlur={(e) => onCommit(e.currentTarget.innerText)}
        onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
          if (e.key === 'Escape') (e.currentTarget as HTMLDivElement).blur();
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {o.text}
      </div>
    );
  }
  return <div style={style}>{o.text}</div>;
}

/** Botón del menú hamburguesa en la página. Al tocarlo abre el panel (en la vista pública o en la vista previa). */
function MenuTrigger({ o, edit, menuOpen, props }: { o: MenuObj; edit: boolean; menuOpen: boolean; props: RenderProps }) {
  const [open, setOpen] = useState(false);
  const isOpen = edit ? menuOpen : open;
  const bars = o.style ?? 'lineas';
  const rotate = bars === 'lineas' ? 0 : isOpen ? 90 : 0;
  return (
    <>
      <button
        type="button"
        className="cx-burger"
        aria-label="Abrir menú"
        aria-expanded={isOpen}
        tabIndex={edit ? -1 : 0}
        onClick={edit ? undefined : () => setOpen((v) => !v)}
        style={{
          width: '100%',
          height: '100%',
          border: 0,
          padding: 0,
          background: o.bg,
          color: o.color,
          borderRadius: U(o.radius),
          display: 'grid',
          placeItems: 'center',
          cursor: edit ? 'move' : 'pointer',
          pointerEvents: edit ? 'none' : 'auto',
          boxShadow: '0 6px 18px rgba(15,23,42,.12)',
        }}
      >
        <svg viewBox="0 0 24 24" width="52%" height="52%" aria-hidden="true" focusable="false" style={{ transform: `rotate(${rotate}deg)`, transition: `transform ${o.ms ?? 320}ms ease` }}>
          {bars === 'puntos' || bars === 'cuadros' ? (
            bars === 'puntos' ? (
              <>
                <circle cx="12" cy="5" r="2" fill="currentColor" />
                <circle cx="12" cy="12" r="2" fill="currentColor" />
                <circle cx="12" cy="19" r="2" fill="currentColor" />
              </>
            ) : (
              <>
                <rect x="4" y="4" width="6" height="6" rx="1.5" fill="currentColor" />
                <rect x="14" y="4" width="6" height="6" rx="1.5" fill="currentColor" />
                <rect x="4" y="14" width="6" height="6" rx="1.5" fill="currentColor" />
                <rect x="14" y="14" width="6" height="6" rx="1.5" fill="currentColor" />
              </>
            )
          ) : (
            <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" style={{ transformOrigin: '12px 12px', transition: `transform ${o.ms ?? 320}ms ease` }}>
              <path d="M4 7h16" style={{ transform: isOpen ? 'translateY(5px) rotate(45deg)' : 'none', transformOrigin: '12px 7px', transformBox: 'view-box', transition: `transform ${o.ms ?? 320}ms ease` }} />
              <path d="M4 12h16" style={{ opacity: isOpen ? 0 : 1, transition: `opacity ${o.ms ?? 320}ms ease` }} />
              <path d="M4 17h16" style={{ transform: isOpen ? 'translateY(-5px) rotate(-45deg)' : 'none', transformOrigin: '12px 17px', transformBox: 'view-box', transition: `transform ${o.ms ?? 320}ms ease` }} />
            </g>
          )}
        </svg>
      </button>
      {/* En edición, el panel de vista previa lo dibuja CatalogRender dentro de la página (ver ahí). */}
      {!edit && <MenuPanel o={o} open={isOpen} portal onClose={() => setOpen(false)} props={props} />}
    </>
  );
}

/** Panel del menú: se desliza, aparece con fundido o con zoom, según la configuración. */
function MenuPanel({ o, open, portal, onClose, props }: { o: MenuObj; open: boolean; portal: boolean; onClose: () => void; props: RenderProps }) {
  const ms = o.ms ?? 320;
  const side = o.side ?? 'izquierda';
  const anim = o.anim ?? 'deslizar';
  // Posición del panel y punto de partida de la animación.
  const geo: CSSProperties = portal
    ? side === 'pantalla'
      ? { inset: 0 }
      : side === 'arriba'
        ? { top: 0, left: 0, right: 0, maxHeight: '80vh' }
        : { top: 0, bottom: 0, width: 'min(86vw, 380px)', [side === 'izquierda' ? 'left' : 'right']: 0 }
    : side === 'pantalla'
      ? { inset: 0 }
      : side === 'arriba'
        ? { top: 0, left: 0, right: 0 }
        : { top: 0, bottom: 0, width: '60%', [side === 'izquierda' ? 'left' : 'right']: 0 };
  const hidden: string =
    anim === 'desvanecer'
      ? 'none'
      : anim === 'zoom'
        ? 'scale(.92)'
        : side === 'izquierda'
          ? 'translateX(-104%)'
          : side === 'derecha'
            ? 'translateX(104%)'
            : side === 'arriba'
              ? 'translateY(-104%)'
              : 'translateY(16px)';
  const panelStyle: CSSProperties = {
    position: portal ? 'fixed' : 'absolute',
    ...geo,
    background: o.panelBg,
    color: o.panelColor,
    boxSizing: 'border-box',
    padding: portal ? '72px 28px 28px' : '44px 18px 18px',
    overflowY: 'auto',
    boxShadow: '0 20px 60px rgba(15,23,42,.25)',
    zIndex: 1000,
    transform: open ? 'none' : hidden,
    opacity: open ? 1 : 0,
    visibility: open ? 'visible' : 'hidden',
    transition: `transform ${ms}ms ease, opacity ${ms}ms ease, visibility 0s linear ${open ? 0 : ms}ms`,
    fontFamily: FONTS.sans.css,
  };
  const overlayStyle: CSSProperties = {
    position: portal ? 'fixed' : 'absolute',
    inset: 0,
    background: 'rgba(15,23,42,.42)',
    zIndex: 999,
    opacity: open ? 1 : 0,
    visibility: open ? 'visible' : 'hidden',
    transition: `opacity ${ms}ms ease, visibility 0s linear ${open ? 0 : ms}ms`,
  };

  // Escape cierra el panel en la vista pública.
  const onKey = portal
    ? (e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Escape') onClose();
      }
    : undefined;

  const node = (
    <>
      <div style={overlayStyle} onClick={portal ? onClose : undefined} aria-hidden="true" />
      <nav style={panelStyle} aria-label="Menú" aria-hidden={!open} onKeyDown={onKey} className="cx-menu-panel">
        {portal && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú"
            style={{ position: 'absolute', top: 16, right: 16, width: 44, height: 44, borderRadius: '50%', border: 0, background: 'rgba(15,23,42,.08)', color: 'inherit', fontSize: 26, cursor: 'pointer', lineHeight: 1 }}
          >
            ×
          </button>
        )}
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
          {o.links.length === 0 && <li style={{ opacity: 0.6, fontSize: 15 }}>Sin enlaces. Añádelos en Propiedades.</li>}
          {o.links.map((l: NavItem) => (
            <li key={l.id}>
              <button
                type="button"
                tabIndex={open && portal ? 0 : -1}
                onClick={portal ? () => { onClose(); openLink(l.link, props.goPage); } : undefined}
                style={{ width: '100%', textAlign: 'left', background: 'none', border: 0, borderBottom: '1px solid rgba(127,127,127,.2)', padding: '16px 6px', color: 'inherit', fontSize: 20, fontWeight: 600, cursor: portal ? 'pointer' : 'default', fontFamily: 'inherit' }}
              >
                {l.label || 'Enlace'}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
  if (!portal) return node;
  return createPortal(node, document.body);
}

function ProductOptions({ product, size, color, onSize, onColor, disabled }: {
  product: ProductoObj; size: string; color: string; onSize: (value: string) => void; onColor: (value: string) => void; disabled: boolean;
}) {
  if (!product.sizes?.length && !product.colors?.length) return null;
  return <div className="cx-product-options" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
    {!!product.sizes?.length && <label>Talla
      <select aria-label={`Talla de ${product.name}`} value={size} disabled={disabled} onChange={(e) => onSize(e.target.value)}>
        <option value="">Seleccionar talla</option>{product.sizes.map((v) => <option key={v} value={v}>{v}</option>)}
      </select></label>}
    {!!product.colors?.length && <label>Color
      <select aria-label={`Color de ${product.name}`} value={color} disabled={disabled} onChange={(e) => onColor(e.target.value)}>
        <option value="">Seleccionar color</option>{product.colors.map((v) => <option key={v} value={v}>{v}</option>)}
      </select></label>}
  </div>;
}

function ProductCard({ o, edit, onAdd, onOpen }: { o: ProductoObj; edit: boolean; onAdd?: (entry: { id: string; name: string; price: number; currency: string }) => void; onOpen?: () => void }) {
  const img = safeImage(o.image);
  const [size, setSize] = useState('');
  const [color, setColor] = useState('');
  const entry = productCartEntry(o, size, color);
  return (
    <article
      onClick={onOpen}
      style={{
        cursor: onOpen ? 'pointer' : undefined,
        width: '100%',
        height: '100%',
        background: o.bg,
        color: o.color,
        borderRadius: U(24),
        boxShadow: '0 8px 24px rgba(15,23,42,.10)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        border: `${U(1)} solid rgba(15,23,42,.08)`,
      }}
    >
      <div
        style={{
          flex: '1 1 auto',
          minHeight: 0,
          background: img ? undefined : `linear-gradient(135deg, ${o.accent}33, ${o.accent}aa)`,
          ...bgImage(o.image),
          position: 'relative',
        }}
      >{o.badge && <span className="cx-product-badge">{o.badge === 'nuevo' ? 'Nuevo' : 'Oferta'}</span>}</div>
      <div style={{ padding: U(28), display: 'flex', flexDirection: 'column', gap: U(8), flex: '0 0 auto', fontFamily: FONTS.sans.css }}>
        <h3 style={{ margin: 0, fontSize: U(40), lineHeight: 1.1, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.name || 'Producto'}</h3>
        {o.note && <p style={{ margin: 0, fontSize: U(26), opacity: 0.72, lineHeight: 1.25, overflow: 'hidden' }}>{o.note}</p>}
        <ProductOptions product={o} size={size} color={color} onSize={setSize} onColor={setColor} disabled={edit} />
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: U(12), marginTop: U(10) }}>
          <span className="cx-product-prices"><strong style={{ fontSize: U(38), color: o.accent, whiteSpace: 'nowrap' }}>{formatMoney(o.price, o.currency)}</strong>
            {typeof o.previousPrice === 'number' && o.previousPrice > o.price && <del className="cx-previous-price" aria-label={`Precio anterior: ${formatMoney(o.previousPrice, o.currency)}`}>{formatMoney(o.previousPrice, o.currency)}</del>}
          </span>
          {!edit && onAdd && (
            <button
              type="button"
              disabled={!entry}
              onClick={(e) => {
                e.stopPropagation();
                if (entry) onAdd(entry);
              }}
              style={{ background: o.accent, color: '#fff', border: 0, borderRadius: 999, padding: `${U(12)} ${U(26)}`, fontSize: U(26), fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}
            >
              Añadir
            </button>
          )}
          {edit && (
            <span style={{ background: o.accent, color: '#fff', borderRadius: 999, padding: `${U(12)} ${U(26)}`, fontSize: U(26), fontWeight: 700, whiteSpace: 'nowrap' }}>Añadir</span>
          )}
        </div>
      </div>
    </article>
  );
}

const SAMPLE_PRODUCT: ProductoObj = {
  id: 'ejemplo',
  type: 'producto',
  x: 0,
  y: 0,
  w: 0,
  h: 0,
  name: 'Producto de ejemplo',
  price: 1500,
  currency: 'CUP',
  note: 'Así se verá la ficha cuando el cliente toque un producto.',
  image: '',
  bg: '#ffffff',
  color: '#111827',
  accent: '#2563eb',
};

/** Galería accesible; controles de teclado y deslizamiento táctil, sin carga externa de scripts. */
function ProductGallery({ product, accent }: { product: ProductoObj; accent: string }) {
  const images = [product.image, ...(product.gallery ?? [])].map(safeImage).filter(Boolean);
  const [index, setIndex] = useState(0);
  const touchStart = useRef<number | null>(null);
  const active = Math.min(index, Math.max(0, images.length - 1));
  const setRelative = (delta: number) => setIndex((current) => Math.max(0, Math.min(images.length - 1, current + delta)));
  return <div className="cx-product-gallery" aria-label={`Galería de ${product.name}`}>
    <div className="cx-product-gallery-main" role="img" aria-label={`${product.name}, foto ${active + 1} de ${images.length}`}
      style={{ background: `linear-gradient(135deg, ${accent}33, ${accent}aa)`, ...bgImage(images[active]) }}
      onTouchStart={(event) => { touchStart.current = event.touches[0]?.clientX ?? null; }}
      onTouchEnd={(event) => { const x = event.changedTouches[0]?.clientX; if (touchStart.current !== null && x !== undefined && Math.abs(x - touchStart.current) > 40) setRelative(x < touchStart.current ? 1 : -1); touchStart.current = null; }} />
    <div className="cx-product-gallery-thumbs" role="group" aria-label="Fotos del producto">
      {images.map((src, i) => <button key={`${i}-${src.slice(-24)}`} type="button" aria-label={`Ver foto ${i + 1}`} aria-pressed={i === active} onClick={() => setIndex(i)}>
        <img src={src} alt="" loading="lazy" />
      </button>)}
    </div>
  </div>;
}

/** Ficha de producto: muestra el producto que tocó el cliente. En el editor enseña un ejemplo. */
function DetailView({
  o,
  edit,
  product,
  cart,
  goBack,
  shareUrl,
}: {
  o: DetalleObj;
  edit: boolean;
  product: ProductoObj | null;
  cart?: CartApi;
  goBack?: () => void;
  shareUrl?: string;
}) {
  const p = product ?? (edit ? SAMPLE_PRODUCT : null);
  const [size, setSize] = useState('');
  const [color, setColor] = useState('');
  const [shareStatus, setShareStatus] = useState('');
  const entry = p ? productCartEntry(p, size, color) : null;
  const img = p ? safeImage(p.image) : '';
  const linkStyle: CSSProperties = {
    background: 'rgba(127,127,127,.12)',
    border: 0,
    borderRadius: 999,
    padding: `${U(12)} ${U(26)}`,
    fontSize: U(26),
    fontWeight: 700,
    color: 'inherit',
    cursor: 'pointer',
    fontFamily: FONTS.sans.css,
  };
  return (
    <div style={{ width: '100%', height: '100%', background: o.bg, color: o.color, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', fontFamily: FONTS.sans.css }}>
      <div style={{ padding: `${U(28)} ${U(40)}`, display: 'flex', alignItems: 'center' }}>
        {!edit && goBack ? (
          <button type="button" onClick={goBack} style={linkStyle}>{o.backLabel}</button>
        ) : (
          <span style={{ ...linkStyle, cursor: 'default' }}>{o.backLabel}</span>
        )}
      </div>
      {p ? (
        <div className="cx-detalle" style={{ flex: '1 1 auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: U(40), padding: `0 ${U(40)} ${U(40)}`, minHeight: 0 }}>
          {p.gallery?.length ? <ProductGallery key={p.id} product={p} accent={o.accent} /> : <div
            role="img"
            aria-label={p.name}
            style={{ minHeight: 0, borderRadius: U(28), background: img ? undefined : `linear-gradient(135deg, ${o.accent}33, ${o.accent}aa)`, ...bgImage(p.image) }}
          />}
          <div style={{ display: 'flex', flexDirection: 'column', gap: U(22), justifyContent: 'center', minWidth: 0 }}>
            {p.badge && <span className="cx-product-badge cx-product-badge--detail">{p.badge === 'nuevo' ? 'Nuevo' : 'Oferta'}</span>}
            <h2 style={{ margin: 0, fontSize: U(72), lineHeight: 1.05, overflowWrap: 'anywhere' }}>{p.name || 'Producto'}</h2>
            <strong style={{ fontSize: U(60), color: o.accent }}>{formatMoney(p.price, p.currency)}</strong>
            {typeof p.previousPrice === 'number' && p.previousPrice > p.price && <del className="cx-previous-price" aria-label={`Precio anterior: ${formatMoney(p.previousPrice, p.currency)}`}>{formatMoney(p.previousPrice, p.currency)}</del>}
            {p.note && <p style={{ margin: 0, fontSize: U(30), opacity: 0.78, lineHeight: 1.4 }}>{p.note}</p>}
            {!edit && shareUrl && <div className="cx-share-product">
              <button type="button" onClick={async () => {
                if (navigator.share) {
                  try { await navigator.share({ title: p.name || 'Producto', url: shareUrl }); setShareStatus(''); return; }
                  catch (error) { if (error instanceof Error && error.name === 'AbortError') return; }
                }
                try { await navigator.clipboard.writeText(shareUrl); setShareStatus('Enlace copiado.'); }
                catch { setShareStatus('Selecciona y copia el enlace.'); }
              }}>Compartir producto</button>
              <label>Enlace del producto<input readOnly value={shareUrl} onFocus={(e) => e.currentTarget.select()} /></label>
              <span role="status" aria-live="polite">{shareStatus}</span>
            </div>}
            <ProductOptions product={p} size={size} color={color} onSize={setSize} onColor={setColor} disabled={edit} />
            {!edit && cart ? (
              <button
                type="button"
                disabled={!entry}
                onClick={() => { if (entry) cart.add(entry); }}
                style={{ ...linkStyle, background: o.accent, color: '#fff', alignSelf: 'flex-start', padding: `${U(20)} ${U(40)}`, fontSize: U(32) }}
              >
                {o.buttonLabel}
              </button>
            ) : (
              <span style={{ ...linkStyle, background: o.accent, color: '#fff', alignSelf: 'flex-start', padding: `${U(20)} ${U(40)}`, fontSize: U(32), cursor: 'default' }}>{o.buttonLabel}</span>
            )}
          </div>
        </div>
      ) : (
        <div style={{ flex: '1 1 auto', display: 'grid', placeItems: 'center', padding: U(40), textAlign: 'center', fontSize: U(36), opacity: 0.7 }}>
          Toca un producto para ver su ficha.
        </div>
      )}
    </div>
  );
}

