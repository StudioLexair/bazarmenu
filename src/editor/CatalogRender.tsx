// Renderiza una página del catálogo. Lo usan el editor (modo «edit») y la página pública (modo «view»).
// Todo se dibuja en unidades de diseño (1200 de ancho) y se escala con el contenedor (cqw).
// El carrito y el panel del menú hamburguesa se montan en <body> (portal) para quedar fijos en la ventana,
// aunque la página tenga scroll. En móvil (vista pública) la página pasa a columna (clase cx-flow).
import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import {
  FONTS,
  ICON_PATHS,
  formatMoney,
  pageHeight,
  safeImage,
  safeUrl,
  type BtnAction,
  type CatalogObj,
  type Corner,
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
  pageRef?: Ref<HTMLDivElement>;
  cart?: CartApi;
  /** Lleva a otra página del catálogo (vista pública). */
  goPage?: (pageId: string) => void;
  homeId?: string;
  /** Producto que muestra la ficha de producto (detalle). */
  product?: ProductoObj | null;
  /** Abre la ficha de un producto al tocar su tarjeta. */
  onOpenProduct?: (id: string) => void;
  /** Vuelve a la escena desde la que se abrió la ficha. */
  goBack?: () => void;
  /** Número de WhatsApp del negocio, para el botón «Pedir por WhatsApp». */
  whatsapp?: string;
  selectedId?: string | null;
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
  const edit = mode === 'edit';
  const selected = p.selectedId ? page.objects.find((o) => o.id === p.selectedId) : undefined;
  // En móvil (vista pública) el fondo va primero y el resto sigue el orden de arriba abajo.
  const ordered = flow
    ? [...page.objects].sort((a, b) => (a.type === 'fondo' ? -1 : b.type === 'fondo' ? 1 : a.y - b.y || a.x - b.x))
    : page.objects;
  // En la vista pública el carrito es fijo en la ventana: se monta aparte, en <body>.
  const floating = ordered.filter((o): o is CarritoObj => o.type === 'carrito' && !edit);
  const inPage = ordered.filter((o) => !(o.type === 'carrito' && !edit));

  return (
    <div className="cx-stage">
      <div
        ref={p.pageRef}
        className={`cx-page${flow ? ' cx-flow' : ''}`}
        style={{ background: page.bg, height: flow ? undefined : U(pageHeight(page)) }}
        onPointerDown={p.onPagePointerDown}
        onDragOver={p.onPageDragOver}
        onDrop={p.onPageDrop}
        data-mode={mode}
        data-anim={mode === 'view' ? page.transition ?? 'fundido' : 'ninguna'}
      >
        {edit && p.grid && <div className="cx-grid" aria-hidden="true" />}
        {inPage.map((o, i) => (
          <ObjectView
            key={o.id}
            o={o}
            z={i + 1}
            edit={edit}
            flow={flow}
            selected={o.id === p.selectedId}
            editing={o.id === p.editingId}
            menuOpen={edit && p.menuOpenId === o.id}
            props={p}
          />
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
  selected,
  editing,
  menuOpen,
  props,
}: {
  o: CatalogObj;
  z: number;
  edit: boolean;
  flow: boolean;
  selected: boolean;
  editing: boolean;
  menuOpen: boolean;
  props: RenderProps;
}) {
  const base: CSSProperties = {
    left: U(o.x),
    top: U(o.y),
    width: U(o.w),
    height: U(o.h),
    zIndex: z,
  };
  const cls = `cx-o cx-o--${o.type}${selected ? ' is-sel' : ''}${flow ? ' cx-o--flow' : ''}`;
  const pe: CSSProperties = edit ? { pointerEvents: 'none' } : {};
  // En móvil el tamaño sigue al contenido: se pasa el alto de referencia como proporción.
  const ratio: CSSProperties = flow && ['imagen', 'forma', 'icono', 'emoji', 'hamburguesa'].includes(o.type) ? { aspectRatio: `${o.w} / ${o.h}` } : {};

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
    case 'producto':
      content = (
        <ProductCard
          o={o}
          edit={edit}
          onAdd={props.cart && !edit ? () => props.cart?.add({ id: o.id, name: o.name, price: o.price, currency: o.currency }) : undefined}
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
      content = <DetailView o={o} edit={edit} product={props.product ?? null} cart={props.cart} goBack={props.goBack} />;
      break;
    case 'hamburguesa':
      content = <MenuTrigger o={o} edit={edit} menuOpen={menuOpen} props={props} />;
      break;
  }

  return (
    <div className={cls} style={{ ...base, ...ratio }} {...wrapProps}>
      {content}
    </div>
  );
}

function TextBlock({ o, editing, onCommit }: { o: Extract<CatalogObj, { type: 'texto' }>; editing: boolean; onCommit: (t: string) => void }) {
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    fontFamily: FONTS[o.font].css,
    fontSize: U(o.size),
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

function ProductCard({ o, edit, onAdd, onOpen }: { o: ProductoObj; edit: boolean; onAdd?: () => void; onOpen?: () => void }) {
  const img = safeImage(o.image);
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
        }}
        aria-hidden="true"
      />
      <div style={{ padding: U(28), display: 'flex', flexDirection: 'column', gap: U(8), flex: '0 0 auto', fontFamily: FONTS.sans.css }}>
        <h3 style={{ margin: 0, fontSize: U(40), lineHeight: 1.1, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.name || 'Producto'}</h3>
        {o.note && <p style={{ margin: 0, fontSize: U(26), opacity: 0.72, lineHeight: 1.25, overflow: 'hidden' }}>{o.note}</p>}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: U(12), marginTop: U(10) }}>
          <strong style={{ fontSize: U(38), color: o.accent, whiteSpace: 'nowrap' }}>{formatMoney(o.price, o.currency)}</strong>
          {!edit && onAdd && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAdd();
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

/** Ficha de producto: muestra el producto que tocó el cliente. En el editor enseña un ejemplo. */
function DetailView({
  o,
  edit,
  product,
  cart,
  goBack,
}: {
  o: DetalleObj;
  edit: boolean;
  product: ProductoObj | null;
  cart?: CartApi;
  goBack?: () => void;
}) {
  const p = product ?? (edit ? SAMPLE_PRODUCT : null);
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
          <div
            role="img"
            aria-label={p.name}
            style={{ minHeight: 0, borderRadius: U(28), background: img ? undefined : `linear-gradient(135deg, ${o.accent}33, ${o.accent}aa)`, ...bgImage(p.image) }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: U(22), justifyContent: 'center', minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: U(72), lineHeight: 1.05, overflowWrap: 'anywhere' }}>{p.name || 'Producto'}</h2>
            <strong style={{ fontSize: U(60), color: o.accent }}>{formatMoney(p.price, p.currency)}</strong>
            {p.note && <p style={{ margin: 0, fontSize: U(30), opacity: 0.78, lineHeight: 1.4 }}>{p.note}</p>}
            {!edit && cart ? (
              <button
                type="button"
                onClick={() => cart.add({ id: p.id, name: p.name, price: p.price, currency: p.currency })}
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

