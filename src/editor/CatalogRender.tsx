// Renderiza una página del catálogo. Lo usan el editor (modo «edit») y la página pública (modo «view»).
// Todo se dibuja en unidades de diseño (1200 de ancho) y se escala con el contenedor (cqw).
// En móvil, la vista pública pasa a columna (clase cx-flow) para que el texto se lea.
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode, Ref } from 'react';
import {
  FONTS,
  formatMoney,
  pageHeight,
  safeImage,
  safeUrl,
  type CatalogObj,
  type Handle,
  type Link,
  type Page,
  type ProductoObj,
  type Align,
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
  selectedId?: string | null;
  editingId?: string | null;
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

function bgImage(src: string): CSSProperties {
  const s = safeImage(src);
  return s ? { backgroundImage: `url("${s}")`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' } : {};
}

export function CatalogRender(p: RenderProps) {
  const { page, mode, flow = false } = p;
  const edit = mode === 'edit';
  const selected = p.selectedId ? page.objects.find((o) => o.id === p.selectedId) : undefined;
  // En móvil (vista pública) el fondo va primero y el resto sigue el orden de arriba abajo.
  const ordered = flow
    ? [...page.objects].sort((a, b) => (a.type === 'fondo' ? -1 : b.type === 'fondo' ? 1 : a.y - b.y || a.x - b.x))
    : page.objects;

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
      >
        {ordered.map((o, i) => (
          <ObjectView
            key={o.id}
            o={o}
            z={i + 1}
            edit={edit}
            flow={flow}
            selected={o.id === p.selectedId}
            editing={o.id === p.editingId}
            props={p}
          />
        ))}
        {edit && selected && <Selection o={selected} onHandle={p.onHandlePointerDown} />}
      </div>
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

function ObjectView({
  o,
  z,
  edit,
  flow,
  selected,
  editing,
  props,
}: {
  o: CatalogObj;
  z: number;
  edit: boolean;
  flow: boolean;
  selected: boolean;
  editing: boolean;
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
  const ratio: CSSProperties = flow && (o.type === 'imagen' || o.type === 'forma') ? { aspectRatio: `${o.w} / ${o.h}` } : {};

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
    case 'boton':
      content = (
        <button
          type="button"
          tabIndex={edit ? -1 : 0}
          onClick={edit ? undefined : () => openLink(o.link, props.goPage)}
          className="cx-btn"
          style={{
            ...pe,
            width: '100%',
            height: '100%',
            background: o.bg,
            color: o.color,
            borderRadius: U(o.radius),
            fontSize: U(o.size),
            fontFamily: FONTS.sans.css,
            fontWeight: 700,
            cursor: edit ? 'move' : 'pointer',
            padding: `0 ${U(24)}`,
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
          }}
        >
          {o.label || 'Botón'}
        </button>
      );
      break;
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
    case 'forma':
      content = <div style={{ width: '100%', height: '100%', background: o.fill, borderRadius: U(o.radius) }} />;
      break;
    case 'producto':
      content = <ProductCard o={o} edit={edit} onAdd={props.cart && !edit ? () => props.cart?.add({ id: o.id, name: o.name, price: o.price, currency: o.currency }) : undefined} />;
      break;
    case 'carrito':
      content = (
        <button
          type="button"
          aria-label={edit ? 'Carrito' : `Carrito, ${props.cart?.count ?? 0} artículos`}
          tabIndex={edit ? -1 : 0}
          onClick={edit ? undefined : () => props.cart?.open()}
          style={{ ...pe, width: '100%', height: '100%', borderRadius: '50%', border: 0, background: o.bg, color: o.color, display: 'grid', placeItems: 'center', cursor: edit ? 'move' : 'pointer', boxShadow: '0 10px 30px rgba(15,23,42,.25)', position: 'relative', padding: 0 }}
        >
          <svg width="46%" height="46%" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M3 4h2l2.2 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 8H7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="9.5" cy="19" r="1.4" fill="currentColor" />
            <circle cx="17" cy="19" r="1.4" fill="currentColor" />
          </svg>
          {!edit && (props.cart?.count ?? 0) > 0 && (
            <span className="cx-badge">{props.cart?.count}</span>
          )}
        </button>
      );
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

function ProductCard({ o, edit, onAdd }: { o: ProductoObj; edit: boolean; onAdd?: () => void }) {
  const img = safeImage(o.image);
  return (
    <article
      style={{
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
              onClick={onAdd}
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
