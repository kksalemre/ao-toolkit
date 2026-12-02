import { fetchPrices } from '../core/api';
import { CRAFTABLE_BY_TYPE, RECIPES, getEnchantedRecipeIngredients } from '../core/catalog';
import {
  SALVAGE_MAT_RETURN_RATE,
  ageMinutes,
  buildAlbionItemId,
  calcSalvageSilverReturn,
  calcStationFeeSilver,
  estimateCraftItemValue,
  fmtSilver,
  getMarketFees,
} from '../core/economy';
import { t, trTerm } from '../core/i18n';
import { getPrefs } from '../core/prefs';
import { QUALITY_LABELS, ROYAL_CITIES, SERVERS, type PriceRow } from '../core/types';
import {
  cityBadgeHtml,
  emptyStateHtml,
  escapeHtml,
  footerHtml,
  freshnessHtml,
  itemIconHtml,
  pillBarHtml,
  setBusy,
  skeletonHtml,
  verdictHtml,
} from '../ui/components';

const SALVAGE_CATS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'WEAPON', label: 'Weapon' },
  { key: 'ARMOR', label: 'Armor' },
  { key: 'HEAD', label: 'Head' },
  { key: 'SHOES', label: 'Shoes' },
  { key: 'BAG', label: 'Bag' },
  { key: 'CAPE', label: 'Cape' },
  { key: 'OFF', label: 'Off-hand' },
];

interface SalvageRow {
  id: string;
  name: string;
  enchant: number;
  buyRow: PriceRow;
  matReturn: number;
  silverReturn: number;
  stationFee: number;
  netReturn: number;
  profit: number;
  margin: number;
}

export function mountSalvage(container: HTMLElement): () => void {
  const prefs = getPrefs();
  const lang = prefs.lang;
  let activeTier = 5;
  let activeEnchant = 0;

  const tierPills = [4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: `T${n}` }));
  const enchPills = [0, 1, 2, 3].map((n) => ({ value: String(n), label: `.${n}` }));

  container.innerHTML = `
    <main class="container">
      <header class="page-head">
        <div>
          <h1 class="page-title">${escapeHtml(t('sv.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('sv.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div class="cmd-grid">
            <div class="field">
              <label for="svCat">${escapeHtml(t('en.category'))}</label>
              <select id="svCat">
                ${SALVAGE_CATS.map((c) => `<option value="${c.key}">${escapeHtml(trTerm(c.label, lang))}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <span class="label">${escapeHtml(t('common.tier'))}</span>
              ${pillBarHtml(tierPills, String(activeTier), 'svTierPills', 'tier')}
            </div>
            <div class="field">
              <span class="label">${escapeHtml(t('common.enchant'))}</span>
              ${pillBarHtml(enchPills, String(activeEnchant), 'svEnchPills', 'ench')}
            </div>
            <div class="field">
              <label for="svCity">${escapeHtml(t('common.city'))}</label>
              <select id="svCity">
                ${ROYAL_CITIES.map((c) => `<option value="${c}"${c === prefs.favoriteCity ? ' selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="svSellMode">${escapeHtml(t('cp.sellMode'))}</label>
              <select id="svSellMode">
                <option value="order">${escapeHtml(t('cp.sellOrder'))}</option>
                <option value="instant">${escapeHtml(t('cp.sellInstant'))}</option>
              </select>
            </div>
            <div class="field">
              <label for="svStation">${escapeHtml(t('common.stationRate'))}</label>
              <input type="number" id="svStation" value="400" min="0" step="25">
            </div>
          </div>

          <div class="cmd-grid" style="margin-top:var(--s-3);">
            <label class="switch-row">
              <span>${escapeHtml(t('sv.onlyProfit'))}</span>
              <input type="checkbox" id="svOnlyProfit" checked>
            </label>
            <label class="switch-row">
              <span>${escapeHtml(t('sv.hideStale'))}</span>
              <input type="checkbox" id="svHideStale" checked>
            </label>
          </div>

          <div class="cmd-footer">
            <button class="btn btn--primary" id="svScanBtn" type="button">${escapeHtml(t('sv.btnScan'))}</button>
            <div class="status" id="svStatus" aria-live="polite"></div>
          </div>
        </section>

        <div class="workspace-stack" id="svResults"></div>
      </div>
    </main>
    ${footerHtml()}
  `;

  const catEl = container.querySelector<HTMLSelectElement>('#svCat')!;
  const tierBarEl = container.querySelector<HTMLElement>('#svTierPills')!;
  const enchBarEl = container.querySelector<HTMLElement>('#svEnchPills')!;
  const cityEl = container.querySelector<HTMLSelectElement>('#svCity')!;
  const sellModeEl = container.querySelector<HTMLSelectElement>('#svSellMode')!;
  const stationEl = container.querySelector<HTMLInputElement>('#svStation')!;
  const onlyProfitEl = container.querySelector<HTMLInputElement>('#svOnlyProfit')!;
  const hideStaleEl = container.querySelector<HTMLInputElement>('#svHideStale')!;
  const scanBtn = container.querySelector<HTMLButtonElement>('#svScanBtn')!;
  const statusEl = container.querySelector<HTMLElement>('#svStatus')!;
  const resultsEl = container.querySelector<HTMLElement>('#svResults')!;

  function syncPills(): void {
    tierBarEl.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tier === String(activeTier));
    });
    enchBarEl.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((b) => {
      b.classList.toggle('active', b.dataset.ench === String(activeEnchant));
    });
  }

  tierBarEl.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTier = parseInt(btn.dataset.tier ?? '5', 10);
      syncPills();
    });
  });
  enchBarEl.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeEnchant = parseInt(btn.dataset.ench ?? '0', 10) || 0;
      syncPills();
    });
  });

  async function runScan(): Promise<void> {
    const cat = catEl.value;
    const city = cityEl.value;
    const sellMode = sellModeEl.value === 'instant' ? 'instant' : 'order';
    const fees = getMarketFees(getPrefs().premium, sellMode);
    const deductFrac = (fees.salesTax + fees.setupFee) / 100;
    const stationRate = Math.max(0, parseFloat(stationEl.value) || 0);

    const pool = (CRAFTABLE_BY_TYPE.get(cat) ?? [])
      .filter((i) => i.tier === activeTier && RECIPES[i.id])
      .slice(0, 24);

    if (pool.length === 0) {
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('sv.verdictNone'));
      return;
    }

    const matIdSet = new Set<string>();
    const targetIds: string[] = [];
    for (const item of pool) {
      targetIds.push(buildAlbionItemId(item.id, activeEnchant));
      getEnchantedRecipeIngredients(RECIPES[item.id], activeEnchant).forEach((ing) => matIdSet.add(ing.id));
    }

    const serverAtStart = getPrefs().server;
    setBusy(scanBtn, true, t('ff.scanning'));
    resultsEl.innerHTML = skeletonHtml(6);
    statusEl.className = 'status';
    statusEl.textContent = t('ff.scanning');

    try {
      const [itemRows, matRows] = await Promise.all([
        fetchPrices(serverAtStart, targetIds, [city], [1, 2, 3, 4]),
        fetchPrices(serverAtStart, [...matIdSet], [city], [1]),
      ]);

      if (getPrefs().server !== serverAtStart) {
        const srvLabel = SERVERS.find((s) => s.host === getPrefs().server)?.label ?? '';
        resultsEl.innerHTML = emptyStateHtml(t('common.serverChanged'), t('common.serverChangedDetail', { server: srvLabel }));
        statusEl.textContent = '';
        return;
      }

      const matPrices = new Map<string, number>();
      matRows.forEach((r) => {
        const price = sellMode === 'instant' ? r.buy_price_max : r.sell_price_min;
        if (price > 0) matPrices.set(r.item_id, price);
      });

      const cheapestByItem = new Map<string, PriceRow>();
      for (const r of itemRows) {
        if (r.sell_price_min <= 0) continue;
        if (hideStaleEl.checked) {
          const mins = ageMinutes(r.sell_price_min_date);
          if (mins === null || mins > 360) continue;
        }
        const prev = cheapestByItem.get(r.item_id);
        if (!prev || r.sell_price_min < prev.sell_price_min) {
          cheapestByItem.set(r.item_id, r);
        }
      }

      const hits: SalvageRow[] = [];
      for (const item of pool) {
        const fullId = buildAlbionItemId(item.id, activeEnchant);
        const buyRow = cheapestByItem.get(fullId);
        if (!buyRow) continue;

        const ings = getEnchantedRecipeIngredients(RECIPES[item.id], activeEnchant);
        let matReturnGross = 0;
        let missingMat = false;
        for (const ing of ings) {
          const mp = matPrices.get(ing.id) ?? 0;
          if (mp <= 0) {
            missingMat = true;
            break;
          }
          matReturnGross += mp * ing.count * SALVAGE_MAT_RETURN_RATE;
        }
        if (missingMat) continue;

        const refinedMatCount = ings.filter((i) => i.ret).reduce((s, i) => s + i.count, 0);
        const itemVal = estimateCraftItemValue(refinedMatCount, item.tier, activeEnchant);
        const silverReturn = calcSalvageSilverReturn(itemVal);
        const stationFee = calcStationFeeSilver(itemVal, stationRate);
        const netReturn = matReturnGross * (1 - deductFrac) + silverReturn - stationFee;
        const profit = netReturn - buyRow.sell_price_min;

        if (onlyProfitEl.checked && profit <= 0) continue;

        hits.push({
          id: fullId,
          name: `${item.en}${activeEnchant > 0 ? ` .${activeEnchant}` : ''}`,
          enchant: activeEnchant,
          buyRow,
          matReturn: matReturnGross,
          silverReturn,
          stationFee,
          netReturn,
          profit,
          margin: (profit / buyRow.sell_price_min) * 100,
        });
      }

      hits.sort((a, b) => b.profit - a.profit);
      if (hits.length === 0) {
        resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('sv.verdictNone'));
        statusEl.className = 'status err';
        statusEl.textContent = t('sv.verdictNone');
        return;
      }

      const top = hits[0];
      const verdict =
        top.profit >= 0
          ? verdictHtml(
              'win',
              escapeHtml(t('sv.verdictWin', { item: top.name, city, profit: fmtSilver(top.profit), margin: top.margin.toFixed(1) })),
              `${cityBadgeHtml(city)} ${freshnessHtml(top.buyRow.sell_price_min_date, undefined, lang)}`,
              `+${fmtSilver(top.profit)} ${t('common.silver')}`
            )
          : verdictHtml('warn', escapeHtml(t('sv.verdictNone')));

      const tbody = hits
        .map((h, idx) => {
          const qLabel = QUALITY_LABELS[h.buyRow.quality]?.[lang] ?? `Q${h.buyRow.quality}`;
          const cls = h.profit >= 0 ? 'profit-pos' : 'profit-neg';
          return `
            <tr${idx === 0 && h.profit >= 0 ? ' class="best-row"' : ''}>
              <td><div style="display:flex; align-items:center; gap:8px;">${itemIconHtml(h.id, h.enchant, 20)}<b>${escapeHtml(h.name)}</b></div></td>
              <td class="num">${fmtSilver(h.buyRow.sell_price_min)} <span class="hint">(${escapeHtml(qLabel)})</span></td>
              <td class="num">${fmtSilver(h.netReturn)} <span class="hint">(${fmtSilver(h.silverReturn)}s)</span></td>
              <td class="num ${cls}">${h.profit >= 0 ? '+' : ''}${fmtSilver(h.profit)}</td>
              <td class="num ${cls}">${h.margin.toFixed(1)}%</td>
              <td>${freshnessHtml(h.buyRow.sell_price_min_date, undefined, lang)}</td>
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
                  <th class="num">${escapeHtml(t('sv.colBuy'))}</th>
                  <th class="num">${escapeHtml(t('sv.colReturn'))}</th>
                  <th class="num">${escapeHtml(t('rf.colProfit'))}</th>
                  <th class="num">${escapeHtml(t('rf.colMargin'))}</th>
                  <th>${escapeHtml(t('pc.colFresh'))}</th>
                </tr>
              </thead>
              <tbody>${tbody}</tbody>
            </table>
          </div>
        </section>`;

      statusEl.className = 'status ok';
      statusEl.textContent = t('common.recordsFound', { n: hits.length });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('common.fetchError', { msg }));
      statusEl.className = 'status err';
      statusEl.textContent = t('common.fetchError', { msg });
    } finally {
      setBusy(scanBtn, false);
    }
  }

  scanBtn.addEventListener('click', () => void runScan());
  resultsEl.innerHTML = emptyStateHtml(t('sv.emptyTitle'), t('sv.emptyDetail'));

  return () => {};
}
