import type { GoldPoint, HistoryResponse, PriceRow, ServerHost } from './types';

export const PRICES_CACHE_TTL_MS = 60_000;
export const HISTORY_CACHE_TTL_MS = 300_000;
export const GOLD_CACHE_TTL_MS = 180_000;

const DEFAULT_429_COOLDOWN_MS = 15_000;
const MAX_URL_LEN = 3500;

const cache = new Map<string, { expiresAt: number; data: unknown }>();
const inFlight = new Map<string, Promise<unknown>>();
let rateLimitedUntil = 0;

export function clearApiCache(): void {
  cache.clear();
  inFlight.clear();
  rateLimitedUntil = 0;
}

function parseCooldownMs(resp: Response, now: number): number {
  const resetHeader = resp.headers.get('RateLimit-Reset') ?? resp.headers.get('X-RateLimit-Reset');
  if (resetHeader) {
    const parsed = Number(resetHeader);
    if (Number.isFinite(parsed) && parsed > 0) {
      const targetMs = parsed > 1_000_000_000 ? parsed * 1000 : now + parsed * 1000;
      const diff = targetMs - now;
      if (diff > 0) return Math.min(diff, 300_000);
    }
  }

  const retryAfter = resp.headers.get('Retry-After');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 300_000);
    }
    const dateMs = Date.parse(retryAfter);
    if (Number.isFinite(dateMs) && dateMs > now) {
      return Math.min(dateMs - now, 300_000);
    }
  }

  return DEFAULT_429_COOLDOWN_MS;
}

async function fetchJsonCached<T>(url: string, ttlMs: number): Promise<T> {
  const now = Date.now();
  const hit = cache.get(url);
  if (hit && hit.expiresAt > now) {
    return hit.data as T;
  }

  const pending = inFlight.get(url);
  if (pending) {
    return pending as Promise<T>;
  }

  if (now < rateLimitedUntil) {
    const waitSec = Math.max(1, Math.ceil((rateLimitedUntil - now) / 1000));
    throw new Error(`API 429 rate limit cooldown (${waitSec}s)`);
  }

  const reqPromise = (async () => {
    const resp = await fetch(url);
    if (resp.status === 429) {
      const cooldownMs = parseCooldownMs(resp, Date.now());
      rateLimitedUntil = Date.now() + cooldownMs;
      const waitSec = Math.max(1, Math.ceil(cooldownMs / 1000));
      throw new Error(`API 429 rate limit cooldown (${waitSec}s)`);
    }
    if (!resp.ok) {
      throw new Error(`API HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as T;
    cache.set(url, { expiresAt: Date.now() + ttlMs, data });
    return data;
  })();

  inFlight.set(url, reqPromise);
  try {
    return await reqPromise;
  } finally {
    inFlight.delete(url);
  }
}

export function apiPricesBase(server: ServerHost): string {
  return `https://${server}.albion-online-data.com/api/v2/stats/prices/`;
}

export function apiHistoryBase(server: ServerHost): string {
  return `https://${server}.albion-online-data.com/api/v2/stats/history/`;
}

export function apiGoldUrl(server: ServerHost): string {
  return `https://${server}.albion-online-data.com/api/v2/stats/gold`;
}

function normalizeUniqueStrings(items: ReadonlyArray<string>, sort = false): string[] {
  const seen = new Set<string>();
  for (const item of items) {
    const trimmed = item.trim();
    if (trimmed) seen.add(trimmed);
  }
  const arr = [...seen];
  return sort ? arr.sort() : arr;
}

function encodeCommaList(items: ReadonlyArray<string>): string {
  return items.map((item) => encodeURIComponent(item)).join(',');
}

/**
 * Splits itemIds into batches so that `${basePrefix}${encodedIds}${suffix}` stays within maxLen
 * (AODP rejects URLs over 4,096 chars). Always puts at least one item per chunk.
 */
export function chunkItemIdsForUrl(
  basePrefix: string,
  itemIds: ReadonlyArray<string>,
  suffix: string,
  maxLen = MAX_URL_LEN
): string[][] {
  const uniqueIds = normalizeUniqueStrings(itemIds);
  if (uniqueIds.length === 0) return [];

  const fixedLen = basePrefix.length + suffix.length;
  const chunks: string[][] = [];
  let current: string[] = [];
  let currentEncodedLen = 0;

  for (const id of uniqueIds) {
    const encodedLen = encodeURIComponent(id).length;
    const nextLen = current.length === 0 ? encodedLen : currentEncodedLen + 1 + encodedLen;

    if (current.length > 0 && fixedLen + nextLen > maxLen) {
      chunks.push(current);
      current = [id];
      currentEncodedLen = encodedLen;
    } else {
      current.push(id);
      currentEncodedLen = nextLen;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

export async function fetchPrices(
  server: ServerHost,
  itemIds: ReadonlyArray<string>,
  locations: ReadonlyArray<string>,
  qualities?: ReadonlyArray<number>
): Promise<PriceRow[]> {
  const normLocs = normalizeUniqueStrings(locations, true);
  if (normLocs.length === 0) return [];

  const normQuals = qualities && qualities.length > 0 ? [...new Set(qualities)].sort((a, b) => a - b) : [];
  const qPart = normQuals.length > 0 ? `&qualities=${normQuals.join(',')}` : '';
  const suffix = `.json?locations=${encodeCommaList(normLocs)}${qPart}`;
  const base = apiPricesBase(server);

  const chunks = chunkItemIdsForUrl(base, itemIds, suffix);
  if (chunks.length === 0) return [];

  const batches = await Promise.all(
    chunks.map((chunk) => {
      const url = `${base}${encodeCommaList(chunk)}${suffix}`;
      return fetchJsonCached<PriceRow[]>(url, PRICES_CACHE_TTL_MS);
    })
  );

  return batches.flatMap((batch) => (Array.isArray(batch) ? batch : []));
}

function formatApiDate(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${mm}-${dd}-${yyyy}`;
}

/**
 * Fetches average daily trade volume from AODP history endpoint (time-scale=24, last 7 days).
 * Keyed by `${item_id}|${location}|${quality}`. Fails gracefully with empty map.
 */
export async function fetchDailyVolume(
  server: ServerHost,
  itemIds: ReadonlyArray<string>,
  locations: ReadonlyArray<string>,
  qualities?: ReadonlyArray<number>
): Promise<Map<string, number>> {
  const volumeMap = new Map<string, number>();
  const normLocs = normalizeUniqueStrings(locations, true);
  if (normLocs.length === 0) return volumeMap;

  try {
    const normQuals = qualities && qualities.length > 0 ? [...new Set(qualities)].sort((a, b) => a - b) : [];
    const qPart = normQuals.length > 0 ? `&qualities=${normQuals.join(',')}` : '';
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    const suffix = `.json?time-scale=24&date=${formatApiDate(sevenDaysAgo)}&locations=${encodeCommaList(normLocs)}${qPart}`;
    const base = apiHistoryBase(server);

    const chunks = chunkItemIdsForUrl(base, itemIds, suffix);
    if (chunks.length === 0) return volumeMap;

    const batches = await Promise.all(
      chunks.map((chunk) => {
        const url = `${base}${encodeCommaList(chunk)}${suffix}`;
        return fetchJsonCached<HistoryResponse[]>(url, HISTORY_CACHE_TTL_MS);
      })
    );

    for (const list of batches) {
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        if (!entry.data || entry.data.length === 0) continue;
        const recent = entry.data.slice(-7);
        const totalSold = recent.reduce((sum, pt) => sum + (pt.item_count || 0), 0);
        const avgPerDay = Math.round(totalSold / recent.length);
        volumeMap.set(`${entry.item_id}|${entry.location}|${entry.quality}`, avgPerDay);
      }
    }
  } catch {
    // Volume is an enrichment signal; never break primary price rendering
  }
  return volumeMap;
}

export interface HistoryItemSummary {
  itemId: string;
  totalQty: number;
  totalSilver: number;
  dailyQty: number;
  dailySilver: number;
  avgPrice: number;
}

/**
 * Fetches aggregated daily trade volume & silver turnover from AODP history endpoint (time-scale=24)
 * across all qualities for the requested items over the last `days` days.
 */
export async function fetchHistoryStats(
  server: ServerHost,
  itemIds: ReadonlyArray<string>,
  locations: ReadonlyArray<string>,
  qualities?: ReadonlyArray<number>,
  days = 7
): Promise<Map<string, HistoryItemSummary>> {
  const result = new Map<string, HistoryItemSummary>();
  const normLocs = normalizeUniqueStrings(locations, true);
  if (normLocs.length === 0) return result;

  const safeDays = Math.max(1, Math.min(30, Math.floor(days || 7)));
  const normQuals = qualities && qualities.length > 0 ? [...new Set(qualities)].sort((a, b) => a - b) : [];
  const qPart = normQuals.length > 0 ? `&qualities=${normQuals.join(',')}` : '';
  const startDate = new Date(Date.now() - safeDays * 24 * 3600 * 1000);
  const suffix = `.json?time-scale=24&date=${formatApiDate(startDate)}&locations=${encodeCommaList(normLocs)}${qPart}`;
  const base = apiHistoryBase(server);

  const chunks = chunkItemIdsForUrl(base, itemIds, suffix);
  if (chunks.length === 0) return result;

  const batches = await Promise.all(
    chunks.map((chunk) => {
      const url = `${base}${encodeCommaList(chunk)}${suffix}`;
      return fetchJsonCached<HistoryResponse[]>(url, HISTORY_CACHE_TTL_MS);
    })
  );

  for (const list of batches) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (!entry.data || entry.data.length === 0) continue;
      const recent = entry.data.slice(-safeDays);
      let entryQty = 0;
      let entrySilver = 0;
      for (const pt of recent) {
        const cnt = pt.item_count || 0;
        const avg = pt.avg_price || 0;
        if (cnt > 0 && avg > 0) {
          entryQty += cnt;
          entrySilver += cnt * avg;
        }
      }
      if (entryQty <= 0) continue;

      const prev = result.get(entry.item_id) ?? {
        itemId: entry.item_id,
        totalQty: 0,
        totalSilver: 0,
        dailyQty: 0,
        dailySilver: 0,
        avgPrice: 0,
      };
      prev.totalQty += entryQty;
      prev.totalSilver += entrySilver;
      prev.dailyQty = Math.round(prev.totalQty / safeDays);
      prev.dailySilver = Math.round(prev.totalSilver / safeDays);
      prev.avgPrice = prev.totalQty > 0 ? Math.round(prev.totalSilver / prev.totalQty) : 0;
      result.set(entry.item_id, prev);
    }
  }

  return result;
}

export async function fetchGoldHistory(server: ServerHost, hours: number): Promise<GoldPoint[]> {
  const end = new Date();
  const start = new Date(end.getTime() - hours * 3600 * 1000);
  const url = `${apiGoldUrl(server)}?date=${formatApiDate(start)}&end_date=${formatApiDate(end)}`;
  const data = await fetchJsonCached<GoldPoint[]>(url, GOLD_CACHE_TTL_MS);
  return Array.isArray(data) ? data.filter((d) => d.price > 0) : [];
}
