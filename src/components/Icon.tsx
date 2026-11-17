// Iconos SVG propios, con trazo cian, para mantener una iconografía coherente.
export const PATHS: Record<string, string> = {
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
  menu: 'M4 7h16M4 12h16M4 17h16',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-6v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 5v5l3 2',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z',
  store: 'M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6',
  utensils: 'M7 3v8m-2-8v4a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2 1-3 3.5-3 6.5V13h3',
  wrench: 'M14.7 6.3a4 4 0 0 0 5 5L11 20a2.8 2.8 0 0 1-4-4l8.7-8.7Z',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  tablet: 'M6 3h12v18H6zM11 18h2',
  chat: 'M4 5h16v11H9l-5 4V5Z',
  close: 'M6 6l12 12M18 6 6 18',
  grid2: 'M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z',
  cart: 'M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 8H6M9 20h.01M17 20h.01',
  users: 'M16 19v-1.5A3.5 3.5 0 0 0 12.5 14h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm9 8v-1a3 3 0 0 0-2-2.8M15 5.2a3 3 0 0 1 0 5.6',
  rocket: 'M12 3c3 2 5 6 5 10v4l-5 3-5-3v-4c0-4 2-8 5-10Zm0 6.5a1.5 1.5 0 1 0 0 .01M9 17l-3 4m12-4 3 4',
  doc: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  refresh: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5',
  calendar: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4',
  star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 2.9 1-6.2L3 9.6l6.2-.9Z',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6m-6 4h4',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  target: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0-6v3m0 12v3M3 12h3m12 0h3M5.6 5.6 7.8 7.8m8.4 8.4 2.2 2.2M5.6 18.4l2.2-2.2m8.4-8.4 2.2-2.2',
  qr: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h2v2h-2zM18 14h3M14 18v3M18 18h3v3h-3zM5 5h3v3H5zM16 5h3v3h-3zM5 16h3v3H5z',
  chart: 'M3 20h18M6 16v-5M11 16V7M16 16v-8M21 16v-3',
  bot: 'M12 3v3M8 9h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Zm-3 4H4m16 0h1M9.5 13.5h.01M14.5 13.5h.01M9 17h6',
  ticket: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4Zm12 0v10',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  download: 'M12 4v11m-5-5 5 5 5-5M5 20h14',
  key: 'M14 7a4 4 0 1 1-3.5 6L4 19v-3h3v-2h2l1.5-1.5A4 4 0 0 1 14 7Zm2 0h.01',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9c0-4 3-6 7-6s7 2 7 6',
  coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v10m-3-7h4.5a1.5 1.5 0 0 1 0 3H10.5h3a1.5 1.5 0 0 1 0 3H9',
  pulse: 'M3 12h4l2-5 4 10 2-5h6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  shield_check: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Zm-3 9 2 2 4-4',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm10 17-4.35-4.35',
  edit: 'M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Zm9.5-12.5 3 3',
  external: 'M14 4h6v6M10 14 20 4M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  megaphone: 'M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Zm12-3.5a6 6 0 0 1 0 9m3-11.5a10 10 0 0 1 0 14',
  image: 'M4 5h16v14H4zM8.5 10a1.5 1.5 0 1 0 0 .01M21 16l-5-5-6 6-2-2-4 4',
  film: 'M3 5h18v14H3zM7 5v14M17 5v14M3 9h4M17 9h4M3 15h4M17 15h4M10 9.5l5 2.5-5 2.5z',
  code: 'm8 9-4 3 4 3m8-6 4 3-4 3m-5 2 2-10',
  sliders: 'M4 7h16M4 17h16M9 4v6M15 14v6',
  layout: 'M3 4h18v16H3zM3 10h18M10 10v10',
  zap: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
  checkCircle: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-3 10 2 2 4-4',
  upload: 'M12 15V4m-5 5 5-5 5 5M4 20h16',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  activity: 'M3 12h4l2-5 4 10 2-5h6',
  filter: 'M4 5h16l-6 7v6l-4 2v-8L4 5Z',
};

export type IconName = string;

export function iconPath(name: string): string {
  return PATHS[name] ?? PATHS.globe;
}

export function Icon({ name, size = 28 }: { name: string; size?: number }) {
  const d = iconPath(name);
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}
