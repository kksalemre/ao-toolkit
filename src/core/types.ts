export type ServerHost = 'west' | 'europe' | 'east';
export type Lang = 'tr' | 'en';

export const SERVERS: ReadonlyArray<{ host: ServerHost; label: string }> = [
  { host: 'west', label: 'Americas' },
  { host: 'europe', label: 'Europe' },
  { host: 'east', label: 'Asia' },
];

export const ROYAL_CITIES = [
  'Caerleon',
  'Bridgewatch',
  'Lymhurst',
  'Martlock',
  'Thetford',
  'Fort Sterling',
  'Brecilien',
] as const;

export const BLACK_MARKET = 'Black Market' as const;
export const ALL_CITIES = [...ROYAL_CITIES, BLACK_MARKET] as const;
export type City = (typeof ALL_CITIES)[number];

export const QUALITY_LABELS: Readonly<Record<number, { tr: string; en: string }>> = {
  1: { tr: 'Normal', en: 'Normal' },
  2: { tr: 'İyi', en: 'Good' },
  3: { tr: 'Üstün', en: 'Outstanding' },
  4: { tr: 'Mükemmel', en: 'Excellent' },
  5: { tr: 'Şaheser', en: 'Masterpiece' },
};

export interface ItemEntry {
  id: string;
  en: string;
  tier: number;
}

export interface RecipeIngredient {
  id: string;
  count: number;
  ret: boolean;
}

export interface RecipeEntry {
  silver: number;
  focus: number;
  res: RecipeIngredient[];
}

export interface PriceRow {
  item_id: string;
  city: string;
  quality: number;
  sell_price_min: number;
  sell_price_min_date: string;
  sell_price_max: number;
  buy_price_max: number;
  buy_price_max_date: string;
}

export interface HistoryPoint {
  item_count: number;
  avg_price: number;
  timestamp: string;
}

export interface HistoryResponse {
  item_id: string;
  location: string;
  quality: number;
  data: HistoryPoint[];
}

export interface GoldPoint {
  price: number;
  timestamp: string;
}

export interface FavoriteItem {
  id: string;
  en: string;
  enchant: number;
}

export interface UserPrefs {
  server: ServerHost;
  lang: Lang;
  premium: boolean;
  favoriteCity: (typeof ROYAL_CITIES)[number];
  favorites: FavoriteItem[];
}

export type FreshnessLevel = 'fresh' | 'warn' | 'stale' | 'unknown';
