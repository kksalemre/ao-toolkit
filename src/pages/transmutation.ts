import { fetchPrices } from '../core/api';
import {
  REFINING_PAIRS,
  buildAlbionItemId,
  fmtSilver,
  getMarketFees,
  solveTransmutationGrid,
  type ResourceKind,
  type TransmuteNodeResult,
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

export function mountTransmutation(container: HTMLElement): () => void {
  const prefs = getPrefs();
  const lang = prefs.lang;

  container.innerHTML = `
    <main class="container">
      <header class="page-head">
        <div>
          <h1 class="page-title">${escapeHtml(t('tm.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('tm.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div class="cmd-grid">
            <div class="field">
              <label for="tmRes">${escapeHtml(t('rf.resource'))}</label>
              <select id="tmRes">
                ${REFINING_PAIRS.map(
                  (p) => `<option value="${p.raw}">${escapeHtml(lang === 'tr' ? p.labelTr.split(' ')[0] : p.raw)}</option>`
                ).join('')}
              </select>
            </div>
            <div class="field">
              <label for="tmMode">${escapeHtml(t('tm.mode'))}</label>
              <select id="tmMode">
                <option value="sell">${escapeHtml(t('tm.modeSell'))}</option>
                <option value="buy">${escapeHtml(t('tm.modeBuy'))}</option>
              </select>
            </div>
            <div class="field">
              <label for="tmCity">${escapeHtml(t('common.city'))}</label>
              <select id="tmCity">
                ${ROYAL_CITIES.map((c) => `<option value="${c}"${c === prefs.favoriteCity ? ' selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <div class="field" style="max-width:120px;">
              <label for="tmQty">${escapeHtml(t('common.qty'))}</label>
              <input type="number" id="tmQty" value="100" min="1" max="10000" step="10">
            </div>
            <div class="field" style="max-width:140px;">
              <label for="tmStation">${escapeHtml(t('common.stationRate'))}</label>
              <input type="number" id="tmStation" value="400" min="0" step="25">
            </div>
            <div class="field" style="max-width:130px;">
              <label for="tmMult">${escapeHtml(t('tm.globalMult'))}</label>
              <input type="number" id="tmMult" value="1" min="0.5" max="2" step="0.05">
            </div>
          </div>

          <div class="cmd-footer">
            <button class="btn btn--primary" id="tmCalcBtn" type="button">${escapeHtml(t('tm.btnCalc'))}</button>
            <div class="status" id="tmStatus" aria-live="polite"></div>
          </div>
        </section>

        <div class="workspace-stack" id="tmResults"></div>
      </div>
    </main>
    ${footerHtml()}
  `;

  const resEl = container.querySelector<HTMLSelectElement>('#tmRes')!;
  const modeEl = container.querySelector<HTMLSelectElement>('#tmMode')!;
  const cityEl = container.querySelector<HTMLSelectElement>('#tmCity')!;
  const qtyEl = container.querySelector<HTMLInputElement>('#tmQty')!;
  const stationEl = container.querySelector<HTMLInputElement>('#tmStation')!;
  const multEl = container.querySelector<HTMLInputElement>('#tmMult')!;
  const calcBtn = container.querySelector<HTMLButtonElement>('#tmCalcBtn')!;
  const statusEl = container.querySelector<HTMLElement>('#tmStatus')!;
  const resultsEl = container.querySelector<HTMLElement>('#tmResults')!;

  async function runCalc(): Promise<void> {
    const resource = resEl.value as ResourceKind;
    const mode = modeEl.value === 'buy' ? 'buy' : 'sell';
    const city = cityEl.value;
    const qty = Math.max(1, parseInt(qtyEl.value, 10) || 100);
    const stationRate = Math.max(0, parseFloat(stationEl.value) || 0);
    const globalMult = Math.max(0.1, parseFloat(multEl.value) || 1);
    const fees = getMarketFees(getPrefs().premium, 'order');
    const sellDeductFrac = (fees.salesTax + fees.setupFee) / 100;

    const tiers = [4, 5, 6, 7, 8];
    const enchants = resource === 'ROCK' ? [0] : [0, 1, 2, 3, 4];
    const itemIds: string[] = [];
    for (const tr of tiers) {
      for (const e of enchants) {
        itemIds.push(buildAlbionItemId(`T${tr}_${resource}`, e));
      }
    }

    const serverAtStart = getPrefs().server;
    setBusy(calcBtn, true, t('cp.calculating'));
    resultsEl.innerHTML = skeletonHtml(5);
    statusEl.className = 'status';
    statusEl.textContent = t('cp.calculating');

    try {
      const rows = await fetchPrices(serverAtStart, itemIds, [city], [1]);

      if (getPrefs().server !== serverAtStart) {
        const srvLabel = SERVERS.find((s) => s.host === getPrefs().server)?.label ?? '';
        resultsEl.innerHTML = emptyStateHtml(t('common.serverChanged'), t('common.serverChangedDetail', { server: srvLabel }));
        statusEl.textContent = '';
        return;
      }

      const marketBuy = new Map<string, number>();
      const marketSell = new Map<string, number>();
      for (const r of rows) {
        if (r.sell_price_min > 0) {
          marketBuy.set(r.item_id, r.sell_price_min);
          marketSell.set(r.item_id, r.sell_price_min);
        }
      }

      const solved = solveTransmutationGrid({
        resource,
        marketBuy,
        marketSell,
        stationRate,
        globalMult,
        sellDeductFrac,
      });

      const byKey = new Map<string, TransmuteNodeResult>();
      solved.forEach((n) => byKey.set(`${n.tier}.${n.enchant}`, n));

      let bestNode: TransmuteNodeResult | null = null;
      let bestMetric = -Infinity;
      for (const n of solved) {
        if (n.steps === 0) continue;
        const val = mode === 'sell' ? n.profit : n.saving;
        if (val !== null && val > bestMetric) {
          bestMetric = val;
          bestNode = n;
        }
      }

      let verdict = '';
      if (!bestNode || bestMetric <= 0) {
        verdict = verdictHtml('warn', escapeHtml(t('tm.verdictNone')), cityBadgeHtml(city));
      } else {
        const totalMetric = bestMetric * qty;
        const pathStr = bestNode.path.join(' → ');
        verdict = verdictHtml(
          'win',
          escapeHtml(
            mode === 'sell'
              ? t('tm.verdictSell', { path: pathStr, qty, profit: fmtSilver(totalMetric) })
              : t('tm.verdictBuy', { path: pathStr, qty, saving: fmtSilver(totalMetric) })
          ),
          cityBadgeHtml(city),
          `+${fmtSilver(totalMetric)} ${t('common.silver')}`
        );
      }

      const tbody = tiers
        .map((tr) => {
          const cells = enchants
            .map((e) => {
              const node = byKey.get(`${tr}.${e}`);
              if (!node || !Number.isFinite(node.bestCost)) {
                return `<td class="num profit-na">—</td>`;
              }
              const metric = mode === 'sell' ? node.profit : node.saving;
              const isTransmuted = node.steps > 0;
              const totalVal = metric !== null ? metric * qty : null;
              const cls = totalVal === null ? 'profit-na' : totalVal > 0 ? 'profit-pos' : 'profit-neg';
              return `
                <td class="num cell-stack${bestNode === node && bestMetric > 0 ? ' best-row' : ''}">
                  <div style="display:flex; align-items:center; justify-content:flex-end; gap:5px;">
                    ${itemIconHtml(node.id, e, 16)}
                    <span class="${cls}">${totalVal !== null ? `${totalVal >= 0 ? '+' : ''}${fmtSilver(totalVal)}` : '—'}</span>
                  </div>
                  <div class="cell-sell">${escapeHtml(isTransmuted ? node.path.join('→') : t('tm.directBuy'))} · ${fmtSilver(node.bestCost)}</div>
                </td>`;
            })
            .join('');
          return `<tr><td><b>T${tr}</b></td>${cells}</tr>`;
        })
        .join('');

      resultsEl.innerHTML = `
        ${verdict}
        <section class="panel">
          <div class="panel-head"><h2 class="eyebrow">${escapeHtml(t('tm.matrixTitle'))}</h2></div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>${escapeHtml(t('common.tier'))}</th>
                  ${enchants.map((e) => `<th class="num">.${e}</th>`).join('')}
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
  resultsEl.innerHTML = emptyStateHtml(t('tm.emptyTitle'), t('tm.emptyDetail'));

  return () => {};
}
