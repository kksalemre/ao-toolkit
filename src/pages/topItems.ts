import { fetchHistoryStats, type HistoryItemSummary } from '../core/api';
import { ITEM_BY_ID } from '../core/catalog';
import { buildAlbionItemId, fmtSilver } from '../core/economy';
import { t } from '../core/i18n';
import { getPrefs } from '../core/prefs';
import { BLACK_MARKET, ROYAL_CITIES, SERVERS } from '../core/types';
import {
  emptyStateHtml,
  escapeHtml,
  footerHtml,
  itemIconHtml,
  pillBarHtml,
  setBusy,
  skeletonHtml,
  verdictHtml,
} from '../ui/components';

const TOP_POOLS: Record<string, ReadonlyArray<string>> = {
  weapons: [
    'MAIN_RAPIER_MORGANA', '2H_CLEAVER_HELL', 'MAIN_AXE', '2H_BOW_KEEPER',
    '2H_DUALSICKLE_UNDEAD', '2H_ICEGAUNTLETS_HELL', '2H_INFERNOSTAFF_MORGANA',
    'MAIN_1HCROSSBOW', 'MAIN_SWORD', '2H_DUALSWORD', 'MAIN_CURSEDSTAFF',
    'MAIN_HOLYSTAFF', 'MAIN_NATURESTAFF', '2H_QUARTERSTAFF', 'MAIN_SPEAR',
  ],
  armor: [
    'ARMOR_LEATHER_SET2', 'ARMOR_CLOTH_SET2', 'ARMOR_LEATHER_SET3',
    'ARMOR_PLATE_SET1', 'ARMOR_CLOTH_ROYAL', 'HEAD_PLATE_SET2',
    'HEAD_LEATHER_SET2', 'HEAD_CLOTH_SET1', 'SHOES_PLATE_SET1',
    'SHOES_CLOTH_SET2', 'SHOES_LEATHER_SET3', 'HEAD_CLOTH_ROYAL',
  ],
  bagsCapes: [
    'BAG', 'BAG_INSIGHT', 'CAPE', 'CAPEITEM_FW_MARTLOCK', 'CAPEITEM_FW_LYMHURST',
    'CAPEITEM_FW_THETFORD', 'CAPEITEM_FW_FORTSTERLING', 'CAPEITEM_FW_BRIDGEWATCH',
    'CAPEITEM_UNDEAD', 'CAPEITEM_DEMON',
  ],
  consumables: [
    'T7_MEAL_OMELETTE', 'T8_MEAL_STEW', 'T7_MEAL_ROAST', 'T6_POTION_HEAL',
    'T7_POTION_STONESKIN', 'T6_POTION_ENERGY', 'T5_POTION_REVIVE', 'T8_MEAL_SOUP',
  ],
  resources: ['PLANKS', 'METALBAR', 'CLOTH', 'LEATHER', 'STONEBLOCK', 'WOOD', 'ORE', 'FIBER', 'HIDE'],
};

interface TopRow {
  id: string;
  name: string;
  enchant: number;
  summary: HistoryItemSummary;
}

export function mountTopItems(container: HTMLElement): () => void {
  let activeTier = 6;
  let activeEnchant = 0;

  const tierPills = [4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: `T${n}` }));
  const enchPills = [0, 1, 2, 3].map((n) => ({ value: String(n), label: `.${n}` }));

  container.innerHTML = `
    <main class="container">
      <header class="page-head">
        <div>
          <h1 class="page-title">${escapeHtml(t('ti.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('ti.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div class="cmd-grid">
            <div class="field">
              <label for="tiPool">${escapeHtml(t('ti.pool'))}</label>
              <select id="tiPool">
                <option value="all">${escapeHtml(t('ti.poolAll'))}</option>
                <option value="weapons">${escapeHtml(t('ff.catWeapons'))}</option>
                <option value="armor">${escapeHtml(t('ff.catArmor'))}</option>
                <option value="bagsCapes">${escapeHtml(t('ff.catBagsCapes'))}</option>
                <option value="consumables">${escapeHtml(t('ti.poolConsumables'))}</option>
                <option value="resources">${escapeHtml(t('ff.catResources'))}</option>
              </select>
            </div>
            <div class="field">
              <span class="label">${escapeHtml(t('common.tier'))}</span>
              ${pillBarHtml(tierPills, String(activeTier), 'tiTierPills', 'tier')}
            </div>
            <div class="field">
              <span class="label">${escapeHtml(t('common.enchant'))}</span>
              ${pillBarHtml(enchPills, String(activeEnchant), 'tiEnchPills', 'ench')}
            </div>
            <div class="field">
              <label for="tiMarket">${escapeHtml(t('ti.market'))}</label>
              <select id="tiMarket">
                <option value="ALL_ROYALS">${escapeHtml(t('ff.allRoyals'))}</option>
                <option value="${BLACK_MARKET}">${BLACK_MARKET}</option>
                ${ROYAL_CITIES.map((c) => `<option value="${c}">${c}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="tiDays">${escapeHtml(t('ti.days'))}</label>
              <select id="tiDays">
                <option value="1">1d</option>
                <option value="7" selected>7d</option>
                <option value="14">14d</option>
              </select>
            </div>
            <div class="field">
              <label for="tiSort">${escapeHtml(t('ti.sortBy'))}</label>
              <select id="tiSort">
                <option value="silver">${escapeHtml(t('ti.sortSilver'))}</option>
                <option value="qty">${escapeHtml(t('ti.sortAmount'))}</option>
              </select>
            </div>
          </div>

          <div class="cmd-footer">
            <button class="btn btn--primary" id="tiScanBtn" type="button">${escapeHtml(t('ti.btnScan'))}</button>
            <div class="status" id="tiStatus" aria-live="polite"></div>
          </div>
        </section>

        <div class="workspace-stack" id="tiResults"></div>
      </div>
    </main>
    ${footerHtml()}
  `;

  const poolEl = container.querySelector<HTMLSelectElement>('#tiPool')!;
  const tierBarEl = container.querySelector<HTMLElement>('#tiTierPills')!;
  const enchBarEl = container.querySelector<HTMLElement>('#tiEnchPills')!;
  const marketEl = container.querySelector<HTMLSelectElement>('#tiMarket')!;
  const daysEl = container.querySelector<HTMLSelectElement>('#tiDays')!;
  const sortEl = container.querySelector<HTMLSelectElement>('#tiSort')!;
  const scanBtn = container.querySelector<HTMLButtonElement>('#tiScanBtn')!;
  const statusEl = container.querySelector<HTMLElement>('#tiStatus')!;
  const resultsEl = container.querySelector<HTMLElement>('#tiResults')!;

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

  async function runScan(): Promise<void> {
    const poolKey = poolEl.value;
    const days = parseInt(daysEl.value, 10) || 7;
    const sortBy = sortEl.value;
    const locations = marketEl.value === 'ALL_ROYALS' ? [...ROYAL_CITIES] : [marketEl.value];
    const ench = activeEnchant;

    const rawBaseList: string[] =
      poolKey === 'all'
        ? [...TOP_POOLS.weapons.slice(0, 10), ...TOP_POOLS.armor.slice(0, 8), ...TOP_POOLS.bagsCapes.slice(0, 6), ...TOP_POOLS.resources.slice(0, 5)]
        : [...(TOP_POOLS[poolKey] ?? [])];

    const items: Array<{ id: string; name: string; enchant: number }> = [];
    const seen = new Set<string>();
    for (const token of rawBaseList) {
      const isFullConsumable = /^T\d+_/.test(token);
      const baseId = isFullConsumable ? token : `T${activeTier}_${token}`;
      const actualEnch = isFullConsumable ? 0 : ench;
      const fullId = buildAlbionItemId(baseId, actualEnch);
      if (seen.has(fullId)) continue;
      seen.add(fullId);
      const entry = ITEM_BY_ID.get(baseId);
      const name = (entry?.en ?? baseId) + (actualEnch > 0 ? ` .${actualEnch}` : '');
      items.push({ id: fullId, name, enchant: actualEnch });
    }

    const serverAtStart = getPrefs().server;
    setBusy(scanBtn, true, t('ti.scanning'));
    resultsEl.innerHTML = skeletonHtml(6);
    statusEl.className = 'status';
    statusEl.textContent = t('ti.scanning');

    try {
      const statsMap = await fetchHistoryStats(
        serverAtStart,
        items.map((i) => i.id),
        locations,
        [1, 2, 3, 4, 5],
        days
      );

      if (getPrefs().server !== serverAtStart) {
        const srvLabel = SERVERS.find((s) => s.host === getPrefs().server)?.label ?? '';
        resultsEl.innerHTML = emptyStateHtml(t('common.serverChanged'), t('common.serverChangedDetail', { server: srvLabel }));
        statusEl.textContent = '';
        return;
      }

      const rows: TopRow[] = [];
      for (const it of items) {
        const summary = statsMap.get(it.id);
        if (!summary || summary.dailyQty <= 0) continue;
        rows.push({ id: it.id, name: it.name, enchant: it.enchant, summary });
      }

      rows.sort((a, b) =>
        sortBy === 'qty'
          ? b.summary.dailyQty - a.summary.dailyQty
          : b.summary.dailySilver - a.summary.dailySilver
      );

      if (rows.length === 0) {
        resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('ti.emptyDetail'));
        statusEl.className = 'status err';
        statusEl.textContent = t('common.noData');
        return;
      }

      const top = rows[0];
      const verdict = verdictHtml(
        'win',
        escapeHtml(
          t('ti.verdictWin', {
            item: top.name,
            qty: fmtSilver(top.summary.dailyQty),
            silver: fmtSilver(top.summary.dailySilver),
            avg: fmtSilver(top.summary.avgPrice),
          })
        ),
        `<span class="mono">${days}d · ${escapeHtml(marketEl.value === 'ALL_ROYALS' ? t('ff.allRoyals') : marketEl.value)}</span>`,
        `${fmtSilver(top.summary.dailySilver)} ${t('common.silver')}`
      );

      const tbody = rows
        .map(
          (r, idx) => `
          <tr${idx === 0 ? ' class="best-row"' : ''}>
            <td class="mono">${idx + 1}</td>
            <td><div style="display:flex; align-items:center; gap:8px;">${itemIconHtml(r.id, r.enchant, 20)}<b>${escapeHtml(r.name)}</b></div></td>
            <td class="num pos"><b>${fmtSilver(r.summary.dailySilver)}</b></td>
            <td class="num">${fmtSilver(r.summary.dailyQty)}</td>
            <td class="num">${fmtSilver(r.summary.avgPrice)}</td>
            <td><a class="btn btn--secondary btn--sm" href="#/price-check?item=${encodeURIComponent(r.id)}&ench=${r.enchant}&name=${encodeURIComponent(r.name)}">${escapeHtml(t('nav.priceCheck'))} →</a></td>
          </tr>`
        )
        .join('');

      resultsEl.innerHTML = `
        ${verdict}
        <section class="panel">
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>${escapeHtml(t('ff.colItem'))}</th>
                  <th class="num">${escapeHtml(t('ti.colDailyVol'))}</th>
                  <th class="num">${escapeHtml(t('ti.colDailyQty'))}</th>
                  <th class="num">${escapeHtml(t('ti.colAvgPrice'))}</th>
                  <th>${escapeHtml(t('ti.colAction'))}</th>
                </tr>
              </thead>
              <tbody>${tbody}</tbody>
            </table>
          </div>
        </section>`;

      statusEl.className = 'status ok';
      statusEl.textContent = t('common.recordsFound', { n: rows.length });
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
  resultsEl.innerHTML = emptyStateHtml(t('ti.emptyTitle'), t('ti.emptyDetail'));

  return () => {};
}
