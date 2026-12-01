import { PATHS } from './Icon';

// Bazar's own icon set: one 24px grid, rounded terminals and constant stroke.
// Kept separate so improvements cannot change Studio Lexair or StockDesk icons.
export const BAZAR_ICON_PATHS: Record<string, string> = {
  ...PATHS,
  store: 'M3 10l2-6h14l2 6M4 10v10h16V10M3 10a3 3 0 0 0 4.5 2.6A3 3 0 0 0 12 12a3 3 0 0 0 4.5.6A3 3 0 0 0 21 10M9 20v-5h6v5M8 4l-.5 6M16 4l.5 6',
  shopbag: 'M5 8h14l1 12H4L5 8Zm4 0V6a3 3 0 0 1 6 0v2M9 11v.01M15 11v.01',
  book: 'M12 6C8 3 5 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-2-1-5-2-9 1Zm0 0v14M6 8l3 1M15 9l3-1',
  beauty: 'M9 9h6v11H9V9Zm1-1V4l4-2v6M8 20h8',
  basket: 'M3 9h18l-2 11H5L3 9Zm4 0 3-6m7 6-3-6M8 13l1 3M16 13l-1 3M12 13v3',
  gift: 'M3 8h18v5H3V8Zm2 5v8h14v-8M12 8v13M12 8H8a3 3 0 1 1 3-3l1 3Zm0 0h4a3 3 0 1 0-3-3l-1 3Z',
  shirt: 'M8 4 3 7l3 5 2-1v10h8V11l2 1 3-5-5-3a4 4 0 0 1-8 0Z',
  utensils: 'M4 3v5a3 3 0 0 0 6 0V3M7 3v18M18 21V3c-3 2-4 5-4 9h4',
  fastfood: 'M3 12h10l-1 9H4l-1-9Zm2 0V6h5l1-3M15 12h5l1 3h-6m-1 3h7m-6 3h5',
  candy: 'm7 8 2-3 6-2 5 5-2 6-3 2M7 8l9 9-3 4-4-2-2-4-4-2 4-5Zm4 0 5 5',
  vase: 'M9 3h6M10 3v4c0 2-4 4-4 8a6 6 0 0 0 12 0c0-4-4-6-4-8V3M7 16h10',
  cleaning: 'M9 3h8v3h-3v3l3 3v9H5v-9l4-3V6H7V3h2Zm0 3h5M5 14h12M9 17h4',
  cocktail: 'M3 4h18l-9 10L3 4Zm9 10v7m-4 0h8M6 7h12M16 3l3-1',
  lamp: 'M8 3h8l4 10H4L8 3Zm4 10v8m-4 0h8M16 14v3',
  grocery: 'M4 10h16l-2 11H6L4 10Zm4 0V7a4 4 0 0 1 8 0v3M8 14l1 3m7-3-1 3',
  hammer: 'm14 3 7 7-3 3-3-3L6 21l-3-3L14 7l-3-3 3-1Z',
  perfume: 'M9 2h6v4H9V2Zm1 4v3h4V6M7 9h10l2 3v9H5v-9l2-3Zm1 5h8v4H8v-4Z',
  mortar: 'M3 11h18a9 9 0 0 1-18 0Zm4 9h10M14 11l4-7a1.5 1.5 0 0 0-3-1l-4 8',
  sportwear: 'M9 3H6L3 8l4 3v10h10V11l4-3-3-5h-3l-3 5-3-5Zm0 0 3 5 3-5',
  diamond: 'M6 3h12l4 6-10 12L2 9l4-6Zm-4 6h20M9 3 7 9l5 12 5-12-2-6',
  capsule: 'm9 4-5 5a6 6 0 0 0 8 8l5-5a6 6 0 0 0-8-8Zm-3 3 8 8',
  meat: 'M4 12c0-5 5-9 10-9 4 0 7 3 7 7 0 6-5 11-11 11-4 0-6-4-6-9Zm7-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  dumbbell: 'M3 9v6m3-9v12m12-12v12m3-9v6M6 12h12',
  coffee: 'M3 9h13v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V9Zm13 1h2a3 3 0 0 1 0 6h-2M7 3v3m5-3v3',
  icecream: 'M6 10a6 6 0 0 1 12 0M5 10h14L12 22 5 10Zm4 6h6M10 3l1-1',
  paw: 'M8 14c2-3 6-3 8 0l2 3c1 3-2 5-4 3l-2-1-2 1c-2 2-5 0-4-3l2-3ZM6 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM18 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM9 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM15 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  pizza: 'M3 7a16 16 0 0 1 18 0l-9 15L3 7Zm1 2a14 14 0 0 1 16 0M9 11h.01M14 13h.01M11 17h.01',
  teddy: 'M6 8a3 3 0 1 1 3-4m6 0a3 3 0 1 1 3 4M5 11a7 7 0 1 1 14 0c0 4-3 7-7 7s-7-3-7-7Zm4-1h.01m6-.01h.01M10 14l2 1 2-1M8 18l-1 3m9-3 1 3',
  leaves: 'M12 21V11m0 3C5 14 3 9 3 5c6 0 9 3 9 9Zm0-3c0-6 4-9 9-9 0 5-3 9-9 9Z',
  gamepad: 'M7 7h10c3 0 5 4 5 9 0 3-3 4-5 1l-2-2H9l-2 2c-2 3-5 2-5-1 0-5 2-9 5-9Zm-1 4h4m-2-2v4m7-2h.01m3 2h.01',
  babyBottle: 'M10 2h4v4l3 3v11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9l3-3V2Zm-2 9h8M7 15h4m-4 3h3',
  burger: 'M3 10a9 9 0 0 1 18 0H3Zm0 4h18M4 18h16l-2 3H6l-2-3ZM9 6h.01m6 0h.01',
  croissant: 'm7 5 5-2 5 2-2 9H9L7 5ZM7 6 3 10l3 8 3-4m8-8 4 4-3 8-3-4M3 12l-1 7 4-1m15-6 1 7-4-1',
  grapes: 'M12 2v4m0-2 5-2M8 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm8 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM8 12a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm8 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm-4 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  flower: 'M12 21v-9m0 4 5-2m-5 4-5-2M12 3c2-3 5-1 4 2 4-1 5 3 2 4 3 3 0 6-3 4-1 4-5 4-6 0-3 2-6-1-3-4-3-1-2-5 2-4-1-3 2-5 4-2Z',
  fish: 'M5 12 2 7v10l3-5Zm0 0c4-8 12-8 17 0-5 8-13 8-17 0Zm11-2h.01M11 8l1-4m-1 12 1 4',
  car: 'm4 10 3-6h10l3 6M3 10h18v9h-3v-2H6v2H3v-9Zm4 3h2m6 0h2',
  glasses: 'M2 13a4 4 0 1 0 8 0 4 4 0 0 0-8 0Zm12 0a4 4 0 1 0 8 0 4 4 0 0 0-8 0Zm-4-1h4M3 10l2-6m16 6-2-6',
  gradCap: 'm2 9 10-5 10 5-10 5L2 9Zm4 2v6c4 3 8 3 12 0v-6M22 9v7',
};

export function BazarIcon({ name, size = 24 }: { name: string; size?: number }) {
  return <svg className="icon bazar-icon" data-icon={name} width={size} height={size}
    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={BAZAR_ICON_PATHS[name] ?? PATHS.globe} vectorEffect="non-scaling-stroke" />
  </svg>;
}

export function categoryTone(icon: string): string {
  if (['utensils', 'fastfood', 'candy', 'coffee', 'icecream', 'pizza', 'burger', 'croissant', 'meat', 'fish', 'grocery', 'grapes'].includes(icon)) return 'amber';
  if (['beauty', 'perfume', 'shirt', 'sportwear', 'diamond', 'tshirtPrint'].includes(icon)) return 'rose';
  if (['leaves', 'mortar', 'capsule', 'paw', 'cleaning'].includes(icon)) return 'green';
  if (['gift', 'teddy', 'gamepad', 'eventCalendar', 'flower', 'vase', 'babyBottle'].includes(icon)) return 'violet';
  return 'blue';
}
