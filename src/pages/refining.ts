import { fetchDailyVolume, fetchPrices } from '../core/api';
import {
  REFINING_BONUS_CITY,
  REFINING_PAIRS,
  REFINING_RECIPES,
  buildAlbionItemId,
  calcReturnRate,
  calcStationFeeSilver,
  estimateRefinedItemValue,
  fmtSilver,
  getMarketFees,
  type RefinedKind,
  type ResourceKind,
} from '../core/economy';
import { t, trTerm } from '../core/i18n';
import { getPrefs } from '../core/prefs';
import { ROYAL_CITIES, SERVERS, type PriceRow } from '../core/types';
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

export function mountRefining(container: HTMLElement): () => void {
  const prefs = getPrefs();
  const lang = prefs.lang;

  let activeTier = 5;
  let activeEnchant = 0;

  const initFees = getMarketFees(prefs.premium, 'order');
  const initRrr = calcReturnRate({ mode: 'refine', bonusCity: true, useFocus: false, dailyBonus: 0 });

  const tierPills = [2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: `T${n}` }));
  const enchPills = [0, 1, 2, 3, 4].map((n) => ({ value: String(n), label: `.${n}` }));

  container.innerHTML = `
    <main class="container">
      <header class="page-head">
        <div>
          <h1 class="page-title">${escapeHtml(t('rf.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('rf.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div class="cmd-grid">
            <div class="field">
              <label for="rfResource">${escapeHtml(t('rf.resource'))}</label>
              <select id="rfResource">
                ${REFINING_PAIRS.map(
                  (p) => `<option value="${p.raw}|${p.refined}">${escapeHtml(lang === 'tr' ? p.labelTr : p.labelEn)}</option>`
                ).join('')}
              </select>
            </div>

            <div class="field">
              <span class="label">${escapeHtml(t('common.tier'))}</span>
              ${pillBarHtml(tierPills, String(activeTier), 'rfTierPills', 'tier')}
            </div>

            <div class="field">
              <span class="label">${escapeHtml(t('common.enchant'))}</span>
              ${pillBarHtml(enchPills, String(activeEnchant), 'rfEnchPills', 'ench')}
            </div>

            <div class="field" style="max-width:130px;">
              <label for="rfQty">${escapeHtml(t('rf.batch'))}</label>
              <input type="number" id="rfQty" value="100" min="1" max="100000" step="1">
            </div>
          </div>

          <div class="cmd-grid" style="margin-top:var(--s-3); align-items:center;">
            <label class="switch-row">
              <span>${escapeHtml(t('rf.useFocus'))} ${helpTipHtml(t('rf.focusHelp'))}</span>
              <input type="checkbox" id="rfFocus">
            </label>
            <div class="inline-meta" id="rfCompactMeta" style="grid-column: span 2;"></div>
          </div>

          <details class="advanced-box">
            <summary>${escapeHtml(t('common.advanced'))}</summary>
            <div class="field" style="margin-bottom:var(--s-3);">
              <label for="rfMode">${escapeHtml(t('rf.modeLabel'))}</label>
              <select id="rfMode"></select>
            </div>
            <div class="field-grid">
              <div class="field">
                <label for="rfHideoutBonus">${escapeHtml(t('common.hideoutBonus'))}</label>
                <select id="rfHideoutBonus">
                  <option value="0">${escapeHtml(t('common.hideoutNone'))}</option>
                  <option value="20">+20% (Q1–Q2)</option>
                  <option value="30">+30% (Q3–Q4)</option>
                  <option value="40">+40% (Q5–Q6 HQ)</option>
                </select>
              </div>
              <div class="field">
                <label for="rfDailyBonus">${escapeHtml(t('common.dailyBonus'))}</label>
                <select id="rfDailyBonus">
                  <option value="0">0%</option>
                  <option value="10">+10%</option>
                  <option value="20">+20%</option>
                </select>
              </div>
              <div class="field">
                <label for="rfRrr">${escapeHtml(t('cp.returnRate'))}</label>
                <input type="number" id="rfRrr" value="${initRrr}" min="0" max="80" step="0.1">
              </div>
              <div class="field">
                <label for="rfStationRate">${escapeHtml(t('common.stationRate'))}</label>
                <input type="number" id="rfStationRate" value="400" min="0" step="25">
              </div>
              <div class="field">
                <label for="rfBuyMode">${escapeHtml(t('rf.buyMode'))}</label>
                <select id="rfBuyMode">
                  <option value="instant">${escapeHtml(t('rf.buyInstant'))}</option>
                  <option value="order">${escapeHtml(t('rf.buyOrder'))}</option>
                </select>
              </div>
              <div class="field">
                <label for="rfSellMode">${escapeHtml(t('cp.sellMode'))}</label>
                <select id="rfSellMode">
                  <option value="order">${escapeHtml(t('cp.sellOrder'))}</option>
                  <option value="instant">${escapeHtml(t('cp.sellInstant'))}</option>
                </select>
              </div>
              <div class="field">
                <label for="rfTax">${escapeHtml(t('cp.sellTax'))}</label>
                <input type="number" id="rfTax" value="${initFees.salesTax}" min="0" max="20" step="0.5">
              </div>
              <div class="field">
                <label for="rfSetup">${escapeHtml(t('cp.setupFee'))}</label>
                <input type="number" id="rfSetup" value="${initFees.setupFee}" min="0" max="10" step="0.5">
              </div>
            </div>
          </details>

          <div class="cmd-footer">
            <button class="btn btn--primary" id="rfFetchBtn" type="button">${escapeHtml(t('rf.btnCalc'))}</button>
            <div class="status" id="rfStatus" aria-live="polite"></div>
          </div>
        </section>

        <div class="workspace-stack" id="rfResults"></div>
      </div>
    </main>
    ${footerHtml()}
  `;

  const resEl = container.querySelector<HTMLSelectElement>('#rfResource')!;
  const tierBarEl = container.querySelector<HTMLElement>('#rfTierPills')!;
  const enchBarEl = container.querySelector<HTMLElement>('#rfEnchPills')!;
  const qtyEl = container.querySelector<HTMLInputElement>('#rfQty')!;
  const modeEl = container.querySelector<HTMLSelectElement>('#rfMode')!;
  const focusEl = container.querySelector<HTMLInputElement>('#rfFocus')!;
  const hideoutEl = container.querySelector<HTMLSelectElement>('#rfHideoutBonus')!;
  const dailyBonusEl = container.querySelector<HTMLSelectElement>('#rfDailyBonus')!;
  const metaEl = container.querySelector<HTMLElement>('#rfCompactMeta')!;
  const rrrEl = container.querySelector<HTMLInputElement>('#rfRrr')!;
  const stationRateEl = container.querySelector<HTMLInputElement>('#rfStationRate')!;
  const buyModeEl = container.querySelector<HTMLSelectElement>('#rfBuyMode')!;
  const sellModeEl = container.querySelector<HTMLSelectElement>('#rfSellMode')!;
  const taxEl = container.querySelector<HTMLInputElement>('#rfTax')!;
  const setupEl = container.querySelector<HTMLInputElement>('#rfSetup')!;
  const fetchBtn = container.querySelector<HTMLButtonElement>('#rfFetchBtn')!;
  const statusEl = container.querySelector<HTMLElement>('#rfStatus')!;
  const resultsEl = container.querySelector<HTMLElement>('#rfResults')!;
  let hasLiveResults = false;

  function getSelection(): {
    rawKind: ResourceKind;
    refinedKind: RefinedKind;
    tier: number;
    enchant: number;
    bonusCity: string;
  } {
    const [rawKind, refinedKind] = resEl.value.split('|') as [ResourceKind, RefinedKind];
    if (activeTier < 4) activeEnchant = 0;

    tierBarEl.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tier === String(activeTier));
    });
    enchBarEl.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((b) => {
      const val = parseInt(b.dataset.ench ?? '0', 10);
      b.disabled = activeTier < 4 && val > 0;
      b.classList.toggle('active', val === activeEnchant);
    });

    return {
      rawKind,
      refinedKind,
      tier: activeTier,
      enchant: activeEnchant,
      bonusCity: REFINING_BONUS_CITY[rawKind],
    };
  }

  function syncModeOptions(): void {
    const { bonusCity } = getSelection();
    const prev = modeEl.value || 'bonus';
    modeEl.innerHTML = `
      <option value="bonus"${prev === 'bonus' ? ' selected' : ''}>${escapeHtml(t('rf.modeBonus', { city: bonusCity }))}</option>
      <option value="local"${prev === 'local' ? ' selected' : ''}>${escapeHtml(t('rf.modeLocal'))}</option>`;
  }

  function syncRrrAndNotes(): void {
    const { refinedKind, tier, enchant, bonusCity } = getSelection();
    const isBonusMode = modeEl.value !== 'local';
    const hideoutBonus = parseInt(hideoutEl.value, 10) || 0;
    const dailyBonus = parseInt(dailyBonusEl.value, 10) || 0;
    const rrr = calcReturnRate({
      mode: 'refine',
      bonusCity: isBonusMode,
      useFocus: focusEl.checked,
      dailyBonus,
      hideoutBonus,
    });
    rrrEl.value = String(rrr);

    const recipe = REFINING_RECIPES[tier];
    const refinedId = buildAlbionItemId(`T${tier}_${refinedKind}`, enchant);
    const catStr = recipe.catalyst > 0 ? t('rf.withCat', { prev: tier - 1 }) : t('rf.noCat');
    metaEl.innerHTML = `${itemIconHtml(refinedId, enchant, 24)}<span>${t('rf.compactMeta', {
      city: escapeHtml(bonusCity),
      rrr,
      tier,
      ench: enchant,
      refined: escapeHtml(trTerm(refinedKind, lang)),
      raw: recipe.raw,
      cat: escapeHtml(catStr),
      focus: recipe.focus,
    })}</span>`;
  }

  function syncFees(): void {
    const mode = sellModeEl.value === 'instant' ? 'instant' : 'order';
    const fees = getMarketFees(getPrefs().premium, mode);
    taxEl.value = String(fees.salesTax);
    setupEl.value = String(fees.setupFee);
  }

  function bestListing(rows: PriceRow[], itemId: string): Map<string, PriceRow> {
    const map = new Map<string, PriceRow>();
    rows
      .filter((r) => r.item_id === itemId && r.sell_price_min > 0)
      .forEach((r) => {
        const prev = map.get(r.city);
        if (!prev || r.sell_price_min < prev.sell_price_min) map.set(r.city, r);
      });
    return map;
  }

  fetchBtn.addEventListener('click', async () => {
    const { rawKind, refinedKind, tier, enchant, bonusCity } = getSelection();
    const recipe = REFINING_RECIPES[tier];
    const qty = Math.max(1, parseInt(qtyEl.value, 10) || 1);
    const isBonusMode = modeEl.value !== 'local';
    const rrrFrac = Math.min(80, Math.max(0, parseFloat(rrrEl.value) || 0)) / 100;
    const stationRate = Math.max(0, parseFloat(stationRateEl.value) || 0);
    const unitStationFee = calcStationFeeSilver(estimateRefinedItemValue(tier, enchant), stationRate);
    const buySetupFrac = buyModeEl.value === 'order' ? 0.025 : 0;
    const sellDeductFrac = ((parseFloat(taxEl.value) || 0) + (parseFloat(setupEl.value) || 0)) / 100;

    const rawId = buildAlbionItemId(`T${tier}_${rawKind}`, enchant);
    const refinedId = buildAlbionItemId(`T${tier}_${refinedKind}`, enchant);
    const catalystId =
      recipe.catalyst > 0
        ? buildAlbionItemId(`T${tier - 1}_${refinedKind}`, tier - 1 >= 4 ? enchant : 0)
        : null;

    const allIds = catalystId ? [rawId, refinedId, catalystId] : [rawId, refinedId];
    const serverAtStart = getPrefs().server;

    setBusy(fetchBtn, true, t('cp.calculating'));
    resultsEl.innerHTML = skeletonHtml(6);
    statusEl.className = 'status';
    statusEl.textContent = t('cp.calculating');

    try {
      const [rows, volumes] = await Promise.all([
        fetchPrices(serverAtStart, allIds, ROYAL_CITIES, [1]),
        fetchDailyVolume(serverAtStart, [refinedId], ROYAL_CITIES, [1]),
      ]);

      if (getPrefs().server !== serverAtStart) {
        const srvLabel = SERVERS.find((s) => s.host === getPrefs().server)?.label ?? '';
        resultsEl.innerHTML = emptyStateHtml(t('common.serverChanged'), t('common.serverChangedDetail', { server: srvLabel }));
        statusEl.textContent = '';
        return;
      }

      const rawMap = bestListing(rows, rawId);
      const refMap = bestListing(rows, refinedId);
      const catMap = catalystId ? bestListing(rows, catalystId) : null;

      const cityRows = ROYAL_CITIES.map((sellCity) => {
        const craftCity = isBonusMode ? bonusCity : sellCity;
        const rawRow = rawMap.get(craftCity);
        const catRow = catalystId ? catMap?.get(craftCity) : undefined;
        const sellRow = refMap.get(sellCity);

        if (!rawRow || !sellRow || (catalystId && !catRow)) {
          return { city: sellCity, craftCity, missing: true as const };
        }

        const rawUnitCost = rawRow.sell_price_min * (1 + buySetupFrac) * (1 - rrrFrac);
        const catUnitCost = catRow ? catRow.sell_price_min * (1 + buySetupFrac) * (1 - rrrFrac) : 0;
        const totalCost = (recipe.raw * rawUnitCost + recipe.catalyst * catUnitCost + unitStationFee) * qty;
        const netRevenue = sellRow.sell_price_min * qty * (1 - sellDeductFrac);
        const profit = netRevenue - totalCost;
        const margin = totalCost > 0 ? (profit / totalCost) * 100 : 0;
        const vol = volumes.get(`${refinedId}|${sellCity}|1`);

        return {
          city: sellCity,
          craftCity,
          missing: false as const,
          totalCost,
          netRevenue,
          profit,
          margin,
          date: sellRow.sell_price_min_date,
          vol,
        };
      });

      const valid = cityRows.filter((r): r is Extract<typeof r, { missing: false }> => !r.missing);
      if (valid.length === 0) {
        resultsEl.innerHTML = verdictHtml('warn', escapeHtml(t('common.noData')));
        statusEl.className = 'status err';
        statusEl.textContent = t('common.noData');
        return;
      }

      const best = [...valid].sort((a, b) => b.profit - a.profit)[0];
      const verdict =
        best.profit >= 0
          ? verdictHtml(
              'win',
              escapeHtml(
                t('rf.verdictWin', {
                  source: best.craftCity,
                  rrr: (rrrFrac * 100).toFixed(1),
                  sellCity: best.city,
                  qty,
                  profit: fmtSilver(best.profit),
                  margin: best.margin.toFixed(1),
                })
              ),
              freshnessHtml(best.date, best.vol, lang),
              `+${fmtSilver(best.profit)} ${t('common.silver')}`
            )
          : verdictHtml(
              'warn',
              escapeHtml(t('rf.verdictLoss', { sellCity: best.city, profit: fmtSilver(best.profit) })),
              freshnessHtml(best.date, best.vol, lang),
              `${fmtSilver(best.profit)} ${t('common.silver')}`
            );

      const tbody = cityRows
        .map((r) => {
          if (r.missing) {
            return `<tr><td>${cityBadgeHtml(r.city)}</td><td colspan="5" class="hint">${escapeHtml(t('common.missingData'))}</td></tr>`;
          }
          const isBest = r.city === best.city;
          const cls = r.profit >= 0 ? 'profit-pos' : 'profit-neg';
          return `
            <tr class="${isBest ? 'best-row' : ''}">
              <td>${cityBadgeHtml(r.city)}${isBest ? ` <span class="pill win">${escapeHtml(t('rf.mostProfitable'))}</span>` : ''}</td>
              <td class="num">${fmtSilver(r.totalCost)}</td>
              <td class="num">${fmtSilver(r.netRevenue)}</td>
              <td class="num ${cls}">${r.profit >= 0 ? '+' : ''}${fmtSilver(r.profit)}</td>
              <td class="num ${cls}">${r.margin >= 0 ? '+' : ''}${r.margin.toFixed(1)}%</td>
              <td>${freshnessHtml(r.date, r.vol, lang)}</td>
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
                  <th>${escapeHtml(t('common.city'))}</th>
                  <th class="num">${escapeHtml(t('rf.colCost'))}</th>
                  <th class="num">${escapeHtml(t('rf.colRev'))}</th>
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
      statusEl.textContent = t('common.citiesCompared', { n: valid.length });
      hasLiveResults = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('common.fetchError', { msg }));
      statusEl.className = 'status err';
      statusEl.textContent = t('common.fetchError', { msg });
    } finally {
      setBusy(fetchBtn, false);
    }
  });

  resEl.addEventListener('change', () => {
    syncModeOptions();
    syncRrrAndNotes();
  });
  tierBarEl.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTier = parseInt(btn.dataset.tier ?? '5', 10);
      syncRrrAndNotes();
    });
  });
  enchBarEl.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeEnchant = parseInt(btn.dataset.ench ?? '0', 10) || 0;
      syncRrrAndNotes();
    });
  });
  hideoutEl.addEventListener('change', () => {
    syncRrrAndNotes();
    if (hasLiveResults) fetchBtn.click();
  });
  dailyBonusEl.addEventListener('change', () => {
    syncRrrAndNotes();
    if (hasLiveResults) fetchBtn.click();
  });
  modeEl.addEventListener('change', () => {
    syncRrrAndNotes();
    if (hasLiveResults) fetchBtn.click();
  });
  focusEl.addEventListener('change', () => {
    syncRrrAndNotes();
    if (hasLiveResults) fetchBtn.click();
  });
  sellModeEl.addEventListener('change', syncFees);

  syncModeOptions();
  syncRrrAndNotes();
  resultsEl.innerHTML = emptyStateHtml(t('rf.emptyTitle'), t('rf.emptyDetail'));

  return () => {};
}
