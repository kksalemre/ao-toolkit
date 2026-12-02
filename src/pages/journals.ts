import { fetchPrices } from '../core/api';
import {
  JOURNAL_LABORER_CONFIGS,
  NPC_EMPTY_JOURNAL_PRICE,
  defaultJournalYieldPct,
  fmtSilver,
  getMarketFees,
} from '../core/economy';
import { t } from '../core/i18n';
import { getPrefs } from '../core/prefs';
import { ROYAL_CITIES, SERVERS } from '../core/types';
import {
  cityBadgeHtml,
  emptyStateHtml,
  escapeHtml,
  footerHtml,
  itemIconHtml,
  setBusy,
  skeletonHtml,
  verdictHtml,
} from '../ui/components';

const TIERS = [4, 5, 6, 7, 8] as const;

export function mountJournals(container: HTMLElement): () => void {
  const prefs = getPrefs();
  const lang = prefs.lang;

  container.innerHTML = `
    <main class="container">
      <header class="page-head">
        <div>
          <h1 class="page-title">${escapeHtml(t('jn.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('jn.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div class="cmd-grid">
            <div class="field">
              <label for="jnMode">${escapeHtml(t('jn.mode'))}</label>
              <select id="jnMode">
                <option value="buy_full">${escapeHtml(t('jn.modeBuyFull'))}</option>
                <option value="fill_run">${escapeHtml(t('jn.modeFillRun'))}</option>
                <option value="fill_sell">${escapeHtml(t('jn.modeFillSell'))}</option>
              </select>
            </div>
            <div class="field">
              <label for="jnCity">${escapeHtml(t('common.city'))}</label>
              <select id="jnCity">
                ${ROYAL_CITIES.map((c) => `<option value="${c}"${c === prefs.favoriteCity ? ' selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <div class="field" style="max-width:120px;">
              <label for="jnQty">${escapeHtml(t('common.qty'))}</label>
              <input type="number" id="jnQty" value="10" min="1" max="1000" step="1">
            </div>
            <div class="field" style="max-width:150px;">
              <label for="jnYield">${escapeHtml(t('jn.yieldPct'))}</label>
              <input type="number" id="jnYield" value="" placeholder="Auto (150%)" min="50" max="200" step="2.5">
            </div>
            <div class="field">
              <label for="jnSellMode">${escapeHtml(t('cp.sellMode'))}</label>
              <select id="jnSellMode">
                <option value="order">${escapeHtml(t('cp.sellOrder'))}</option>
                <option value="instant">${escapeHtml(t('cp.sellInstant'))}</option>
              </select>
            </div>
          </div>

          <div class="cmd-footer">
            <button class="btn btn--primary" id="jnCalcBtn" type="button">${escapeHtml(t('jn.btnCalc'))}</button>
            <div class="status" id="jnStatus" aria-live="polite"></div>
          </div>
        </section>

        <div class="workspace-stack" id="jnResults"></div>
      </div>
    </main>
    ${footerHtml()}
  `;

  const modeEl = container.querySelector<HTMLSelectElement>('#jnMode')!;
  const cityEl = container.querySelector<HTMLSelectElement>('#jnCity')!;
  const qtyEl = container.querySelector<HTMLInputElement>('#jnQty')!;
  const yieldEl = container.querySelector<HTMLInputElement>('#jnYield')!;
  const sellModeEl = container.querySelector<HTMLSelectElement>('#jnSellMode')!;
  const calcBtn = container.querySelector<HTMLButtonElement>('#jnCalcBtn')!;
  const statusEl = container.querySelector<HTMLElement>('#jnStatus')!;
  const resultsEl = container.querySelector<HTMLElement>('#jnResults')!;

  async function runCalc(): Promise<void> {
    const mode = modeEl.value as 'buy_full' | 'fill_run' | 'fill_sell';
    const city = cityEl.value;
    const qty = Math.max(1, parseInt(qtyEl.value, 10) || 10);
    const customYield = parseFloat(yieldEl.value);
    const sellMode = sellModeEl.value === 'instant' ? 'instant' : 'order';
    const fees = getMarketFees(getPrefs().premium, sellMode);
    const deductFrac = (fees.salesTax + fees.setupFee) / 100;

    const allIds = new Set<string>();
    for (const cfg of JOURNAL_LABORER_CONFIGS) {
      for (const tier of TIERS) {
        allIds.add(`T${tier}_JOURNAL_${cfg.key}_EMPTY`);
        allIds.add(`T${tier}_JOURNAL_${cfg.key}_FULL`);
        cfg.returnMats.forEach((m) => allIds.add(`T${tier}_${m}`));
      }
    }

    const serverAtStart = getPrefs().server;
    setBusy(calcBtn, true, t('cp.calculating'));
    resultsEl.innerHTML = skeletonHtml(7);
    statusEl.className = 'status';
    statusEl.textContent = t('cp.calculating');

    try {
      const rows = await fetchPrices(serverAtStart, [...allIds], [city], [1]);

      if (getPrefs().server !== serverAtStart) {
        const srvLabel = SERVERS.find((s) => s.host === getPrefs().server)?.label ?? '';
        resultsEl.innerHTML = emptyStateHtml(t('common.serverChanged'), t('common.serverChangedDetail', { server: srvLabel }));
        statusEl.textContent = '';
        return;
      }

      const sellMin = new Map<string, number>();
      const buyMax = new Map<string, number>();
      for (const r of rows) {
        if (r.sell_price_min > 0) sellMin.set(r.item_id, r.sell_price_min);
        if (r.buy_price_max > 0) buyMax.set(r.item_id, r.buy_price_max);
      }

      const getMatSellPrice = (id: string) =>
        sellMode === 'instant' ? buyMax.get(id) ?? 0 : sellMin.get(id) ?? 0;

      interface CellData {
        profit: number | null;
        perJournal: number | null;
        emptyCost: number;
        fullPrice: number;
      }

      let best: { cfgLabel: string; tier: number; profit: number } | null = null;
      const matrix = new Map<string, CellData>();

      for (const cfg of JOURNAL_LABORER_CONFIGS) {
        const cfgLabel = lang === 'tr' ? cfg.labelTr : cfg.labelEn;
        for (const tier of TIERS) {
          const emptyId = `T${tier}_JOURNAL_${cfg.key}_EMPTY`;
          const fullId = `T${tier}_JOURNAL_${cfg.key}_FULL`;
          const npcEmpty = NPC_EMPTY_JOURNAL_PRICE[tier] ?? 0;
          const mktEmpty = sellMin.get(emptyId) ?? 0;
          const emptyCost = mktEmpty > 0 ? Math.min(npcEmpty, mktEmpty) : npcEmpty;
          const fullBuy = sellMin.get(fullId) ?? 0;
          const fullSell = getMatSellPrice(fullId);

          const yieldPct =
            Number.isFinite(customYield) && customYield > 0
              ? customYield
              : defaultJournalYieldPct(cfg.category, tier);
          const baseUnits = cfg.baseUnitsAt100[tier] ?? 0;

          // Average returned material price across the laborer's pool
          const matPrices = cfg.returnMats
            .map((m) => getMatSellPrice(`T${tier}_${m}`))
            .filter((p) => p > 0);
          const avgMatPrice =
            matPrices.length > 0 ? matPrices.reduce((s, p) => s + p, 0) / matPrices.length : 0;

          let perJournal: number | null = null;
          if (mode === 'buy_full') {
            if (fullBuy > 0 && avgMatPrice > 0) {
              const grossLoot = baseUnits * (yieldPct / 100) * avgMatPrice;
              const emptyBack = (mktEmpty > 0 ? Math.min(npcEmpty, mktEmpty) : npcEmpty) * (1 - deductFrac);
              perJournal = grossLoot * (1 - deductFrac) + emptyBack - fullBuy;
            }
          } else if (mode === 'fill_run') {
            if (avgMatPrice > 0) {
              const grossLoot = baseUnits * (yieldPct / 100) * avgMatPrice;
              // Empty journal is returned and reused, so cost is zeroed after initial buy; reflect net loot value
              perJournal = grossLoot * (1 - deductFrac);
            }
          } else {
            if (fullSell > 0) {
              perJournal = fullSell * (1 - deductFrac) - emptyCost;
            }
          }

          const totalProfit = perJournal !== null ? perJournal * qty : null;
          if (totalProfit !== null && (!best || totalProfit > best.profit)) {
            best = { cfgLabel, tier, profit: totalProfit };
          }
          matrix.set(`${cfg.key}|${tier}`, {
            profit: totalProfit,
            perJournal,
            emptyCost,
            fullPrice: mode === 'fill_sell' ? fullSell : fullBuy,
          });
        }
      }

      if (!best) {
        resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('jn.verdictNone'));
        statusEl.className = 'status err';
        statusEl.textContent = t('jn.verdictNone');
        return;
      }

      const verdict =
        best.profit >= 0
          ? verdictHtml(
              'win',
              escapeHtml(
                t('jn.verdictWin', {
                  tier: best.tier,
                  laborer: best.cfgLabel,
                  city,
                  qty,
                  profit: fmtSilver(best.profit),
                })
              ),
              cityBadgeHtml(city),
              `+${fmtSilver(best.profit)} ${t('common.silver')}`
            )
          : verdictHtml('warn', escapeHtml(t('jn.verdictNone')), cityBadgeHtml(city));

      const tbody = JOURNAL_LABORER_CONFIGS.map((cfg) => {
        const cfgLabel = lang === 'tr' ? cfg.labelTr : cfg.labelEn;
        const cells = TIERS.map((tier) => {
          const cell = matrix.get(`${cfg.key}|${tier}`);
          if (!cell || cell.profit === null || cell.perJournal === null) {
            return `<td class="num profit-na">—</td>`;
          }
          const cls = cell.profit >= 0 ? 'profit-pos' : 'profit-neg';
          const isBest = best && best.cfgLabel === cfgLabel && best.tier === tier && best.profit > 0;
          return `
            <td class="num cell-stack${isBest ? ' best-row' : ''}">
              <div class="${cls}">${cell.profit >= 0 ? '+' : ''}${fmtSilver(cell.profit)}</div>
              <div class="cell-sell">${fmtSilver(cell.perJournal)}/ea</div>
            </td>`;
        }).join('');
        return `
          <tr>
            <td>
              <div style="display:flex; align-items:center; gap:7px;">
                ${itemIconHtml(`T5_JOURNAL_${cfg.key}_FULL`, 0, 18)}
                <b>${escapeHtml(cfgLabel)}</b>
              </div>
            </td>
            ${cells}
          </tr>`;
      }).join('');

      resultsEl.innerHTML = `
        ${verdict}
        <section class="panel">
          <div class="panel-head"><h2 class="eyebrow">${escapeHtml(t('jn.matrixTitle'))}</h2></div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>${escapeHtml(t('jn.colLaborer'))}</th>
                  ${TIERS.map((tr) => `<th class="num">T${tr}</th>`).join('')}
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
      setBusy(calcBtn, false);
    }
  }

  calcBtn.addEventListener('click', () => void runCalc());
  resultsEl.innerHTML = emptyStateHtml(t('jn.emptyTitle'), t('jn.emptyDetail'));

  return () => {};
}
