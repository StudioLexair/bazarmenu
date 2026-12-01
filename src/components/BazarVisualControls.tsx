import { useEffect, useId, useRef, useState } from 'react';
import { BAZAR_COUNTRIES } from '../lib/bazar';
import { BazarIcon as Icon } from './BazarIcon';

export function CountryFlagIcon({ code, size = 20 }: { code: string; size?: number }) {
  const cid = useId();
  const c = (code || 'INT').toUpperCase();

  const renderGraphic = () => {
    switch (c) {
      case 'CU':
        return (
          <>
            <rect width="28" height="28" fill="#002a8f" />
            <rect y="5.6" width="28" height="5.6" fill="#ffffff" />
            <rect y="16.8" width="28" height="5.6" fill="#ffffff" />
            <polygon points="0,0 16,14 0,28" fill="#cf142b" />
            <polygon points="5.5,10 6.7,13.1 10,13.1 7.3,15 8.3,18.2 5.5,16.2 2.7,18.2 3.7,15 1,13.1 4.3,13.1" fill="#ffffff" />
          </>
        );
      case 'ES':
        return (
          <>
            <rect width="28" height="28" fill="#c60b1e" />
            <rect y="7" width="28" height="14" fill="#ffc400" />
            <circle cx="9.5" cy="14" r="2.6" fill="#c60b1e" />
          </>
        );
      case 'US':
        return (
          <>
            <rect width="28" height="28" fill="#ffffff" />
            <rect y="0" width="28" height="4" fill="#b22234" />
            <rect y="8" width="28" height="4" fill="#b22234" />
            <rect y="16" width="28" height="4" fill="#b22234" />
            <rect y="24" width="28" height="4" fill="#b22234" />
            <rect width="14" height="15" fill="#3c3b6e" />
            <circle cx="4.5" cy="4.5" r="1.1" fill="#fff" />
            <circle cx="9.5" cy="4.5" r="1.1" fill="#fff" />
            <circle cx="7" cy="7.5" r="1.1" fill="#fff" />
            <circle cx="4.5" cy="10.5" r="1.1" fill="#fff" />
            <circle cx="9.5" cy="10.5" r="1.1" fill="#fff" />
          </>
        );
      case 'MX':
        return (
          <>
            <rect width="9.3" height="28" fill="#006847" />
            <rect x="9.3" width="9.4" height="28" fill="#ffffff" />
            <rect x="18.7" width="9.3" height="28" fill="#ce1126" />
            <circle cx="14" cy="14" r="3" fill="#8b5a2b" />
          </>
        );
      case 'PA':
        return (
          <>
            <rect width="14" height="14" fill="#ffffff" />
            <rect x="14" width="14" height="14" fill="#d21034" />
            <rect y="14" width="14" height="14" fill="#005293" />
            <rect x="14" y="14" width="14" height="14" fill="#ffffff" />
            <circle cx="7" cy="7" r="2.4" fill="#005293" />
            <circle cx="21" cy="21" r="2.4" fill="#d21034" />
          </>
        );
      case 'CO':
        return (
          <>
            <rect width="28" height="14" fill="#fcd116" />
            <rect y="14" width="28" height="7" fill="#003893" />
            <rect y="21" width="28" height="7" fill="#ce1126" />
          </>
        );
      case 'DO':
        return (
          <>
            <rect width="28" height="28" fill="#ffffff" />
            <rect width="11.5" height="11.5" fill="#002d62" />
            <rect x="16.5" width="11.5" height="11.5" fill="#ce1126" />
            <rect y="16.5" width="11.5" height="11.5" fill="#ce1126" />
            <rect x="16.5" y="16.5" width="11.5" height="11.5" fill="#002d62" />
            <circle cx="14" cy="14" r="2" fill="#006600" />
          </>
        );
      case 'VE':
        return (
          <>
            <rect width="28" height="9.4" fill="#ffcc00" />
            <rect y="9.4" width="28" height="9.4" fill="#00247d" />
            <rect y="18.8" width="28" height="9.2" fill="#cf142b" />
            <circle cx="11" cy="14" r="1.2" fill="#fff" />
            <circle cx="14" cy="13" r="1.2" fill="#fff" />
            <circle cx="17" cy="14" r="1.2" fill="#fff" />
          </>
        );
      case 'CA':
        return (
          <>
            <rect width="7" height="28" fill="#d80621" />
            <rect x="7" width="14" height="28" fill="#ffffff" />
            <rect x="21" width="7" height="28" fill="#d80621" />
            <polygon points="14,7 16,13 20,12 17,16 18,20 14,18 10,20 11,16 8,12 12,13" fill="#d80621" />
          </>
        );
      case 'BR':
        return (
          <>
            <rect width="28" height="28" fill="#009c3b" />
            <polygon points="14,3 25,14 14,25 3,14" fill="#ffdf00" />
            <circle cx="14" cy="14" r="4.6" fill="#002776" />
          </>
        );
      case 'AR':
        return (
          <>
            <rect width="28" height="9.3" fill="#74acdf" />
            <rect y="9.3" width="28" height="9.4" fill="#ffffff" />
            <rect y="18.7" width="28" height="9.3" fill="#74acdf" />
            <circle cx="14" cy="14" r="3" fill="#f6b40e" />
          </>
        );
      case 'CL':
        return (
          <>
            <rect width="14" height="14" fill="#0039a6" />
            <rect x="14" width="14" height="14" fill="#ffffff" />
            <rect y="14" width="28" height="14" fill="#d52b1e" />
            <circle cx="7" cy="7" r="2.5" fill="#ffffff" />
          </>
        );
      case 'PE':
        return (
          <>
            <rect width="9.3" height="28" fill="#d91023" />
            <rect x="9.3" width="9.4" height="28" fill="#ffffff" />
            <rect x="18.7" width="9.3" height="28" fill="#d91023" />
          </>
        );
      case 'CR':
        return (
          <>
            <rect width="28" height="28" fill="#002b7f" />
            <rect y="4.5" width="28" height="19" fill="#ffffff" />
            <rect y="9" width="28" height="10" fill="#ce1126" />
          </>
        );
      case 'UY':
        return (
          <>
            <rect width="28" height="28" fill="#ffffff" />
            <rect y="4" width="28" height="3.2" fill="#0038a8" />
            <rect y="10.5" width="28" height="3.2" fill="#0038a8" />
            <rect y="17" width="28" height="3.2" fill="#0038a8" />
            <rect y="23.5" width="28" height="3.2" fill="#0038a8" />
            <rect width="12" height="12" fill="#ffffff" />
            <circle cx="6" cy="6" r="3.4" fill="#fcd116" />
          </>
        );
      case 'GB':
        return (
          <>
            <rect width="28" height="28" fill="#012169" />
            <path d="M0,0 L28,28 M28,0 L0,28" stroke="#ffffff" strokeWidth="5" />
            <path d="M0,0 L28,28 M28,0 L0,28" stroke="#c8102e" strokeWidth="2.5" />
            <path d="M14,0 V28 M0,14 H28" stroke="#ffffff" strokeWidth="7" />
            <path d="M14,0 V28 M0,14 H28" stroke="#c8102e" strokeWidth="4" />
          </>
        );
      case 'EU':
        return (
          <>
            <rect width="28" height="28" fill="#003399" />
            <circle cx="14" cy="6" r="1.2" fill="#ffcc00" />
            <circle cx="19.6" cy="8.4" r="1.2" fill="#ffcc00" />
            <circle cx="22" cy="14" r="1.2" fill="#ffcc00" />
            <circle cx="19.6" cy="19.6" r="1.2" fill="#ffcc00" />
            <circle cx="14" cy="22" r="1.2" fill="#ffcc00" />
            <circle cx="8.4" cy="19.6" r="1.2" fill="#ffcc00" />
            <circle cx="6" cy="14" r="1.2" fill="#ffcc00" />
            <circle cx="8.4" cy="8.4" r="1.2" fill="#ffcc00" />
          </>
        );
      case 'RU':
        return (
          <>
            <rect width="28" height="9.4" fill="#ffffff" />
            <rect y="9.4" width="28" height="9.4" fill="#0039a6" />
            <rect y="18.8" width="28" height="9.2" fill="#d52b1e" />
          </>
        );
      case 'GY':
        return (
          <>
            <rect width="28" height="28" fill="#009e49" />
            <polygon points="0,0 28,14 0,28" fill="#fcd116" />
            <polygon points="0,2 14,14 0,26" fill="#ce1126" />
          </>
        );
      default:
        return (
          <>
            <rect width="28" height="28" fill="#0284c7" />
            <circle cx="14" cy="14" r="8" fill="none" stroke="#ffffff" strokeWidth="1.6" />
            <ellipse cx="14" cy="14" rx="4" ry="8" fill="none" stroke="#ffffff" strokeWidth="1.3" />
            <line x1="6" y1="14" x2="22" y2="14" stroke="#ffffff" strokeWidth="1.3" />
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      aria-hidden="true"
      className="bazar-flag-svg"
    >
      <defs>
        <clipPath id={cid}>
          <circle cx="14" cy="14" r="13.2" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${cid})`}>{renderGraphic()}</g>
      <circle cx="14" cy="14" r="13.2" fill="none" stroke="rgba(15,23,42,0.14)" strokeWidth="1" />
    </svg>
  );
}

export function CurrencyBadgeIcon({ code, size = 26 }: { code: string; size?: number }) {
  const c = (code || 'CUP').trim().toUpperCase();

  if (c === 'USDT') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="bazar-flag-svg">
        <circle cx="14" cy="14" r="13.5" fill="#26a17b" />
        <path d="M8 8h12v2.6h-4.5v2.4c3 .2 5.2.9 5.2 1.8 0 1-2.5 1.8-6.7 1.8s-6.7-.8-6.7-1.8c0-.9 2.2-1.6 5.2-1.8v-2.4H8V8Zm6 7.8c3.3 0 5.5-.5 5.5-1s-2.2-1-5.5-1-5.5.5-5.5 1 2.2 1 5.5 1Z" fill="#fff" />
        <rect x="12.5" y="16.4" width="3" height="5" fill="#fff" />
      </svg>
    );
  }

  if (c === 'ZELLE') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="bazar-flag-svg">
        <circle cx="14" cy="14" r="13.5" fill="#6d1ed4" />
        <path d="M9 8h10v2.4l-6.6 7.2H19V20H9v-2.4l6.6-7.2H9V8Z" fill="#fff" />
      </svg>
    );
  }

  if (c === 'BTC') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="bazar-flag-svg">
        <circle cx="14" cy="14" r="13.5" fill="#f7931a" />
        <text x="14" y="19" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="800">₿</text>
      </svg>
    );
  }

  if (c === 'CUPT') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="bazar-flag-svg">
        <circle cx="14" cy="14" r="13.5" fill="#0284c7" />
        <rect x="6" y="8.5" width="16" height="11" rx="2.5" fill="#fff" />
        <rect x="6" y="11.5" width="16" height="2.4" fill="#0369a1" />
        <circle cx="18.5" cy="16.8" r="1.4" fill="#0ea5e9" />
      </svg>
    );
  }

  if (c === 'MLC') {
    return (
      <span className="bazar-cur-mlc-wrap" style={{ width: size, height: size }}>
        <CountryFlagIcon code="CU" size={size} />
        <span className="bazar-cur-mlc-dot">$</span>
      </span>
    );
  }

  const flagMap: Record<string, string> = {
    CUP: 'CU',
    USD: 'US',
    EUR: 'EU',
    CAD: 'CA',
    MXN: 'MX',
    GBP: 'GB',
    COP: 'CO',
    BRL: 'BR',
    VEF: 'VE',
    CRC: 'CR',
    UYU: 'UY',
    GYD: 'GY',
    RUB: 'RU',
  };

  if (flagMap[c]) {
    return <CountryFlagIcon code={flagMap[c]} size={size} />;
  }

  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="bazar-flag-svg">
      <circle cx="14" cy="14" r="13.5" fill="#0ea5e9" />
      <text x="14" y="17.5" textAnchor="middle" fill="#fff" fontSize="9.5" fontWeight="800">
        {c.slice(0, 3)}
      </text>
    </svg>
  );
}

export function CountryFlagSelect({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string;
  onChange: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const current = BAZAR_COUNTRIES.find((c) => c.name === value) ?? BAZAR_COUNTRIES[0];

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  return (
    <div ref={rootRef} className="bazar-custom-select">
      <button
        id={id}
        type="button"
        className="bazar-custom-select__btn"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="bazar-custom-select__val">
          <CountryFlagIcon code={current.code} size={20} />
          <span>{current.name}</span>
          <small>{current.dial}</small>
        </span>
        <Icon name="chevronDown" size={16} />
      </button>

      {open && (
        <div className="bazar-custom-select__menu" role="listbox">
          {BAZAR_COUNTRIES.map((c) => {
            const active = c.name === current.name;
            return (
              <button
                key={c.name}
                type="button"
                role="option"
                aria-selected={active}
                className={`bazar-custom-select__opt ${active ? 'is-active' : ''}`}
                onClick={() => {
                  onChange(c.name);
                  setOpen(false);
                }}
              >
                <CountryFlagIcon code={c.code} size={20} />
                <span>{c.name}</span>
                <small>{c.dial}</small>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CategoryIconSelect({
  id,
  value,
  categories,
  onChange,
}: {
  id?: string;
  value: string;
  categories: readonly { id: string; label: string; icon: string }[];
  onChange: (catId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const current = categories.find((c) => c.id === value) ?? categories[0];

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const filtered = categories.filter((c) => {
    const q = search.trim().toLowerCase();
    return !q || c.label.toLowerCase().includes(q);
  });

  return (
    <div ref={rootRef} className="bazar-custom-select">
      <button
        id={id}
        type="button"
        className="bazar-custom-select__btn"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="bazar-custom-select__val">
          <span className="bazar-cat-badge-ico">
            <Icon name={current?.icon || 'store'} size={15} />
          </span>
          <span>{current?.label || 'Tienda general'}</span>
        </span>
        <Icon name="chevronDown" size={16} />
      </button>

      {open && (
        <div className="bazar-custom-select__menu bazar-custom-select__menu--cats" role="listbox">
          <div className="bazar-custom-select__search">
            <Icon name="search" size={14} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar tipo de negocio..."
              autoFocus
            />
          </div>
          <div className="bazar-custom-select__scroll">
            {filtered.map((c) => {
              const active = c.id === current?.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`bazar-custom-select__opt ${active ? 'is-active' : ''}`}
                  onClick={() => {
                    onChange(c.id);
                    setOpen(false);
                    setSearch('');
                  }}
                >
                  <span className="bazar-cat-badge-ico">
                    <Icon name={c.icon} size={15} />
                  </span>
                  <span>{c.label}</span>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="bazar-custom-select__empty">Sin coincidencias</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Moneda oficial BAZR (Permanencia y visibilidad · 100 BAZR/día) */
export function BazrTokenIcon({ size = 24 }: { size?: number }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="bazar-token-svg">
      <defs>
        <linearGradient id={`bazr-g-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill={`url(#bazr-g-${id})`} />
      <circle cx="16" cy="16" r="12.2" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
      <path
        d="M16 6.8 L23.5 11.2 V16.4 C23.5 20.8 20.3 24.3 16 25.5 C11.7 24.3 8.5 20.8 8.5 16.4 V11.2 Z"
        fill="rgba(255,255,255,0.16)"
        stroke="#ffffff"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M13.2 12.2 H17 C18.4 12.2 19.3 13 19.3 14.1 C19.3 15 18.7 15.6 17.8 15.9 C18.9 16.2 19.6 17 19.6 18.1 C19.6 19.4 18.6 20.3 17 20.3 H13.2 Z M14.8 15.4 H16.8 C17.5 15.4 17.8 15 17.8 14.4 C17.8 13.9 17.5 13.5 16.8 13.5 H14.8 Z M14.8 19 H17 C17.7 19 18.1 18.6 18.1 17.9 C18.1 17.3 17.7 16.8 17 16.8 H14.8 Z"
        fill="#ffffff"
      />
    </svg>
  );
}

/** Moneda oficial BAZ (Herramientas, edición y Modo Agente · 1 BAZR = 10 BAZ) */
export function BazTokenIcon({ size = 24 }: { size?: number }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="bazar-token-svg">
      <defs>
        <linearGradient id={`baz-g-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#5b21b6" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill={`url(#baz-g-${id})`} />
      <circle cx="16" cy="16" r="12.2" fill="none" stroke="rgba(251,191,36,0.62)" strokeWidth="1.2" />
      <polygon
        points="17.2,7.2 10.6,17.2 15.6,17.2 14.4,24.8 21.6,14.4 16.4,14.4"
        fill="#fde047"
        stroke="#ffffff"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

