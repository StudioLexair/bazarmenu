import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CUBA_PROVINCE_COORDS } from '../lib/bazar';
import { BazarIcon as Icon } from './BazarIcon';

const PIN_HTML = `
  <div style="width:32px;height:40px;display:grid;place-items:center;filter:drop-shadow(0 4px 8px rgba(2,132,199,0.45));">
    <svg viewBox="0 0 24 24" width="32" height="32" fill="#0284c7" stroke="#ffffff" stroke-width="1.8">
      <path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/>
      <circle cx="12" cy="10" r="2.8" fill="#ffffff" stroke="none"/>
    </svg>
  </div>
`;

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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [searchQ, setSearchQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const el = containerRef.current;
    if (!el || (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))) return;

    const map = L.map(el, {
      center: [lat, lng],
      zoom: 14,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    const icon = L.divIcon({
      html: PIN_HTML,
      className: 'bazar-leaflet-pin',
      iconSize: [32, 40],
      iconAnchor: [16, 36],
    });

    const marker = L.marker([lat, lng], { icon, draggable: true }).addTo(map);

    marker.on('dragend', () => {
      const p = marker.getLatLng();
      onChangeRef.current({ lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)) });
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      marker.setLatLng(ev.latlng);
      onChangeRef.current({
        lat: Number(ev.latlng.lat.toFixed(6)),
        lng: Number(ev.latlng.lng.toFixed(6)),
      });
    });

    mapRef.current = map;
    markerRef.current = marker;

    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 200);
    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Solo se inicializa una vez el contenedor DOM; las actualizaciones de lat/lng se sincronizan abajo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    markerRef.current.setLatLng([lat, lng]);
    mapRef.current.panTo([lat, lng], { animate: true });
  }, [lat, lng]);

  const centerProvince = () => {
    setMsg('');
    const coords = CUBA_PROVINCE_COORDS[province] ?? CUBA_PROVINCE_COORDS['Villa Clara'];
    onChange({ lat: coords[0], lng: coords[1] });
    mapRef.current?.setView(coords, 14);
  };

  const useBrowserGps = () => {
    setMsg('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMsg('Tu navegador no admite geolocalización.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        onChange(next);
        mapRef.current?.setView([next.lat, next.lng], 16);
      },
      () => setMsg('No se pudo obtener tu GPS. Arrastra el pin o toca directamente en el mapa.'),
      { timeout: 7000 },
    );
  };

  const searchAddress = async () => {
    const q = searchQ.trim();
    if (!q) return;
    setMsg('');
    setSearching(true);
    try {
      const fullQ = province ? `${q}, ${province}, Cuba` : q;
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(fullQ)}`,
      );
      const data = (await r.json()) as Array<{ lat: string; lon: string }>;
      if (data[0]) {
        const next = {
          lat: Number(Number(data[0].lat).toFixed(6)),
          lng: Number(Number(data[0].lon).toFixed(6)),
        };
        onChange(next);
        mapRef.current?.setView([next.lat, next.lng], 16);
      } else {
        setMsg('No encontramos esa dirección exacta; ajusta el pin tocando el mapa.');
      }
    } catch {
      setMsg('No pudimos buscar la dirección. Toca el mapa directamente.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="bazar-map-box">
      <div className="bazar-map-searchrow">
        <input
          type="search"
          value={searchQ}
          onChange={(e) => setSearchQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void searchAddress();
            }
          }}
          placeholder="Buscar calle, parque o zona..."
          aria-label="Buscar dirección en el mapa"
        />
        <button type="button" className="btn btn--ghost btn--small" onClick={() => void searchAddress()} disabled={searching}>
          {searching ? 'Buscando...' : 'Buscar'}
        </button>
        <button type="button" className="btn btn--ghost btn--small" onClick={centerProvince}>
          {province || 'Centrar'}
        </button>
        <button type="button" className="btn bazar-btn-sky btn--small" onClick={useBrowserGps}>
          <Icon name="pin" size={14} /> Mi GPS
        </button>
      </div>

      <div className="bazar-map-stage bazar-map-stage--leaflet">
        <div ref={containerRef} className="bazar-leaflet-canvas" aria-label="Mapa interactivo de ubicación" />
        <div className="bazar-map-zoom-controls">
          <button
            type="button"
            aria-label="Acercar mapa"
            onClick={() => mapRef.current?.zoomIn()}
          >
            +
          </button>
          <button
            type="button"
            aria-label="Alejar mapa"
            onClick={() => mapRef.current?.zoomOut()}
          >
            −
          </button>
        </div>
      </div>

      <div className="bazar-map-coords">
        <span>Lat: <strong>{lat.toFixed(5)}</strong> · Lng: <strong>{lng.toFixed(5)}</strong> (toca o arrastra el pin azul)</span>
        <a
          href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Abrir mapa completo <Icon name="external" size={12} />
        </a>
      </div>
      {msg && <p className="bazar-form-err">{msg}</p>}
    </div>
  );
}
