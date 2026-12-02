import { fetchPrices } from '../core/api';
import {
  ARMOR_MATERIALS,
  CRAFTABLE_BY_TYPE,
  RECIPES,
  WEAPON_FAMILIES,
  armorMaterialToken,
  getEnchantedRecipeIngredients,
  weaponFamilyToken,
} from '../core/catalog';
import {
  buildAlbionItemId,
  calcReturnRate,
  calcStationFeeSilver,
  calcStudyFame,
  estimateCraftItemValue,
  estimateSpecFameNeeded,
  fmtSilver,
} from '../core/economy';
import { t, trTerm } from '../core/i18n';
import { getPrefs } from '../core/prefs';
import { ROYAL_CITIES, SERVERS, type ItemEntry } from '../core/types';
import {
  cityBadgeHtml,
  emptyStateHtml,
  escapeHtml,
  footerHtml,
  itemIconHtml,
  pillBarHtml,
  setBusy,
  skeletonHtml,
  verdictHtml,
} from '../ui/components';

const STUDY_CATS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'WEAPON', label: 'Weapon' },
  { key: 'ARMOR', label: 'Armor' },
  { key: 'HEAD', label: 'Head' },
  { key: 'SHOES', label: 'Shoes' },
  { key: 'BAG', label: 'Bag' },
  { key: 'CAPE', label: 'Cape' },
];

interface StudyCandidate {
  item: ItemEntry;
  id: string;
  route: 'buy' | 'craft';
  costPerItem: number;
  famePerItem: number;
  silverPerFame: number;
  itemsNeeded: number;
  totalSilver: number;
}

export function mountStudy(container: HTMLElement): () => void {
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
          <h1 class="page-title">${escapeHtml(t('st.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('st.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div class="cmd-grid">
            <div class="field">
              <label for="stCat">${escapeHtml(t('en.category'))}</label>
              <select id="stCat">
                ${STUDY_CATS.map((c) => `<option value="${c.key}">${escapeHtml(trTerm(c.label, lang))}</option>`).join('')}
              </select>
            </div>
            <div class="field" id="stSubWrap">
              <label for="stSub">${escapeHtml(t('cp.step1'))}</label>
              <select id="stSub"></select>
            </div>
            <div class="field">
              <span class="label">${escapeHtml(t('common.tier'))}</span>
              ${pillBarHtml(tierPills, String(activeTier), 'stTierPills', 'tier')}
            </div>
            <div class="field">
              <span class="label">${escapeHtml(t('common.enchant'))}</span>
              ${pillBarHtml(enchPills, String(activeEnchant), 'stEnchPills', 'ench')}
            </div>
          </div>

          <div class="cmd-grid" style="margin-top:var(--s-3);">
            <div class="field" style="max-width:130px;">
              <label for="stFrom">${escapeHtml(t('st.fromLvl'))}</label>
              <input type="number" id="stFrom" value="1" min="0" max="99" step="1">
            </div>
            <div class="field" style="max-width:130px;">
              <label for="stTo">${escapeHtml(t('st.toLvl'))}</label>
              <input type="number" id="stTo" value="100" min="1" max="100" step="1">
            </div>
            <div class="field">
              <label for="stCity">${escapeHtml(t('common.city'))}</label>
              <select id="stCity">
                ${ROYAL_CITIES.map((c) => `<option value="${c}"${c === prefs.favoriteCity ? ' selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="stDaily">${escapeHtml(t('common.dailyBonus'))}</label>
              <select id="stDaily">
                <option value="0">0%</option>
                <option value="10">+10%</option>
                <option value="20">+20%</option>
              </select>
            </div>
          </div>

          <div class="cmd-grid" style="margin-top:var(--s-3);">
            <label class="switch-row">
              <span>${escapeHtml(t('cp.useFocus'))}</span>
              <input type="checkbox" id="stFocus">
            </label>
            <label class="switch-row">
              <span>${escapeHtml(t('st.quickLearn'))}</span>
              <input type="checkbox" id="stQuickLearn">
            </label>
            <div class="field" style="max-width:180px;">
              <label for="stStation">${escapeHtml(t('common.stationRate'))}</label>
              <input type="number" id="stStation" value="400" min="0" step="25">
            </div>
          </div>

          <div class="cmd-footer">
            <button class="btn btn--primary" id="stCalcBtn" type="button">${escapeHtml(t('st.btnCalc'))}</button>
            <div class="status" id="stStatus" aria-live="polite"></div>
          </div>
        </section>

        <div class="workspace-stack" id="stResults"></div>
      </div>
    </main>
    ${footerHtml()}
  `;

  const catEl = container.querySelector<HTMLSelectElement>('#stCat')!;
  const subWrapEl = container.querySelector<HTMLElement>('#stSubWrap')!;
  const subEl = container.querySelector<HTMLSelectElement>('#stSub')!;
  const tierBarEl = container.querySelector<HTMLElement>('#stTierPills')!;
  const enchBarEl = container.querySelector<HTMLElement>('#stEnchPills')!;
  const fromEl = container.querySelector<HTMLInputElement>('#stFrom')!;
  const toEl = container.querySelector<HTMLInputElement>('#stTo')!;
  const cityEl = container.querySelector<HTMLSelectElement>('#stCity')!;
  const dailyEl = container.querySelector<HTMLSelectElement>('#stDaily')!;
  const focusEl = container.querySelector<HTMLInputElement>('#stFocus')!;
  const quickLearnEl = container.querySelector<HTMLInputElement>('#stQuickLearn')!;
  const stationEl = container.querySelector<HTMLInputElement>('#stStation')!;
  const calcBtn = container.querySelector<HTMLButtonElement>('#stCalcBtn')!;
  const statusEl = container.querySelector<HTMLElement>('#stStatus')!;
  const resultsEl = container.querySelector<HTMLElement>('#stResults')!;

  function syncSubOptions(): void {
    const cat = catEl.value;
    if (cat === 'WEAPON') {
      subWrapEl.style.display = '';
      subEl.innerHTML = WEAPON_FAMILIES.map(
        (f) => `<option value="${f.key}">${escapeHtml(trTerm(f.label, lang))}</option>`
      ).join('');
    } else if (['ARMOR', 'HEAD', 'SHOES'].includes(cat)) {
      subWrapEl.style.display = '';
      subEl.innerHTML = ARMOR_MATERIALS.map(
        (m) => `<option value="${m.key}">${escapeHtml(trTerm(m.label, lang))}</option>`
      ).join('');
    } else {
      subWrapEl.style.display = 'none';
      subEl.innerHTML = '';
    }
  }

  function syncPills(): void {
    tierBarEl.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tier === String(activeTier));
    });
    enchBarEl.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((b) => {
      b.classList.toggle('active', b.dataset.ench === String(activeEnchant));
    });
  }

  catEl.addEventListener('change', syncSubOptions);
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

  async function runCalc(): Promise<void> {
    const cat = catEl.value;
    const sub = subEl.value;
    const city = cityEl.value;
    const fromLvl = Math.max(0, Math.min(99, parseInt(fromEl.value, 10) || 1));
    const toLvl = Math.max(fromLvl + 1, Math.min(100, parseInt(toEl.value, 10) || 100));
    const fameNeeded = estimateSpecFameNeeded(fromLvl, toLvl);
    const dailyBonus = parseInt(dailyEl.value, 10) || 0;
    const useFocus = focusEl.checked;
    const quickLearn = quickLearnEl.checked;
    const stationRate = Math.max(0, parseFloat(stationEl.value) || 0);
    const craftRrrFrac = calcReturnRate({ mode: 'craft', bonusCity: false, useFocus, dailyBonus }) / 100;

    let pool = (CRAFTABLE_BY_TYPE.get(cat) ?? []).filter((i) => i.tier === activeTier && RECIPES[i.id]);
    if (cat === 'WEAPON' && sub) {
      const fam = WEAPON_FAMILIES.find((f) => f.key === sub);
      pool = pool.filter((i) => fam?.tokens?.includes(weaponFamilyToken(i.id)));
    } else if (['ARMOR', 'HEAD', 'SHOES'].includes(cat) && sub) {
      pool = pool.filter((i) => armorMaterialToken(i.id) === sub);
    }
    pool = pool.slice(0, 18);

    if (pool.length === 0) {
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('st.emptyDetail'));
      return;
    }

    const fetchIds = new Set<string>();
    for (const item of pool) {
      fetchIds.add(buildAlbionItemId(item.id, activeEnchant));
      getEnchantedRecipeIngredients(RECIPES[item.id], activeEnchant).forEach((ing) => fetchIds.add(ing.id));
    }

    const serverAtStart = getPrefs().server;
    setBusy(calcBtn, true, t('cp.calculating'));
    resultsEl.innerHTML = skeletonHtml(6);
    statusEl.className = 'status';
    statusEl.textContent = t('cp.calculating');

    try {
      const rows = await fetchPrices(serverAtStart, [...fetchIds], [city], [1]);

      if (getPrefs().server !== serverAtStart) {
        const srvLabel = SERVERS.find((s) => s.host === getPrefs().server)?.label ?? '';
        resultsEl.innerHTML = emptyStateHtml(t('common.serverChanged'), t('common.serverChangedDetail', { server: srvLabel }));
        statusEl.textContent = '';
        return;
      }

      const sellMin = new Map<string, number>();
      rows.forEach((r) => {
        if (r.sell_price_min > 0) sellMin.set(r.item_id, r.sell_price_min);
      });

      const candidates: StudyCandidate[] = [];
      for (const item of pool) {
        const rec = RECIPES[item.id];
        const ings = getEnchantedRecipeIngredients(rec, activeEnchant);
        const refCount = ings.filter((i) => i.ret).reduce((s, i) => s + i.count, 0);
        const famePerItem = calcStudyFame({
          refinedMatCount: refCount,
          tier: item.tier,
          enchant: activeEnchant,
          premium: getPrefs().premium,
          dailyBonus,
          useFocus,
          quickLearn,
        });
        if (famePerItem <= 0) continue;

        const itemVal = estimateCraftItemValue(refCount, item.tier, activeEnchant);
        const studyStationFee = calcStationFeeSilver(itemVal, stationRate);
        const fullId = buildAlbionItemId(item.id, activeEnchant);

        // Route 1: Buy & Study
        const buyPrice = sellMin.get(fullId) ?? 0;
        if (buyPrice > 0) {
          const cost = buyPrice + studyStationFee;
          const spf = cost / famePerItem;
          const itemsNeeded = Math.ceil(fameNeeded / famePerItem);
          candidates.push({
            item,
            id: fullId,
            route: 'buy',
            costPerItem: cost,
            famePerItem,
            silverPerFame: spf,
            itemsNeeded,
            totalSilver: itemsNeeded * cost,
          });
        }

        // Route 2: Craft & Study
        let matCost = 0;
        let missing = false;
        for (const ing of ings) {
          const p = sellMin.get(ing.id) ?? 0;
          if (p <= 0) {
            missing = true;
            break;
          }
          matCost += (ing.ret ? p * (1 - craftRrrFrac) : p) * ing.count;
        }
        if (!missing && matCost > 0) {
          const cost = matCost + (rec.silver || 0) + studyStationFee * 2;
          const spf = cost / famePerItem;
          const itemsNeeded = Math.ceil(fameNeeded / famePerItem);
          candidates.push({
            item,
            id: fullId,
            route: 'craft',
            costPerItem: cost,
            famePerItem,
            silverPerFame: spf,
            itemsNeeded,
            totalSilver: itemsNeeded * cost,
          });
        }
      }

      candidates.sort((a, b) => a.silverPerFame - b.silverPerFame);

      if (candidates.length === 0) {
        resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('st.emptyDetail'));
        statusEl.className = 'status err';
        statusEl.textContent = t('common.noData');
        return;
      }

      const best = candidates[0];
      const bestName = `${best.item.en}${activeEnchant > 0 ? ` .${activeEnchant}` : ''}`;
      const bestRoute = best.route === 'buy' ? t('st.routeBuy') : t('st.routeCraft');
      const verdict = verdictHtml(
        'win',
        escapeHtml(
          t('st.verdictWin', {
            item: bestName,
            route: bestRoute,
            spf: best.silverPerFame.toFixed(1),
            count: fmtSilver(best.itemsNeeded),
            total: fmtSilver(best.totalSilver),
          })
        ),
        `${cityBadgeHtml(city)} <span class="mono">(${fmtSilver(fameNeeded)} Fame)</span>`,
        `${best.silverPerFame.toFixed(1)} s/f`
      );

      const tbody = candidates
        .slice(0, 24)
        .map((c, idx) => {
          const name = `${c.item.en}${activeEnchant > 0 ? ` .${activeEnchant}` : ''}`;
          const rLabel = c.route === 'buy' ? t('st.routeBuy') : t('st.routeCraft');
          return `
            <tr${idx === 0 ? ' class="best-row"' : ''}>
              <td><div style="display:flex; align-items:center; gap:8px;">${itemIconHtml(c.id, activeEnchant, 20)}<b>${escapeHtml(name)}</b></div></td>
              <td><span class="pill">${escapeHtml(rLabel)}</span></td>
              <td class="num">${fmtSilver(c.costPerItem)}</td>
              <td class="num">${fmtSilver(c.famePerItem)}</td>
              <td class="num pos"><b>${c.silverPerFame.toFixed(2)}</b></td>
              <td class="num">${fmtSilver(c.itemsNeeded)}</td>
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
                  <th>${escapeHtml(t('st.colRoute'))}</th>
                  <th class="num">${escapeHtml(t('rf.colCost'))}</th>
                  <th class="num">${escapeHtml(t('st.colFame'))}</th>
                  <th class="num">${escapeHtml(t('st.colSpf'))}</th>
                  <th class="num">${escapeHtml(t('st.colNeeded'))}</th>
                </tr>
              </thead>
              <tbody>${tbody}</tbody>
            </table>
          </div>
        </section>`;

      statusEl.className = 'status ok';
      statusEl.textContent = t('common.recordsFound', { n: candidates.length });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('common.fetchError', { msg }));
      statusEl.className = 'status err';
      statusEl.textContent = t('common.fetchError', { msg });
    } finally {
      setBusy(calcBtn, false);
    }
  }

  syncSubOptions();
  calcBtn.addEventListener('click', () => void runCalc());
  resultsEl.innerHTML = emptyStateHtml(t('st.emptyTitle'), t('st.emptyDetail'));

  return () => {};
}
