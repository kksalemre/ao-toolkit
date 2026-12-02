import { fetchPrices } from '../core/api';
import { ITEM_BY_ID, itemCategoryToken } from '../core/catalog';
import { fmtSilver, getEnchantCurrencyCount } from '../core/economy';
import { t, trTerm } from '../core/i18n';
import { getPrefs } from '../core/prefs';
import { ROYAL_CITIES, SERVERS, type ItemEntry, type PriceRow } from '../core/types';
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
import { mountItemPicker } from '../ui/itemPicker';

const PRESETS = [
  { baseId: 'ARMOR_PLATE_SET1', name: 'Plate Armor', tier: 6 },
  { baseId: 'MAIN_SWORD', name: 'Sword (1H weapon)', tier: 6 },
  { baseId: '2H_BOW', name: 'Bow (2H weapon)', tier: 6 },
  { baseId: 'BAG', name: 'Bag', tier: 6 },
] as const;

const ENCHANTABLE_CATS = new Set(['WEAPON', 'HEAD', 'ARMOR', 'SHOES', 'OFF', 'BAG', 'CAPE']);

const CURRENCY_BY_LEVEL: Record<number, { token: string; label: string }> = {
  1: { token: 'RUNE', label: 'Rune' },
  2: { token: 'SOUL', label: 'Soul' },
  3: { token: 'RELIC', label: 'Relic' },
};

export function mountEnchant(container: HTMLElement): () => void {
  const lang = getPrefs().lang;

  let activeTier = 6;
  let activeFrom = 0;
  let selectedBase: ItemEntry = ITEM_BY_ID.get('T6_ARMOR_PLATE_SET1') ?? {
    id: 'T6_ARMOR_PLATE_SET1',
    en: "Master's Soldier Armor",
    tier: 6,
  };

  const stepPills = [
    { value: '0', label: '.0 → .1 (Rune)' },
    { value: '1', label: '.1 → .2 (Soul)' },
    { value: '2', label: '.2 → .3 (Relic)' },
  ];

  container.innerHTML = `
    <main class="container">
      <header class="page-head">
        <div>
          <h1 class="page-title">${escapeHtml(t('en.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('en.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div id="enPickerHost"></div>

          <div class="cmd-grid" style="margin-top:var(--s-3);">
            <div class="field">
              <span class="label">${escapeHtml(t('en.step'))}</span>
              ${pillBarHtml(stepPills, String(activeFrom), 'enStepPills', 'step')}
            </div>
            <div class="field" style="max-width:110px;">
              <label for="enQty">${escapeHtml(t('common.qty'))}</label>
              <input type="number" id="enQty" value="1" min="1" max="100" step="1">
            </div>
          </div>

          <div class="inline-meta" id="enRecipeNote" style="margin-top:var(--s-3);"></div>

          <div class="cmd-footer">
            <button class="btn btn--primary" id="enFetchBtn" type="button">${escapeHtml(t('en.btnCalc'))}</button>
            <div class="status" id="enStatus" aria-live="polite"></div>
          </div>
        </section>

        <div class="workspace-stack" id="enResults"></div>
      </div>
    </main>
    ${footerHtml()}
  `;

  const stepBarEl = container.querySelector<HTMLElement>('#enStepPills')!;
  const qtyEl = container.querySelector<HTMLInputElement>('#enQty')!;
  const noteEl = container.querySelector<HTMLElement>('#enRecipeNote')!;
  const fetchBtn = container.querySelector<HTMLButtonElement>('#enFetchBtn')!;
  const statusEl = container.querySelector<HTMLElement>('#enStatus')!;
  const resultsEl = container.querySelector<HTMLElement>('#enResults')!;

  const picker = mountItemPicker(container.querySelector<HTMLElement>('#enPickerHost')!, {
    inputId: 'enSearch',
    searchLabel: t('en.searchItem'),
    placeholder: t('en.searchPlaceholder'),
    tiers: ['4', '5', '6', '7', '8'],
    initialTier: String(activeTier),
    enchants: [],
    requireQueryForResults: true,
    filterItem: (i) => ENCHANTABLE_CATS.has(itemCategoryToken(i.id)),
    examples: PRESETS.map((p) => ({
      id: `T${p.tier}_${p.baseId}`,
      label: trTerm(p.name, lang),
      tier: p.tier,
    })),
    examplesLabel: t('en.quickPresets'),
    isSelected: (item) => selectedBase.id === item.id,
    formatItemLabel: (item) => item.en,
    onSelect: (item) => {
      selectedBase = item;
      activeTier = item.tier;
      updateNote();
    },
    onExample: (ex) => {
      const found = ITEM_BY_ID.get(ex.id);
      if (!found) return;
      selectedBase = found;
      activeTier = found.tier;
      picker.setTier(String(activeTier));
      updateNote();
      void runCompare();
    },
    onStateChange: (tierStr) => {
      activeTier = parseInt(tierStr, 10) || 6;
      updateNote();
    },
  });

  function getResolvedItem(): ItemEntry {
    const candidateId = `T${activeTier}${selectedBase.id.replace(/^T\d+/, '')}`;
    return ITEM_BY_ID.get(candidateId) ?? selectedBase;
  }

  function syncStepPills(): void {
    stepBarEl.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((b) => {
      b.classList.toggle('active', b.dataset.step === String(activeFrom));
    });
  }

  function updateNote(): void {
    const item = getResolvedItem();
    activeTier = item.tier;
    syncStepPills();
    const to = activeFrom + 1;
    const cur = CURRENCY_BY_LEVEL[to];
    const count = getEnchantCurrencyCount(item.id);
    const targetId = `${item.id}@${to}`;
    noteEl.innerHTML = `${itemIconHtml(targetId, to, 24)}<span>${t('en.recipeNote', {
      tier: activeTier,
      name: escapeHtml(item.en),
      from: activeFrom,
      to,
      count,
      currency: escapeHtml(cur.label),
    })}</span>`;
  }

  function bestSell(rows: PriceRow[], itemId: string): Map<string, { price: number; date: string }> {
    const map = new Map<string, { price: number; date: string }>();
    rows
      .filter((r) => r.item_id === itemId && r.sell_price_min > 0)
      .forEach((r) => {
        const cur = map.get(r.city);
        if (!cur || r.sell_price_min < cur.price) {
          map.set(r.city, { price: r.sell_price_min, date: r.sell_price_min_date });
        }
      });
    return map;
  }

  async function runCompare(): Promise<void> {
    const item = getResolvedItem();
    const tier = String(item.tier);
    const from = activeFrom;
    const to = from + 1;
    const qty = Math.max(1, parseInt(qtyEl.value, 10) || 1);
    const cur = CURRENCY_BY_LEVEL[to];
    const currencyCount = getEnchantCurrencyCount(item.id);

    const baseId = from === 0 ? item.id : `${item.id}@${from}`;
    const curId = `T${tier}_${cur.token}`;
    const targetId = `${item.id}@${to}`;

    const serverAtStart = getPrefs().server;
    setBusy(fetchBtn, true, t('pc.checking'));
    resultsEl.innerHTML = skeletonHtml(6);
    statusEl.className = 'status';
    statusEl.textContent = t('pc.checking');

    try {
      const rows = await fetchPrices(serverAtStart, [baseId, curId, targetId], ROYAL_CITIES);
      if (getPrefs().server !== serverAtStart) {
        const srvLabel = SERVERS.find((s) => s.host === getPrefs().server)?.label ?? '';
        resultsEl.innerHTML = emptyStateHtml(t('common.serverChanged'), t('common.serverChangedDetail', { server: srvLabel }));
        statusEl.textContent = '';
        return;
      }

      const baseMap = bestSell(rows, baseId);
      const curMap = bestSell(rows, curId);
      const targetMap = bestSell(rows, targetId);

      const cityRows = ROYAL_CITIES.map((city) => {
        const b = baseMap.get(city);
        const c = curMap.get(city);
        const tg = targetMap.get(city);
        if (!b || !c || !tg) return { city, missing: true as const };

        const enchantCost = (b.price + c.price * currencyCount) * qty;
        const buyCost = tg.price * qty;
        const diff = buyCost - enchantCost;
        return { city, missing: false as const, enchantCost, buyCost, diff, date: tg.date };
      });

      const valid = cityRows.filter((r): r is Extract<typeof r, { missing: false }> => !r.missing);
      if (valid.length === 0) {
        resultsEl.innerHTML = verdictHtml('warn', escapeHtml(t('en.verdictNone')));
        statusEl.className = 'status err';
        statusEl.textContent = t('en.verdictNone');
        return;
      }

      const bestEnchant = [...valid].sort((a, b) => b.diff - a.diff)[0];
      const bestDirect = [...valid].sort((a, b) => a.diff - b.diff)[0];

      const verdict =
        bestEnchant.diff >= 0
          ? verdictHtml(
              'win',
              escapeHtml(
                t('en.verdictEnchant', {
                  city: bestEnchant.city,
                  diff: fmtSilver(bestEnchant.diff),
                  ench: fmtSilver(bestEnchant.enchantCost),
                  buy: fmtSilver(bestEnchant.buyCost),
                })
              ),
              freshnessHtml(bestEnchant.date, undefined, lang),
              `+${fmtSilver(bestEnchant.diff)} ${t('common.silver')}`
            )
          : verdictHtml(
              'info',
              escapeHtml(
                t('en.verdictBuy', {
                  city: bestDirect.city,
                  diff: fmtSilver(Math.abs(bestDirect.diff)),
                  buy: fmtSilver(bestDirect.buyCost),
                  ench: fmtSilver(bestDirect.enchantCost),
                })
              ),
              freshnessHtml(bestDirect.date, undefined, lang),
              `${fmtSilver(bestDirect.buyCost)} ${t('common.silver')}`
            );

      const tbody = cityRows
        .map((r) => {
          if (r.missing) {
            return `<tr><td>${cityBadgeHtml(r.city)}</td><td colspan="5" class="hint">${escapeHtml(t('en.missingRow', { currency: cur.label }))}</td></tr>`;
          }
          const isBest = r.city === bestEnchant.city && r.diff >= 0;
          return `
            <tr class="${isBest ? 'best-row' : ''}">
              <td>${cityBadgeHtml(r.city)}</td>
              <td class="num">${fmtSilver(r.enchantCost)}</td>
              <td class="num">${fmtSilver(r.buyCost)}</td>
              <td class="num ${r.diff >= 0 ? 'profit-pos' : 'profit-neg'}">${r.diff >= 0 ? '+' : ''}${fmtSilver(r.diff)}</td>
              <td><span class="pill ${r.diff >= 0 ? 'win' : ''}">${escapeHtml(t(r.diff >= 0 ? 'en.winEnchant' : 'en.winBuy'))}</span></td>
              <td>${freshnessHtml(r.date, undefined, lang)}</td>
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
                  <th class="num">${escapeHtml(t('en.colEnchCost'))}</th>
                  <th class="num">${escapeHtml(t('en.colBuyCost'))}</th>
                  <th class="num">${escapeHtml(t('en.colDiff'))}</th>
                  <th>${escapeHtml(t('en.colWinner'))}</th>
                  <th>${escapeHtml(t('pc.colFresh'))}</th>
                </tr>
              </thead>
              <tbody>${tbody}</tbody>
            </table>
          </div>
        </section>`;

      statusEl.className = 'status ok';
      statusEl.textContent = t('common.citiesCompared', { n: valid.length });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('common.fetchError', { msg }));
      statusEl.className = 'status err';
      statusEl.textContent = t('common.fetchError', { msg });
    } finally {
      setBusy(fetchBtn, false);
    }
  }

  fetchBtn.addEventListener('click', () => void runCompare());

  stepBarEl.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFrom = parseInt(btn.dataset.step ?? '0', 10);
      syncStepPills();
      updateNote();
    });
  });

  updateNote();
  resultsEl.innerHTML = emptyStateHtml(t('en.emptyTitle'), t('en.emptyDetail'));

  return () => {};
}
