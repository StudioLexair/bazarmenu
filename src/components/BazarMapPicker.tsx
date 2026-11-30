import { useState, type MouseEvent } from 'react';
import { CUBA_PROVINCE_COORDS } from '../lib/bazar';
import { Icon } from './Icon';

// Selector geográfico interactivo autónomo (sin dependencia de mapas externos bloqueados o lentos):
// Cuba abarca aprox. lat [19.8, 23.3] y lng [-84.95, -74.12].
const LAT_MIN = 19.75;
const LAT_MAX = 23.35;
const LNG_MIN = -85.05;
const LNG_MAX = -74.05;

function toPercent(lat: number, lng: number) {
  const x = ((lng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * 100;
  const y = ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * 100;
  return {
    x: Math.min(98, Math.max(2, x)),
    y: Math.min(96, Math.max(4, y)),
  };
}

function fromPercent(xPct: number, yPct: number) {
  const lng = LNG_MIN + (xPct / 100) * (LNG_MAX - LNG_MIN);
  const lat = LAT_MAX - (yPct / 100) * (LAT_MAX - LAT_MIN);
  return {
    lat: Number(lat.toFixed(5)),
    lng: Number(lng.toFixed(5)),
  };
}

export function BazarMapPicker({
  lat,
  lng,
  province,
  onChange,
}: {
  lat: number;
  lng: number;
  province: string;
  onChange: (coords: { lat: number; lng: number }) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [gpsError, setGpsError] = useState('');

  const pin = toPercent(lat, lng);

  const handleMapClick = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    onChange(fromPercent(xPct, yPct));
  };

  const centerProvince = () => {
    const coords = CUBA_PROVINCE_COORDS[province] ?? CUBA_PROVINCE_COORDS['Villa Clara'];
    onChange({ lat: coords[0], lng: coords[1] });
  };

  const useBrowserGps = () => {
    setGpsError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Tu navegador no admite geolocalización.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
      },
      () => setGpsError('No se pudo obtener la ubicación GPS. Toca directamente sobre el mapa.'),
      { timeout: 6000 },
    );
  };

  return (
    <div className="bazar-map-box">
      <div className="bazar-map-toolbar">
        <span className="bazar-map-hint">Toca cualquier punto del mapa para fijar la posición exacta de tu negocio</span>
        <div className="bazar-map-btns">
          <button type="button" className="btn btn--ghost btn--small" onClick={centerProvince}>
            Centrar en {province || 'Cuba'}
          </button>
          <button type="button" className="btn btn--ghost btn--small" onClick={useBrowserGps}>
            <Icon name="pin" size={14} /> Usar mi GPS
          </button>
        </div>
      </div>

      <div
        className="bazar-map-stage"
        role="button"
        tabIndex={0}
        aria-label="Mapa para seleccionar ubicación del negocio"
        onClick={handleMapClick}
      >
        <div className="bazar-map-zoom-controls" onClick={(e) => e.stopPropagation()}>
          <button type="button" aria-label="Acercar" onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}>+</button>
          <button type="button" aria-label="Alejar" onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}>-</button>
        </div>

        <svg
          viewBox="0 0 800 300"
          className="bazar-map-svg"
          style={{ transform: `scale(${zoom})`, transformOrigin: `${pin.x}% ${pin.y}%` }}
          aria-hidden="true"
        >
          <defs>
            <pattern id="bzMapGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#bae6fd" strokeWidth="0.7" opacity="0.55" />
            </pattern>
          </defs>
          <rect width="800" height="300" fill="#e0f2fe" />
          <rect width="800" height="300" fill="url(#bzMapGrid)" />
          {/* Silueta simplificada del archipiélago cubano */}
          <path
            d="M42 128 C68 106, 118 82, 178 72 C228 62, 266 56, 308 62 C354 70, 396 86, 444 106 C495 126, 548 148, 608 178 C646 198, 692 206, 738 202 C754 200, 766 212, 754 226 C722 246, 668 250, 622 244 C578 238, 538 220, 496 202 C448 182, 396 154, 344 140 C292 124, 240 120, 186 126 C138 130, 96 146, 56 150 C38 152, 32 138, 42 128 Z"
            fill="#ffffff"
            stroke="#7dd3fc"
            strokeWidth="2.5"
          />
          <circle cx="195" cy="158" r="14" fill="#ffffff" stroke="#7dd3fc" strokeWidth="2" />
          {/* Referencias de ciudades principales */}
          {Object.entries(CUBA_PROVINCE_COORDS).map(([prov, [pLat, pLng]]) => {
            const pt = toPercent(pLat, pLng);
            const cx = (pt.x / 100) * 800;
            const cy = (pt.y / 100) * 300;
            return (
              <g key={prov}>
                <circle cx={cx} cy={cy} r={prov === province ? 4.5 : 2.5} fill={prov === province ? '#0284c7' : '#94a3b8'} />
              </g>
            );
          })}
        </svg>

        <div className="bazar-map-pin" style={{ left: `${pin.x}%`, top: `${pin.y}%` }} aria-hidden="true">
          <Icon name="pin" size={26} />
        </div>
      </div>

      <div className="bazar-map-coords">
        <span>Lat: <strong>{lat.toFixed(4)}</strong> · Lng: <strong>{lng.toFixed(4)}</strong></span>
        <a
          href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Ver punto en mapa externo <Icon name="external" size={12} />
        </a>
      </div>
      {gpsError && <p className="bazar-form-err">{gpsError}</p>}
    </div>
  );
}
