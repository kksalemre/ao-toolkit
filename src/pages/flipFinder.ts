import { fetchDailyVolume, fetchPrices } from '../core/api';
import { ITEM_BY_ID } from '../core/catalog';
import { ageMinutes, buildAlbionItemId, fmtSilver, getMarketFees } from '../core/economy';
import { t } from '../core/i18n';
import { getPrefs } from '../core/prefs';
import { BLACK_MARKET, ROYAL_CITIES, SERVERS, type PriceRow } from '../core/types';
import {
  cityBadgeHtml,
  emptyStateHtml,
  escapeHtml,
  footerHtml,
  freshnessHtml,
  helpTipHtml,
  itemIconHtml,
  pillBarHtml,
  setBusy,
  skeletonHtml,
  verdictHtml,
} from '../ui/components';

const FLIP_POOLS: Record<string, ReadonlyArray<string>> = {
  weapons: [
    'MAIN_RAPIER_MORGANA',
    '2H_CLEAVER_HELL',
    'MAIN_AXE',
    '2H_BOW_KEEPER',
    '2H_DUALSICKLE_UNDEAD',
    '2H_ICEGAUNTLETS_HELL',
    '2H_INFERNOSTAFF_MORGANA',
    'MAIN_1HCROSSBOW',
    'MAIN_SWORD',
    '2H_DUALSWORD',
    '2H_HALBERD_MORGANA',
    'MAIN_CURSEDSTAFF',
    'MAIN_HOLYSTAFF',
    'MAIN_NATURESTAFF',
    '2H_QUARTERSTAFF',
    '2H_KNUCKLES_KEEPER',
    '2H_TWINSCYTHE_HELL',
    'MAIN_SPEAR',
  ],
  armor: [
    'ARMOR_LEATHER_SET2',
    'ARMOR_CLOTH_SET2',
    'ARMOR_LEATHER_SET3',
    'ARMOR_PLATE_SET1',
    'ARMOR_CLOTH_ROYAL',
    'HEAD_PLATE_SET2',
    'HEAD_LEATHER_SET2',
    'HEAD_CLOTH_SET1',
    'SHOES_PLATE_SET1',
    'SHOES_CLOTH_SET2',
    'SHOES_LEATHER_SET3',
    'HEAD_CLOTH_ROYAL',
    'ARMOR_PLATE_UNDEAD',
    'HEAD_LEATHER_SET3',
    'SHOES_LEATHER_SET2',
  ],
  bagsCapes: [
    'BAG',
    'BAG_INSIGHT',
    'CAPE',
    'CAPEITEM_FW_MARTLOCK',
    'CAPEITEM_FW_LYMHURST',
    'CAPEITEM_FW_THETFORD',
    'CAPEITEM_FW_FORTSTERLING',
    'CAPEITEM_FW_BRIDGEWATCH',
    'CAPEITEM_UNDEAD',
    'CAPEITEM_DEMON',
  ],
  resources: ['PLANKS', 'METALBAR', 'CLOTH', 'LEATHER', 'STONEBLOCK'],
};

interface FlipCandidate {
  id: string;
  name: string;
  enchant: number;
  buyCity: string;
  buyPrice: number;
  sellCity: string;
  sellPrice: number;
  profit: number;
  margin: number;
  date: string;
  vol: number | undefined;
}

export function mountFlipFinder(container: HTMLElement): () => void {
  const prefs = getPrefs();
  const lang = prefs.lang;

  let activeTier = 6;
  let activeEnchant = 0;

  const tierPills = [4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: `T${n}` }));
  const enchPills = [0, 1, 2, 3].map((n) => ({ value: String(n), label: `.${n}` }));

  container.innerHTML = `
    <main class="container">
      <header class="page-head">
        <div>
          <h1 class="page-title">${escapeHtml(t('ff.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('ff.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div class="cmd-grid">
            <div class="field">
              <label for="ffSource">${escapeHtml(t('ff.source'))}</label>
              <select id="ffSource">
                <option value="ALL">${escapeHtml(t('ff.allRoyals'))}</option>
                ${ROYAL_CITIES.map((c) => `<option value="${c}">${c}</option>`).join('')}
              </select>
            </div>

            <div class="field">
              <label for="ffDest">${escapeHtml(t('ff.dest'))}</label>
              <select id="ffDest">
                <option value="${BLACK_MARKET}" selected>${BLACK_MARKET}</option>
                ${ROYAL_CITIES.map((c) => `<option value="${c}">${c}</option>`).join('')}
              </select>
            </div>

            <div class="field">
              <label for="ffCategory">${escapeHtml(t('ff.category'))}</label>
              <select id="ffCategory">
                <option value="weapons">${escapeHtml(t('ff.catWeapons'))}</option>
                <option value="armor">${escapeHtml(t('ff.catArmor'))}</option>
                <option value="bagsCapes">${escapeHtml(t('ff.catBagsCapes'))}</option>
                <option value="resources">${escapeHtml(t('ff.catResources'))}</option>
              </select>
            </div>
          </div>

          <div class="cmd-grid" style="margin-top:var(--s-3); align-items:end;">
            <div class="field">
              <span class="label">${escapeHtml(t('common.tier'))}</span>
              ${pillBarHtml(tierPills, String(activeTier), 'ffTierPills', 'tier')}
            </div>

            <div class="field">
              <span class="label">${escapeHtml(t('common.enchant'))}</span>
              ${pillBarHtml(enchPills, String(activeEnchant), 'ffEnchPills', 'ench')}
            </div>

            <label class="switch-row">
              <span>${escapeHtml(t('ff.hideStale'))} ${helpTipHtml(t('ff.hideStaleHelp'))}</span>
              <input type="checkbox" id="ffHideStale" checked>
            </label>
          </div>

          <div class="cmd-footer">
            <button class="btn btn--primary" id="ffScanBtn" type="button">${escapeHtml(t('ff.btnScan'))}</button>
            <div class="status" id="ffStatus" aria-live="polite"></div>
          </div>
        </section>

        <div class="workspace-stack" id="ffResults"></div>
      </div>
    </main>
    ${footerHtml()}
  `;

  const sourceEl = container.querySelector<HTMLSelectElement>('#ffSource')!;
  const destEl = container.querySelector<HTMLSelectElement>('#ffDest')!;
  const catEl = container.querySelector<HTMLSelectElement>('#ffCategory')!;
  const tierBarEl = container.querySelector<HTMLElement>('#ffTierPills')!;
  const enchBarEl = container.querySelector<HTMLElement>('#ffEnchPills')!;
  const hideStaleEl = container.querySelector<HTMLInputElement>('#ffHideStale')!;
  const scanBtn = container.querySelector<HTMLButtonElement>('#ffScanBtn')!;
  const statusEl = container.querySelector<HTMLElement>('#ffStatus')!;
  const resultsEl = container.querySelector<HTMLElement>('#ffResults')!;

  function syncPills(): void {
    tierBarEl.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tier === String(activeTier));
    });
    enchBarEl.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((b) => {
      b.classList.toggle('active', b.dataset.ench === String(activeEnchant));
    });
  }

  function buildPoolIds(cat: string, tier: number, enchant: number): Array<{ id: string; name: string }> {
    const suffixes = FLIP_POOLS[cat] ?? [];
    const list: Array<{ id: string; name: string }> = [];
    for (const s of suffixes) {
      const baseId = `T${tier}_${s}`;
      const meta = ITEM_BY_ID.get(baseId);
      if (!meta) continue;
      const fullId = buildAlbionItemId(baseId, enchant);
      const name = meta.en + (enchant > 0 ? ` .${enchant}` : '');
      list.push({ id: fullId, name });
    }
    return list;
  }

  tierBarEl.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTier = parseInt(btn.dataset.tier ?? '6', 10);
      syncPills();
    });
  });

  enchBarEl.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeEnchant = parseInt(btn.dataset.ench ?? '0', 10) || 0;
      syncPills();
    });
  });

  scanBtn.addEventListener('click', async () => {
    const source = sourceEl.value;
    const dest = destEl.value;
    const cat = catEl.value;
    const hideStale = hideStaleEl.checked;

    const pool = buildPoolIds(cat, activeTier, activeEnchant);
    if (pool.length === 0) {
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'));
      return;
    }

    const buyCities: string[] = source === 'ALL' ? [...ROYAL_CITIES] : [source];
    const locations = Array.from(new Set([...buyCities, dest]));
    const serverAtStart = getPrefs().server;

    setBusy(scanBtn, true, t('ff.scanning'));
    resultsEl.innerHTML = skeletonHtml(6);
    statusEl.className = 'status';
    statusEl.textContent = t('ff.scanning');

    try {
      const itemIds = pool.map((p) => p.id);
      const [rows, volumes] = await Promise.all([
        fetchPrices(serverAtStart, itemIds, locations, [1]),
        fetchDailyVolume(serverAtStart, itemIds, [dest], [1]),
      ]);

      if (getPrefs().server !== serverAtStart) {
        const srvLabel = SERVERS.find((s) => s.host === getPrefs().server)?.label ?? '';
        resultsEl.innerHTML = emptyStateHtml(t('common.serverChanged'), t('common.serverChangedDetail', { server: srvLabel }));
        statusEl.textContent = '';
        return;
      }

      const byItemCity = new Map<string, PriceRow>();
      rows.forEach((r) => byItemCity.set(`${r.item_id}|${r.city}`, r));

      const fees = getMarketFees(getPrefs().premium, 'order');
      const deductFrac = (fees.salesTax + fees.setupFee) / 100;

      const candidates: FlipCandidate[] = [];
      for (const item of pool) {
        const destRow = byItemCity.get(`${item.id}|${dest}`);
        if (!destRow) continue;

        const sellPrice =
          dest === BLACK_MARKET && destRow.buy_price_max > 0
            ? destRow.buy_price_max
            : destRow.sell_price_min;
        const sellDate =
          dest === BLACK_MARKET && destRow.buy_price_max > 0
            ? destRow.buy_price_max_date
            : destRow.sell_price_min_date;
        if (sellPrice <= 0) continue;

        if (hideStale) {
          const sellAge = ageMinutes(sellDate);
          if (sellAge === null || sellAge > 360) continue;
        }

        let bestBuy: { city: string; price: number; date: string } | null = null;
        for (const c of buyCities) {
          if (c === dest) continue;
          const r = byItemCity.get(`${item.id}|${c}`);
          if (!r || r.sell_price_min <= 0) continue;
          if (hideStale) {
            const bAge = ageMinutes(r.sell_price_min_date);
            if (bAge === null || bAge > 360) continue;
          }
          if (!bestBuy || r.sell_price_min < bestBuy.price) {
            bestBuy = { city: c, price: r.sell_price_min, date: r.sell_price_min_date };
          }
        }
        if (!bestBuy) continue;

        const effectiveDeduct =
          dest === BLACK_MARKET && destRow.buy_price_max > 0
            ? getMarketFees(getPrefs().premium, 'instant').salesTax / 100
            : deductFrac;
        const netSell = sellPrice * (1 - effectiveDeduct);
        const profit = netSell - bestBuy.price;
        const margin = bestBuy.price > 0 ? (profit / bestBuy.price) * 100 : 0;
        const vol = volumes.get(`${item.id}|${dest}|1`);

        candidates.push({
          id: item.id,
          name: item.name,
          enchant: activeEnchant,
          buyCity: bestBuy.city,
          buyPrice: bestBuy.price,
          sellCity: dest,
          sellPrice,
          profit,
          margin,
          date: sellDate,
          vol,
        });
      }

      candidates.sort((a, b) => b.profit - a.profit);

      if (candidates.length === 0) {
        resultsEl.innerHTML = verdictHtml('warn', escapeHtml(t('ff.verdictNone')));
        statusEl.className = 'status err';
        statusEl.textContent = t('ff.verdictNone');
        return;
      }

      const best = candidates[0];
      const verdict =
        best.profit >= 0
          ? verdictHtml(
              'win',
              escapeHtml(
                t('ff.verdictWin', {
                  item: best.name,
                  buyCity: best.buyCity,
                  buy: fmtSilver(best.buyPrice),
                  sellCity: best.sellCity,
                  sell: fmtSilver(best.sellPrice),
                  profit: fmtSilver(best.profit),
                  margin: best.margin.toFixed(1),
                })
              ),
              freshnessHtml(best.date, best.vol, lang),
              `+${fmtSilver(best.profit)} ${t('common.silver')}`
            )
          : verdictHtml('warn', escapeHtml(t('ff.verdictNone')));

      const tbody = candidates
        .map((c, idx) => {
          const cls = c.profit >= 0 ? 'profit-pos' : 'profit-neg';
          return `
            <tr class="${idx === 0 && c.profit >= 0 ? 'best-row' : ''}">
              <td><div style="display:flex; align-items:center; gap:8px;">${itemIconHtml(c.id, c.enchant, 20)}<b>${escapeHtml(c.name)}</b></div></td>
              <td>${fmtSilver(c.buyPrice)} <span style="margin-left:6px;">${cityBadgeHtml(c.buyCity)}</span></td>
              <td>${fmtSilver(c.sellPrice)} <span style="margin-left:6px;">${cityBadgeHtml(c.sellCity)}</span></td>
              <td class="num ${cls}">${c.profit >= 0 ? '+' : ''}${fmtSilver(c.profit)}</td>
              <td class="num ${cls}">${c.margin >= 0 ? '+' : ''}${c.margin.toFixed(1)}%</td>
              <td>${freshnessHtml(c.date, c.vol, lang)}</td>
            </tr>`;
        })
        .join('');

      resultsEl.innerHTML = `
        ${verdict}
        <section class="panel">
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>${escapeHtml(t('ff.colItem'))}</th>
                  <th>${escapeHtml(t('ff.colBuy'))}</th>
                  <th>${escapeHtml(t('ff.colSell'))}</th>
                  <th class="num">${escapeHtml(t('ff.colProfit'))}</th>
                  <th class="num">${escapeHtml(t('ff.colMargin'))}</th>
                  <th>${escapeHtml(t('ff.colFresh'))}</th>
                </tr>
              </thead>
              <tbody>${tbody}</tbody>
            </table>
          </div>
        </section>`;

      statusEl.className = 'status ok';
      statusEl.textContent = t('ff.scannedCount', { n: candidates.length });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('common.fetchError', { msg }));
      statusEl.className = 'status err';
      statusEl.textContent = t('common.fetchError', { msg });
    } finally {
      setBusy(scanBtn, false);
    }
  });

  resultsEl.innerHTML = emptyStateHtml(t('ff.emptyTitle'), t('ff.emptyDetail'));
  return () => {};
}
