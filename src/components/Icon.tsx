// Iconos SVG propios, con trazo cian, para mantener una iconografía coherente.
const PATHS: Record<string, string> = {
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 0c3 3 3 17 0 20m0-20c-3 3-3 17 0 20M2 12h20',
  chevron: 'm6 9 6 6 6-6',
  phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm4 17h.01',
  layers: 'M12 3 2 8l10 5 10-5-10-5Zm-10 9 10 5 10-5m-20 4 10 5 10-5',
  monitor: 'M3 4h18v12H3zM8 20h8m-4-4v4',
  grid: 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
  database: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Zm0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  shield: 'M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6l-8-3Zm-3 9 2 2 4-4',
  panel: 'M3 3h18v18H3zM3 9h18M9 9v12',
  cloud: 'M7 18a5 5 0 0 1-.9-9.9A6 6 0 0 1 18 9a4 4 0 0 1 0 9H7Z',
  check: 'M5 12l5 5L20 7',
  cross: 'M6 6l12 12M18 6 6 18',
  whatsapp: 'M4 20l1.3-4A8 8 0 1 1 8 18.7L4 20Z',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  pin: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
  devices: 'M3 5h13v10H3zM17 9h4v10h-4zM7 19h5',
};

export function Icon({ name, size = 28 }: { name: string; size?: number }) {
  const d = PATHS[name] ?? PATHS.globe;
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}
