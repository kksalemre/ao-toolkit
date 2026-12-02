import { ROYAL_CITIES, SERVERS, type FavoriteItem, type Lang, type ServerHost, type UserPrefs } from './types';

const STORAGE_KEY = 'aoToolkitPrefs';
const LEGACY_SERVER_KEY = 'korvyServer';

const DEFAULT_PREFS: UserPrefs = {
  server: 'europe',
  lang: 'tr',
  premium: true,
  favoriteCity: 'Lymhurst',
  favorites: [],
};

function isValidServer(value: unknown): value is ServerHost {
  return typeof value === 'string' && SERVERS.some((s) => s.host === value);
}

function isValidLang(value: unknown): value is Lang {
  return value === 'tr' || value === 'en';
}

function isValidCity(value: unknown): value is UserPrefs['favoriteCity'] {
  return typeof value === 'string' && (ROYAL_CITIES as readonly string[]).includes(value);
}

function loadInitialPrefs(): UserPrefs {
  const result: UserPrefs = { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserPrefs>;
      if (isValidServer(parsed.server)) result.server = parsed.server;
      if (isValidLang(parsed.lang)) result.lang = parsed.lang;
      if (typeof parsed.premium === 'boolean') result.premium = parsed.premium;
      if (isValidCity(parsed.favoriteCity)) result.favoriteCity = parsed.favoriteCity;
      if (Array.isArray(parsed.favorites)) {
        result.favorites = parsed.favorites.filter(
          (f): f is FavoriteItem =>
            Boolean(f && typeof f.id === 'string' && typeof f.en === 'string' && typeof f.enchant === 'number')
        );
      }
    } else {
      const legacy = window.localStorage.getItem(LEGACY_SERVER_KEY);
      if (isValidServer(legacy)) result.server = legacy;
    }
  } catch {
    // localStorage unavailable (e.g. private browsing)
  }

  try {
    const paramServer = new URLSearchParams(window.location.search).get('server');
    if (isValidServer(paramServer)) result.server = paramServer;
  } catch {
    // ignore URL parsing errors in non-browser contexts
  }

  return result;
}

let state: UserPrefs = loadInitialPrefs();
const listeners = new Set<(prefs: Readonly<UserPrefs>, changed: ReadonlyArray<keyof UserPrefs>) => void>();

function savePrefs(prefs: UserPrefs): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota / privacy errors
  }
}

export function getPrefs(): Readonly<UserPrefs> {
  return state;
}

export function updatePrefs(patch: Partial<UserPrefs>): void {
  const changed: Array<keyof UserPrefs> = [];
  const next = { ...state };

  if (patch.server !== undefined && isValidServer(patch.server) && patch.server !== state.server) {
    next.server = patch.server;
    changed.push('server');
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('server')) {
        url.searchParams.delete('server');
        window.history.replaceState({}, '', url);
      }
    } catch {
      // ignore
    }
  }
  if (patch.lang !== undefined && isValidLang(patch.lang) && patch.lang !== state.lang) {
    next.lang = patch.lang;
    changed.push('lang');
  }
  if (patch.premium !== undefined && patch.premium !== state.premium) {
    next.premium = patch.premium;
    changed.push('premium');
  }
  if (patch.favoriteCity !== undefined && isValidCity(patch.favoriteCity) && patch.favoriteCity !== state.favoriteCity) {
    next.favoriteCity = patch.favoriteCity;
    changed.push('favoriteCity');
  }
  if (patch.favorites !== undefined) {
    next.favorites = patch.favorites;
    changed.push('favorites');
  }

  if (changed.length === 0) return;
  state = next;
  savePrefs(state);
  listeners.forEach((fn) => fn(state, changed));
}

export function subscribePrefs(
  fn: (prefs: Readonly<UserPrefs>, changed: ReadonlyArray<keyof UserPrefs>) => void
): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isFavorite(id: string): boolean {
  return state.favorites.some((f) => f.id === id);
}

export function toggleFavorite(item: FavoriteItem): boolean {
  const exists = isFavorite(item.id);
  const nextFavorites = exists
    ? state.favorites.filter((f) => f.id !== item.id)
    : [item, ...state.favorites].slice(0, 15);
  updatePrefs({ favorites: nextFavorites });
  return !exists;
}
