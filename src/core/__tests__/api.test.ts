import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chunkItemIdsForUrl,
  clearApiCache,
  fetchDailyVolume,
  fetchPrices,
} from '../api';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

describe('api client', () => {
  beforeEach(() => {
    clearApiCache();
    vi.restoreAllMocks();
  });

  it('normalizes params and builds literal-comma URLs for fetchPrices and fetchDailyVolume', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/history/')) {
        return jsonResponse([
          {
            item_id: 'T4_BAG',
            location: 'Brecilien',
            quality: 1,
            data: [
              { item_count: 10, avg_price: 5000, timestamp: '2026-11-29T00:00:00' },
              { item_count: 20, avg_price: 5100, timestamp: '2026-11-30T00:00:00' },
            ],
          },
        ]);
      }
      return jsonResponse([
        {
          item_id: 'T4_BAG',
          city: 'Brecilien',
          quality: 1,
          sell_price_min: 5000,
          sell_price_min_date: '2026-11-30T10:00:00',
          sell_price_max: 5500,
          sell_price_max_date: '2026-11-30T10:00:00',
          buy_price_min: 4200,
          buy_price_min_date: '2026-11-30T10:00:00',
          buy_price_max: 4500,
          buy_price_max_date: '2026-11-30T10:00:00',
        },
      ]);
    });
    vi.stubGlobal('fetch', fetchMock);

    const rows = await fetchPrices(
      'europe',
      ['T4_BAG', 'T4_BAG', 'T5_BAG'],
      ['Lymhurst', 'Brecilien', 'Lymhurst'],
      [3, 1, 3]
    );
    expect(rows).toHaveLength(1);
    const priceUrl = String(fetchMock.mock.calls[0][0]);
    expect(priceUrl).toBe(
      'https://europe.albion-online-data.com/api/v2/stats/prices/T4_BAG,T5_BAG.json?locations=Brecilien,Lymhurst&qualities=1,3'
    );

    const volMap = await fetchDailyVolume('europe', ['T4_BAG'], ['Lymhurst', 'Brecilien'], [1]);
    expect(volMap.get('T4_BAG|Brecilien|1')).toBe(15);
    const histUrl = String(fetchMock.mock.calls[1][0]);
    expect(histUrl).toMatch(
      /^https:\/\/europe\.albion-online-data\.com\/api\/v2\/stats\/history\/T4_BAG\.json\?time-scale=24&date=\d{2}-\d{2}-\d{4}&locations=Brecilien,Lymhurst&qualities=1$/
    );
  });

  it('chunks long item lists under maxLen and merges batched PriceRow results', async () => {
    const items = Array.from({ length: 120 }, (_, i) => `T5_MAIN_CURSEDSTAFF_LEVEL1@${i % 4}_${i}`);
    const chunks = chunkItemIdsForUrl(
      'https://europe.albion-online-data.com/api/v2/stats/prices/',
      items,
      '.json?locations=Brecilien,Martlock',
      600
    );
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.flat()).toHaveLength(120);

    const longItems = Array.from({ length: 150 }, (_, i) => `T6_2H_BOW_KEEPER_AVALON_EXAMPLE_ID_${i}`);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url.length).toBeLessThanOrEqual(3500);
      return jsonResponse([{ item_id: 'MOCK', city: 'Brecilien', quality: 1 }]);
    });
    vi.stubGlobal('fetch', fetchMock);

    const merged = await fetchPrices('europe', longItems, ['Brecilien', 'Lymhurst', 'Martlock']);
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
    expect(merged).toHaveLength(fetchMock.mock.calls.length);
  });

  it('deduplicates concurrent in-flight requests and caches within TTL', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse([{ item_id: 'T4_BAG', city: 'Caerleon', quality: 1 }])
    );
    vi.stubGlobal('fetch', fetchMock);

    const [a, b] = await Promise.all([
      fetchPrices('west', ['T4_BAG'], ['Caerleon']),
      fetchPrices('west', ['T4_BAG'], ['Caerleon']),
    ]);
    const c = await fetchPrices('west', ['T4_BAG'], ['Caerleon']);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
    expect(c).toHaveLength(1);
  });

  it('sets HTTP 429 cooldown from Retry-After and blocks immediate retries', async () => {
    const fetchMock = vi.fn(async () =>
      new Response('Too Many Requests', {
        status: 429,
        headers: { 'Retry-After': '10' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchPrices('east', ['T4_BAG'], ['Martlock'])).rejects.toThrow(
      /429 rate limit cooldown/i
    );
    await expect(fetchPrices('east', ['T5_BAG'], ['Martlock'])).rejects.toThrow(
      /429 rate limit cooldown/i
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
