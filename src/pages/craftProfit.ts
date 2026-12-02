import { fetchDailyVolume, fetchPrices } from '../core/api';
import {
  ARMOR_MATERIALS,
  CRAFTABLE_BY_TYPE,
  CRAFT_TYPES,
  ITEM_BY_ID,
  RECIPES,
  RESOURCE_MATERIALS,
  WEAPON_FAMILIES,
  armorMaterialToken,
  craftItemType,
  getEnchantedRecipeIngredients,
  materialName,
  normalizeText,
  resourceMaterialToken,
  weaponFamilyToken,
} from '../core/catalog';
import {
  REFINED_TO_RAW_MAP,
  REFINING_RECIPES,
  buildAlbionItemId,
  calcReturnRate,
  calcStationFeeSilver,
  estimateCraftItemValue,
  estimateRefinedItemValue,
  fmtSilver,
  getCraftBonusCity,
  getEnchantCurrencyCount,
  getJournalForItem,
  getMarketFees,
} from '../core/economy';
import { t, trTerm } from '../core/i18n';
import { getPrefs, isFavorite, toggleFavorite } from '../core/prefs';
import { BLACK_MARKET, QUALITY_LABELS, ROYAL_CITIES, SERVERS, type ItemEntry, type PriceRow } from '../core/types';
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

const CRAFT_EXAMPLES = [
  { id: 'T6_MAIN_RAPIER_MORGANA', enchant: 1, label: 'T6.1 Bloodletter' },
  { id: 'T6_ARMOR_CLOTH_ROYAL', enchant: 0, label: 'T6.0 Royal Robe' },
  { id: 'T8_BAG', enchant: 0, label: 'T8.0 Bag' },
];

export function mountCraftProfit(container: HTMLElement): () => void {
  const prefs = getPrefs();
  const lang = prefs.lang;

  let activeType: string | null = 'WEAPON';
  let activeSubcat: string | null = 'DAGGER';
  let craftItem: ItemEntry | null = null;
  let enchantLevel = 0;

  const initFees = getMarketFees(prefs.premium, 'order');
  const initRrr = calcReturnRate({ mode: 'craft', bonusCity: true, useFocus: false, dailyBonus: 0 });
  const enchPills = [0, 1, 2, 3, 4].map((n) => ({ value: String(n), label: `.${n}` }));

  container.innerHTML = `
    <main class="container">
      <header class="page-head">
        <div>
          <h1 class="page-title">${escapeHtml(t('cp.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('cp.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div class="panel-head">
            <span class="step-num">1</span>
            <h2 class="eyebrow">${escapeHtml(t('cp.step1'))}</h2>
          </div>

          <div class="example-bar" style="margin-top:0; margin-bottom:var(--s-3);">
            <span class="hint">${escapeHtml(t('common.examples'))}</span>
            ${CRAFT_EXAMPLES.map(
              (ex) => `<button type="button" class="example-chip" data-cp-ex="${ex.id}" data-cp-ench="${ex.enchant}">${escapeHtml(ex.label)}</button>`
            ).join('')}
          </div>

          <div class="option-list" id="cpTypeRow" style="margin-top:0; margin-bottom:var(--s-3);"></div>
          <div id="cpSubBox"></div>
          <div class="slot-chosen" id="cpChosen"></div>

          <div class="cmd-grid" style="margin-top:var(--s-4); align-items:end;">
            <div class="field">
              <span class="label">${escapeHtml(t('common.enchant'))}</span>
              ${pillBarHtml(enchPills, String(enchantLevel), 'cpEnchPills', 'ench')}
            </div>

            <label class="switch-row">
              <span>${escapeHtml(t('cp.useFocus'))} ${helpTipHtml(t('cp.focusHelp'))}</span>
              <input type="checkbox" id="cpUseFocus">
            </label>

            <label class="switch-row">
              <span>${escapeHtml(t('cp.includeJournal'))} ${helpTipHtml(t('cp.journalHelp'))}</span>
              <input type="checkbox" id="cpUseJournal" checked>
            </label>

            <label class="switch-row">
              <span>${escapeHtml(t('cp.includeBM'))} ${helpTipHtml(t('pc.bmHelp'))}</span>
              <input type="checkbox" id="cpIncludeBM" checked>
            </label>

            <label class="switch-row">
              <span>${escapeHtml(t('cp.internalCraft'))} ${helpTipHtml(t('cp.internalHelp'))}</span>
              <input type="checkbox" id="cpInternalCraft">
            </label>
          </div>

          <div id="cpBonusHint" class="inline-meta" style="display:none; margin-top:var(--s-3);"></div>

          <details class="advanced-box">
            <summary id="cpAdvSummary"></summary>
            <div class="field-grid" style="margin-bottom:var(--s-3);">
              <div class="field">
                <label for="cpCity">${escapeHtml(t('cp.craftCity'))}</label>
                <select id="cpCity">
                  ${ROYAL_CITIES.map((c) => `<option value="${c}"${c === prefs.favoriteCity ? ' selected' : ''}>${c}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="cpHideoutBonus">${escapeHtml(t('common.hideoutBonus'))}</label>
                <select id="cpHideoutBonus">
                  <option value="0">${escapeHtml(t('common.hideoutNone'))}</option>
                  <option value="20">+20% (Q1–Q2)</option>
                  <option value="30">+30% (Q3–Q4)</option>
                  <option value="40">+40% (Q5–Q6 HQ)</option>
                </select>
              </div>
              <div class="field">
                <label for="cpDailyBonus">${escapeHtml(t('common.dailyBonus'))}</label>
                <select id="cpDailyBonus">
                  <option value="0">0%</option>
                  <option value="10">+10%</option>
                  <option value="20">+20%</option>
                </select>
              </div>
              <div class="field">
                <label for="cpRrr">${escapeHtml(t('cp.returnRate'))}</label>
                <input type="number" id="cpRrr" value="${initRrr}" min="0" max="80" step="0.1">
              </div>
              <div class="field">
                <label for="cpStationRate">${escapeHtml(t('common.stationRate'))}</label>
                <input type="number" id="cpStationRate" value="400" min="0" step="25">
              </div>
              <div class="field">
                <label for="cpSellMode">${escapeHtml(t('cp.sellMode'))}</label>
                <select id="cpSellMode">
                  <option value="order">${escapeHtml(t('cp.sellOrder'))}</option>
                  <option value="instant">${escapeHtml(t('cp.sellInstant'))}</option>
                </select>
              </div>
              <div class="field">
                <label for="cpTax">${escapeHtml(t('cp.sellTax'))}</label>
                <input type="number" id="cpTax" value="${initFees.salesTax}" min="0" max="20" step="0.5">
              </div>
              <div class="field">
                <label for="cpSetup">${escapeHtml(t('cp.setupFee'))}</label>
                <input type="number" id="cpSetup" value="${initFees.setupFee}" min="0" max="10" step="0.5">
              </div>
            </div>
            <label class="switch-row">
              <span>${escapeHtml(t('cp.bonusCity'))} ${helpTipHtml(t('cp.bonusHelp'))}</span>
              <input type="checkbox" id="cpBonusCity" checked>
            </label>
          </details>

          <div id="cpRecipePanel" style="display:none; margin-top:var(--s-4);">
            <div class="table-wrap">
              <table>
                <thead><tr><th>${escapeHtml(t('cp.colMat'))}</th><th class="num">${escapeHtml(t('common.qty'))}</th><th class="num">${escapeHtml(t('cp.colUnit'))}</th><th class="num">Net</th></tr></thead>
                <tbody id="cpRecipeBody"></tbody>
              </table>
            </div>
          </div>

          <div class="cmd-footer">
            <div class="action-bar">
              <button class="btn btn--primary" id="cpFetchBtn" type="button" disabled>${escapeHtml(t('cp.btnCalc'))}</button>
              <button class="btn btn--secondary" id="cpScanCatBtn" type="button">${escapeHtml(t('cp.btnScanCat'))}</button>
            </div>
            <div class="status" id="cpStatus" aria-live="polite"></div>
          </div>
        </section>

        <div class="workspace-stack" id="cpResults"></div>
      </div>
    </main>
    ${footerHtml()}
  `;

  const typeRowEl = container.querySelector<HTMLElement>('#cpTypeRow')!;
  const subBoxEl = container.querySelector<HTMLElement>('#cpSubBox')!;
  const chosenEl = container.querySelector<HTMLElement>('#cpChosen')!;
  const enchBarEl = container.querySelector<HTMLElement>('#cpEnchPills')!;
  const recipePanelEl = container.querySelector<HTMLElement>('#cpRecipePanel')!;
  const recipeBodyEl = container.querySelector<HTMLElement>('#cpRecipeBody')!;
  const advSummaryEl = container.querySelector<HTMLElement>('#cpAdvSummary')!;
  const bonusHintEl = container.querySelector<HTMLElement>('#cpBonusHint')!;
  const cityEl = container.querySelector<HTMLSelectElement>('#cpCity')!;
  const hideoutEl = container.querySelector<HTMLSelectElement>('#cpHideoutBonus')!;
  const dailyBonusEl = container.querySelector<HTMLSelectElement>('#cpDailyBonus')!;
  const bonusEl = container.querySelector<HTMLInputElement>('#cpBonusCity')!;
  const focusEl = container.querySelector<HTMLInputElement>('#cpUseFocus')!;
  const journalEl = container.querySelector<HTMLInputElement>('#cpUseJournal')!;
  const bmEl = container.querySelector<HTMLInputElement>('#cpIncludeBM')!;
  const internalEl = container.querySelector<HTMLInputElement>('#cpInternalCraft')!;
  const rrrEl = container.querySelector<HTMLInputElement>('#cpRrr')!;
  const stationRateEl = container.querySelector<HTMLInputElement>('#cpStationRate')!;
  const sellModeEl = container.querySelector<HTMLSelectElement>('#cpSellMode')!;
  const taxEl = container.querySelector<HTMLInputElement>('#cpTax')!;
  const setupEl = container.querySelector<HTMLInputElement>('#cpSetup')!;
  const fetchBtn = container.querySelector<HTMLButtonElement>('#cpFetchBtn')!;
  const scanCatBtn = container.querySelector<HTMLButtonElement>('#cpScanCatBtn')!;
  const statusEl = container.querySelector<HTMLElement>('#cpStatus')!;
  const resultsEl = container.querySelector<HTMLElement>('#cpResults')!;

  function detectItemMeta(item: ItemEntry): { itemType: string | null; weaponFamKey: string | null; armorMat: string | null } {
    const itemType = craftItemType(item.id);
    let weaponFamKey: string | null = null;
    let armorMat: string | null = null;
    if (itemType === 'WEAPON') {
      const tok = weaponFamilyToken(item.id);
      weaponFamKey = WEAPON_FAMILIES.find((f) => f.tokens?.includes(tok))?.key ?? null;
    } else if (itemType && ['HEAD', 'ARMOR', 'SHOES'].includes(itemType)) {
      armorMat = armorMaterialToken(item.id);
    }
    return { itemType, weaponFamKey, armorMat };
  }

  function syncEnchPills(): void {
    enchBarEl.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((b) => {
      b.classList.toggle('active', b.dataset.ench === String(enchantLevel));
    });
  }

  function updateAdvSummary(): void {
    const totalTax = (parseFloat(taxEl.value) || 0) + (parseFloat(setupEl.value) || 0);
    advSummaryEl.textContent = t('cp.advSummary', {
      city: cityEl.value,
      rrr: rrrEl.value,
      tax: totalTax,
    });
  }

  function syncRrr(): void {
    const dailyBonus = parseInt(dailyBonusEl.value, 10) || 0;
    const hideoutBonus = parseInt(hideoutEl.value, 10) || 0;
    rrrEl.value = String(
      calcReturnRate({
        mode: 'craft',
        bonusCity: bonusEl.checked,
        useFocus: focusEl.checked,
        dailyBonus,
        hideoutBonus,
      })
    );
    updateAdvSummary();
  }

  function applyAutoBonusCity(): void {
    if (!craftItem) {
      bonusHintEl.style.display = 'none';
      return;
    }
    const { itemType, weaponFamKey, armorMat } = detectItemMeta(craftItem);
    const bonusCity = getCraftBonusCity(weaponFamKey, armorMat, itemType);
    if (bonusCity) {
      cityEl.value = bonusCity;
      bonusEl.checked = true;
      bonusHintEl.style.display = 'flex';
      bonusHintEl.innerHTML = t('cp.autoBonusHint', { city: escapeHtml(bonusCity) });
    } else {
      bonusEl.checked = false;
      bonusHintEl.style.display = 'none';
    }
    syncRrr();
  }

  function syncFees(): void {
    const mode = sellModeEl.value === 'instant' ? 'instant' : 'order';
    const fees = getMarketFees(getPrefs().premium, mode);
    taxEl.value = String(fees.salesTax);
    setupEl.value = String(fees.setupFee);
    updateAdvSummary();
  }

  function renderTypeRow(): void {
    typeRowEl.innerHTML = '';
    CRAFT_TYPES.forEach((ct) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option' + (activeType === ct.key ? ' active' : '');
      btn.textContent = trTerm(ct.label, lang);
      btn.addEventListener('click', () => {
        activeType = ct.key;
        if (ct.mode === 'weapon-family') activeSubcat = WEAPON_FAMILIES[0].key;
        else if (ct.mode === 'armor-material') activeSubcat = ARMOR_MATERIALS[0].key;
        else if (ct.mode === 'resource-material') activeSubcat = RESOURCE_MATERIALS[0].key;
        else activeSubcat = null;
        renderTypeRow();
        renderSubPicker();
      });
      typeRowEl.appendChild(btn);
    });
  }

  function renderSubPicker(): void {
    if (!activeType) {
      subBoxEl.innerHTML = `<span class="hint">${escapeHtml(t('cp.pickType'))}</span>`;
      return;
    }
    const typeDef = CRAFT_TYPES.find((ct) => ct.key === activeType)!;
    const subCats =
      typeDef.mode === 'weapon-family'
        ? WEAPON_FAMILIES
        : typeDef.mode === 'armor-material'
          ? ARMOR_MATERIALS
          : typeDef.mode === 'resource-material'
            ? RESOURCE_MATERIALS
            : null;

    subBoxEl.innerHTML = `
      ${
        subCats
          ? `<div class="option-list" style="margin-top:0;">${subCats
              .map(
                (s) =>
                  `<button type="button" class="option subcat-chip${activeSubcat === s.key ? ' active' : ''}" data-cat="${s.key}">${escapeHtml(trTerm(s.label, lang))}</button>`
              )
              .join('')}</div>`
          : ''
      }
      <div class="field-grid" style="margin-top:var(--s-3); max-width:420px;">
        ${
          typeDef.mode === 'flat'
            ? `<div class="field">
                 <label for="cpFlatSearch">${escapeHtml(t('pc.searchLabel'))}</label>
                 <input type="text" id="cpFlatSearch" placeholder="${escapeHtml(t('cp.searchPlaceholder'))}">
               </div>`
            : ''
        }
        <div class="field" style="max-width:130px;">
          <label for="cpTier">${escapeHtml(t('common.tier'))}</label>
          <select id="cpTier">
            <option value="">${escapeHtml(t('common.all'))}</option>
            ${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<option value="${n}">T${n}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="option-list" id="cpCraftResults"></div>`;

    subBoxEl.querySelectorAll<HTMLButtonElement>('.subcat-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeSubcat = chip.dataset.cat ?? activeSubcat;
        subBoxEl.querySelectorAll<HTMLButtonElement>('.subcat-chip').forEach((c) => {
          c.classList.toggle('active', c.dataset.cat === activeSubcat);
        });
        renderCraftList();
      });
    });

    subBoxEl.querySelector('#cpTier')?.addEventListener('change', renderCraftList);
    subBoxEl.querySelector('#cpFlatSearch')?.addEventListener('input', renderCraftList);
    renderCraftList();
  }

  function getFilteredCraftItems(): ItemEntry[] {
    if (!activeType) return [];
    const typeDef = CRAFT_TYPES.find((ct) => ct.key === activeType);
    if (!typeDef) return [];
    let list = CRAFTABLE_BY_TYPE.get(activeType) ?? [];

    if (typeDef.mode === 'weapon-family') {
      if (!activeSubcat) return [];
      const fam = WEAPON_FAMILIES.find((f) => f.key === activeSubcat);
      list = list.filter((i) => fam?.tokens?.includes(weaponFamilyToken(i.id)));
    } else if (typeDef.mode === 'armor-material') {
      if (!activeSubcat) return [];
      list = list.filter((i) => armorMaterialToken(i.id) === activeSubcat);
    } else if (typeDef.mode === 'resource-material') {
      if (!activeSubcat) return [];
      list = list.filter((i) => resourceMaterialToken(i.id) === activeSubcat);
    }

    const tierVal = subBoxEl.querySelector<HTMLSelectElement>('#cpTier')?.value ?? '';
    if (tierVal) list = list.filter((i) => String(i.tier) === tierVal);

    const searchInp = subBoxEl.querySelector<HTMLInputElement>('#cpFlatSearch');
    if (searchInp) {
      const q = normalizeText(searchInp.value);
      if (q) list = list.filter((i) => normalizeText(i.en).includes(q));
      else if (!tierVal && typeDef.mode === 'flat') return [];
    }
    return list;
  }

  function renderCraftList(): void {
    const outEl = subBoxEl.querySelector<HTMLElement>('#cpCraftResults');
    if (!outEl || !activeType) return;
    const list = getFilteredCraftItems();

    if (list.length === 0) {
      outEl.innerHTML = `<span class="hint">${escapeHtml(t('common.noData'))}</span>`;
      return;
    }

    outEl.innerHTML = '';
    list.slice(0, 40).forEach((item) => {
      const isSel = craftItem?.id === item.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option' + (isSel ? ' active' : '');
      btn.innerHTML = `${itemIconHtml(item.id, 0, 20)}<span>${escapeHtml(`${item.en} (T${item.tier})`)}</span>`;
      btn.addEventListener('click', () => {
        craftItem = isSel ? null : item;
        applyAutoBonusCity();
        renderChosen();
        renderCraftList();
        renderRecipe();
      });
      outEl.appendChild(btn);
    });
  }

  function renderChosen(): void {
    if (!craftItem) {
      chosenEl.innerHTML = `<span class="hint">${escapeHtml(t('bp.noneSlot'))}</span>`;
      fetchBtn.disabled = true;
      return;
    }
    fetchBtn.disabled = false;
    const fullId = buildAlbionItemId(craftItem.id, enchantLevel);
    const suffix = enchantLevel > 0 ? ` .${enchantLevel}` : '';
    const displayName = `${craftItem.en}${suffix}`;
    const fav = isFavorite(fullId);
    chosenEl.innerHTML = `
      <span>${escapeHtml(t('cp.craftingLabel'))}</span>
      ${itemIconHtml(fullId, enchantLevel, 24)}
      <span class="name">${escapeHtml(displayName)}</span>
      <button type="button" class="fav-star${fav ? ' active' : ''}" id="cpFavBtn" title="Favorite">${fav ? '★' : '☆'}</button>
      <button type="button" class="unselect-btn">${escapeHtml(t('bp.unselect'))}</button>`;
    chosenEl.querySelector('#cpFavBtn')?.addEventListener('click', (e) => {
      const next = toggleFavorite({ id: fullId, en: displayName, enchant: enchantLevel });
      const b = e.currentTarget as HTMLButtonElement;
      b.classList.toggle('active', next);
      b.textContent = next ? '★' : '☆';
    });
    chosenEl.querySelector('.unselect-btn')?.addEventListener('click', () => {
      craftItem = null;
      applyAutoBonusCity();
      renderChosen();
      renderCraftList();
      renderRecipe();
    });
  }

  function renderRecipe(): void {
    resultsEl.innerHTML = emptyStateHtml(t('cp.emptyTitle'), t('cp.emptyDetail'));
    if (!craftItem || !RECIPES[craftItem.id]) {
      recipePanelEl.style.display = 'none';
      return;
    }
    recipePanelEl.style.display = '';
    const ingredients = getEnchantedRecipeIngredients(RECIPES[craftItem.id], enchantLevel);
    recipeBodyEl.innerHTML = ingredients
      .map(
        (ing) => `
      <tr data-mat="${escapeHtml(ing.id)}">
        <td>
          <div style="display:flex; align-items:center; gap:8px;">
            ${itemIconHtml(ing.id, ing.id.includes('@') ? enchantLevel : 0, 20)}
            <span><b>${escapeHtml(materialName(ing.id))}</b>${ing.ret ? '' : ' <span class="hint">(no RRR)</span>'}</span>
          </div>
        </td>
        <td class="num">${ing.count}</td>
        <td class="num" data-cell="unit">—</td>
        <td class="num" data-cell="net">—</td>
      </tr>`
      )
      .join('');
    statusEl.textContent = '';
  }

  async function runCraftCalc(): Promise<void> {
    if (!craftItem || !RECIPES[craftItem.id]) return;
    const baseRecipe = RECIPES[craftItem.id];
    const ingredients = getEnchantedRecipeIngredients(baseRecipe, enchantLevel);
    const craftCity = cityEl.value;
    const rrr = Math.min(80, Math.max(0, parseFloat(rrrEl.value) || 0));
    const stationRate = Math.max(0, parseFloat(stationRateEl.value) || 0);
    const sellTaxPct = parseFloat(taxEl.value) || 0;
    const setupFeePct = parseFloat(setupEl.value) || 0;
    const deductionPct = sellTaxPct + setupFeePct;

    const refinedMatCount = ingredients.filter((i) => i.ret).reduce((sum, i) => sum + i.count, 0);
    const itemVal = estimateCraftItemValue(refinedMatCount, craftItem.tier, enchantLevel);
    const stationFee = calcStationFeeSilver(itemVal, stationRate);

    const { itemType, weaponFamKey, armorMat } = detectItemMeta(craftItem);
    const journalInfo = journalEl.checked
      ? getJournalForItem(itemType, weaponFamKey, armorMat, craftItem.tier, enchantLevel, refinedMatCount)
      : null;

    const targetItemId = buildAlbionItemId(craftItem.id, enchantLevel);
    const sellCities: string[] = [...ROYAL_CITIES];
    if (bmEl.checked) sellCities.push(BLACK_MARKET);

    const serverAtStart = getPrefs().server;
    setBusy(fetchBtn, true, t('cp.calculating'));
    resultsEl.innerHTML = skeletonHtml(6);
    statusEl.className = 'status';
    statusEl.textContent = t('cp.calculating');

    try {
      const matIdSet = new Set<string>(ingredients.map((i) => i.id));
      if (journalInfo) {
        matIdSet.add(journalInfo.emptyId);
        matIdSet.add(journalInfo.fullId);
      }

      // Internal crafting (raw -> refined) lookup specs
      const internalSpecs = new Map<
        string,
        { rawId: string; rawCount: number; catId: string | null; refineRrrFrac: number; refineFee: number }
      >();
      if (internalEl.checked) {
        const refineRrrFrac = calcReturnRate({ mode: 'refine', bonusCity: true, useFocus: false }) / 100;
        for (const ing of ingredients) {
          const m = ing.id.match(/^T([2-8])_(PLANKS|METALBAR|CLOTH|LEATHER)(?:_LEVEL(\d)@\d)?$/);
          if (!m) continue;
          const ingTier = parseInt(m[1], 10);
          const refKind = m[2];
          const ingEnch = m[3] ? parseInt(m[3], 10) : 0;
          const rawKind = REFINED_TO_RAW_MAP[refKind];
          const refRec = REFINING_RECIPES[ingTier];
          if (!rawKind || !refRec) continue;
          const rawId = buildAlbionItemId(`T${ingTier}_${rawKind}`, ingEnch);
          const catId =
            refRec.catalyst > 0
              ? buildAlbionItemId(`T${ingTier - 1}_${refKind}`, ingTier - 1 >= 4 ? ingEnch : 0)
              : null;
          matIdSet.add(rawId);
          if (catId) matIdSet.add(catId);
          internalSpecs.set(ing.id, {
            rawId,
            rawCount: refRec.raw,
            catId,
            refineRrrFrac,
            refineFee: calcStationFeeSilver(estimateRefinedItemValue(ingTier, ingEnch), stationRate),
          });
        }
      }

      // Direct Craft (.N) vs Base Craft (.0) + Enchant Upgrade comparison
      const enchCurrencyCount =
        enchantLevel >= 1 && enchantLevel <= 3 && craftItem.tier >= 4
          ? getEnchantCurrencyCount(craftItem.id)
          : null;
      const baseZeroIngredients =
        enchCurrencyCount !== null ? getEnchantedRecipeIngredients(baseRecipe, 0) : null;
      const upgradeSteps: Array<{ id: string; count: number }> = [];
      if (enchCurrencyCount !== null) {
        baseZeroIngredients?.forEach((i) => matIdSet.add(i.id));
        const tierPrefix = `T${craftItem.tier}`;
        if (enchantLevel >= 1) upgradeSteps.push({ id: `${tierPrefix}_RUNE`, count: enchCurrencyCount });
        if (enchantLevel >= 2) upgradeSteps.push({ id: `${tierPrefix}_SOUL`, count: enchCurrencyCount });
        if (enchantLevel >= 3) upgradeSteps.push({ id: `${tierPrefix}_RELIC`, count: enchCurrencyCount });
        upgradeSteps.forEach((s) => matIdSet.add(s.id));
      }

      const [matRows, sellRows, volumes] = await Promise.all([
        fetchPrices(serverAtStart, [...matIdSet], [craftCity], [1]),
        fetchPrices(serverAtStart, [targetItemId], sellCities, [1, 2, 3, 4, 5]),
        fetchDailyVolume(serverAtStart, [targetItemId], sellCities, [1, 2, 3, 4, 5]),
      ]);

      if (getPrefs().server !== serverAtStart) {
        const srvLabel = SERVERS.find((s) => s.host === getPrefs().server)?.label ?? '';
        resultsEl.innerHTML = emptyStateHtml(t('common.serverChanged'), t('common.serverChangedDetail', { server: srvLabel }));
        statusEl.textContent = '';
        return;
      }

      const matPrices = new Map<string, number>();
      matRows.forEach((r) => matPrices.set(r.item_id, r.sell_price_min || 0));

      let totalMatCost = 0;
      let totalInternalSaved = 0;
      const internalDetails: string[] = [];
      let anyMissing = false;
      ingredients.forEach((ing) => {
        const marketP = matPrices.get(ing.id) ?? 0;
        let chosenP = marketP;
        const spec = internalSpecs.get(ing.id);
        if (spec) {
          const rawP = matPrices.get(spec.rawId) ?? 0;
          const catP = spec.catId ? matPrices.get(spec.catId) ?? 0 : 0;
          if (rawP > 0 && (!spec.catId || catP > 0)) {
            const internalUnit = (rawP * spec.rawCount + catP) * (1 - spec.refineRrrFrac) + spec.refineFee;
            if (chosenP <= 0 || internalUnit < chosenP) {
              if (marketP > 0 && internalUnit < marketP) {
                const effMult = (ing.ret ? 1 - rrr / 100 : 1) * ing.count;
                totalInternalSaved += (marketP - internalUnit) * effMult;
                internalDetails.push(materialName(ing.id));
              }
              chosenP = internalUnit;
            }
          }
        }

        const row = recipeBodyEl.querySelector<HTMLElement>(`tr[data-mat="${CSS.escape(ing.id)}"]`);
        if (chosenP <= 0) {
          anyMissing = true;
          if (row) {
            row.querySelector('[data-cell="unit"]')!.textContent = t('common.noData');
            row.querySelector('[data-cell="net"]')!.textContent = '—';
          }
          return;
        }
        const effUnit = ing.ret ? chosenP * (1 - rrr / 100) : chosenP;
        const sub = effUnit * ing.count;
        totalMatCost += sub;
        if (row) {
          row.querySelector('[data-cell="unit"]')!.textContent = fmtSilver(chosenP);
          row.querySelector('[data-cell="net"]')!.textContent = fmtSilver(sub);
        }
      });

      const internalNoteHtml =
        totalInternalSaved > 0
          ? `<div class="compare-strip compare-strip--save"><span>${t('cp.internalSaved', {
              saved: fmtSilver(totalInternalSaved),
              details: escapeHtml(internalDetails.join(', ')),
            })}</span></div>`
          : '';

      let journalProfitPerItem = 0;
      let journalNoteHtml = '';
      if (journalInfo) {
        const emptyP = matPrices.get(journalInfo.emptyId) ?? 0;
        const fullP = matPrices.get(journalInfo.fullId) ?? 0;
        if (emptyP > 0 && fullP > emptyP) {
          const fullNet = fullP * (1 - deductionPct / 100);
          journalProfitPerItem = Math.max(0, (fullNet - emptyP) * journalInfo.fillFraction);
          if (journalProfitPerItem > 0) {
            const jLabel = lang === 'tr' ? journalInfo.kindLabelTr : journalInfo.kindLabelEn;
            journalNoteHtml = `<div class="inline-meta" style="margin-bottom:var(--s-3);">${escapeHtml(
              t('cp.journalBonus', { label: jLabel, profit: fmtSilver(journalProfitPerItem) })
            )}</div>`;
          }
        }
      }

      const totalCost = totalMatCost + (baseRecipe.silver || 0) + stationFee;

      let upgradeCompareHtml = '';
      if (!anyMissing && baseZeroIngredients && upgradeSteps.length > 0) {
        let baseMatCost = 0;
        let upgradeMissing = false;
        for (const ing of baseZeroIngredients) {
          const p = matPrices.get(ing.id) ?? 0;
          if (p <= 0) {
            upgradeMissing = true;
            break;
          }
          baseMatCost += (ing.ret ? p * (1 - rrr / 100) : p) * ing.count;
        }
        let currencyCost = 0;
        for (const step of upgradeSteps) {
          const cp = matPrices.get(step.id) ?? 0;
          if (cp <= 0) {
            upgradeMissing = true;
            break;
          }
          currencyCost += cp * step.count;
        }
        if (!upgradeMissing) {
          const baseStationFee = calcStationFeeSilver(
            estimateCraftItemValue(refinedMatCount, craftItem.tier, 0),
            stationRate
          );
          const upgradeTotalCost = baseMatCost + (baseRecipe.silver || 0) + baseStationFee + currencyCost;
          const diff = Math.abs(totalCost - upgradeTotalCost);
          if (diff >= 1) {
            const msg =
              totalCost <= upgradeTotalCost
                ? t('cp.directCheaper', {
                    ench: enchantLevel,
                    diff: fmtSilver(diff),
                    direct: fmtSilver(totalCost),
                    upgrade: fmtSilver(upgradeTotalCost),
                  })
                : t('cp.upgradeCheaper', {
                    ench: enchantLevel,
                    diff: fmtSilver(diff),
                    direct: fmtSilver(totalCost),
                    upgrade: fmtSilver(upgradeTotalCost),
                  });
            upgradeCompareHtml = `<div class="compare-strip"><span><b>${escapeHtml(
              t('cp.upgradeCompareTitle')
            )}:</b> ${msg}</span></div>`;
          }
        }
      }
      const sellMap = new Map<string, PriceRow>();
      sellRows.forEach((r) => {
        if (r.sell_price_min > 0) sellMap.set(`${r.city}|${r.quality}`, r);
      });

      let best: { profit: number; city: string; quality: number; row: PriceRow; vol: number | undefined } | null = null;
      const rowsHtml = Object.entries(QUALITY_LABELS)
        .map(([qStr, qLabels]) => {
          const q = parseInt(qStr, 10);
          const cells = sellCities
            .map((city) => {
              const r = sellMap.get(`${city}|${q}`);
              if (!r) return `<td class="num profit-na">—</td>`;
              const netSell = r.sell_price_min * (1 - deductionPct / 100);
              const profit = netSell - totalCost + journalProfitPerItem;
              const vol = volumes.get(`${targetItemId}|${city}|${q}`);
              if (!best || profit > best.profit) {
                best = { profit, city, quality: q, row: r, vol };
              }
              const cls = profit >= 0 ? 'profit-pos' : 'profit-neg';
              return `
                <td class="num cell-stack">
                  <div class="cell-sell">${fmtSilver(r.sell_price_min)}</div>
                  <div class="${cls}">${profit >= 0 ? '+' : ''}${fmtSilver(profit)}</div>
                </td>`;
            })
            .join('');
          return `<tr><td>${escapeHtml(qLabels[lang])}</td>${cells}</tr>`;
        })
        .join('');

      let verdict = '';
      if (!best) {
        verdict = verdictHtml('warn', escapeHtml(t('cp.verdictNoSell')));
      } else {
        const b = best as { profit: number; city: string; quality: number; row: PriceRow; vol: number | undefined };
        const qName = QUALITY_LABELS[b.quality]?.[lang] ?? `Q${b.quality}`;
        const warnTail = anyMissing ? t('cp.verdictWarnMissing') : '';
        const freshSub = freshnessHtml(b.row.sell_price_min_date, b.vol, lang);
        verdict =
          b.profit >= 0
            ? verdictHtml(
                'win',
                escapeHtml(
                  t('cp.verdictWin', {
                    craftCity,
                    sellCity: b.city,
                    quality: qName,
                    profit: fmtSilver(b.profit),
                  }) + warnTail
                ),
                freshSub,
                `+${fmtSilver(b.profit)} ${t('common.silver')}`
              )
            : verdictHtml(
                'warn',
                escapeHtml(
                  t('cp.verdictLoss', {
                    sellCity: b.city,
                    quality: qName,
                    profit: fmtSilver(b.profit),
                  }) + warnTail
                ),
                freshSub,
                `${fmtSilver(b.profit)} ${t('common.silver')}`
              );
      }

      resultsEl.innerHTML = `
        ${verdict}
        <section class="panel">
          <div class="panel-head"><h2 class="eyebrow">${escapeHtml(t('cp.matrixTitle'))}</h2></div>
          ${upgradeCompareHtml}
          ${internalNoteHtml}
          ${journalNoteHtml}
          <p class="hint" style="margin-bottom:var(--s-3);">${escapeHtml(t('cp.matrixNote', { cost: fmtSilver(totalCost), rrr }))}</p>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>${escapeHtml(t('common.quality'))}</th>
                  ${sellCities.map((c) => `<th class="num">${cityBadgeHtml(c)}</th>`).join('')}
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </section>`;

      statusEl.className = anyMissing ? 'status err' : 'status ok';
      statusEl.textContent = anyMissing ? t('cp.verdictWarnMissing') : t('common.recordsFound', { n: sellRows.length });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('common.fetchError', { msg }));
      statusEl.className = 'status err';
      statusEl.textContent = t('common.fetchError', { msg });
    } finally {
      setBusy(fetchBtn, false);
    }
  }

  async function runCategoryScan(): Promise<void> {
    const candidates = getFilteredCraftItems()
      .filter((i) => RECIPES[i.id] && i.tier >= 4)
      .slice(0, 18);
    if (candidates.length === 0) {
      statusEl.className = 'status err';
      statusEl.textContent = t('common.noData');
      return;
    }

    const craftCity = cityEl.value;
    const rrr = Math.min(80, Math.max(0, parseFloat(rrrEl.value) || 0));
    const stationRate = Math.max(0, parseFloat(stationRateEl.value) || 0);
    const deductionPct = (parseFloat(taxEl.value) || 0) + (parseFloat(setupEl.value) || 0);
    const sellCities: string[] = [...ROYAL_CITIES];
    if (bmEl.checked) sellCities.push(BLACK_MARKET);

    const matIdSet = new Set<string>();
    const targetIds: string[] = [];
    for (const item of candidates) {
      targetIds.push(buildAlbionItemId(item.id, enchantLevel));
      getEnchantedRecipeIngredients(RECIPES[item.id], enchantLevel).forEach((ing) => matIdSet.add(ing.id));
    }

    const serverAtStart = getPrefs().server;
    setBusy(scanCatBtn, true, t('cp.scanningCat'));
    resultsEl.innerHTML = skeletonHtml(6);
    statusEl.className = 'status';
    statusEl.textContent = t('cp.scanningCat');

    try {
      const [matRows, sellRows] = await Promise.all([
        fetchPrices(serverAtStart, [...matIdSet], [craftCity], [1]),
        fetchPrices(serverAtStart, targetIds, sellCities, [1, 2, 3]),
      ]);

      if (getPrefs().server !== serverAtStart) return;

      const matPrices = new Map<string, number>();
      matRows.forEach((r) => {
        if (r.sell_price_min > 0) matPrices.set(r.item_id, r.sell_price_min);
      });

      const sellByItem = new Map<string, PriceRow[]>();
      sellRows.forEach((r) => {
        if (r.sell_price_min <= 0) return;
        const arr = sellByItem.get(r.item_id) ?? [];
        arr.push(r);
        sellByItem.set(r.item_id, arr);
      });

      interface ScanHit {
        item: ItemEntry;
        targetId: string;
        cost: number;
        sellRow: PriceRow;
        profit: number;
        margin: number;
      }

      const ranked: ScanHit[] = [];
      for (const item of candidates) {
        const rec = RECIPES[item.id];
        const ings = getEnchantedRecipeIngredients(rec, enchantLevel);
        let matCost = 0;
        let missing = false;
        for (const ing of ings) {
          const p = matPrices.get(ing.id) ?? 0;
          if (p <= 0) {
            missing = true;
            break;
          }
          matCost += (ing.ret ? p * (1 - rrr / 100) : p) * ing.count;
        }
        if (missing) continue;
        const refCount = ings.filter((i) => i.ret).reduce((s, i) => s + i.count, 0);
        const stFee = calcStationFeeSilver(estimateCraftItemValue(refCount, item.tier, enchantLevel), stationRate);
        const totalCost = matCost + (rec.silver || 0) + stFee;
        if (totalCost <= 0) continue;

        const targetId = buildAlbionItemId(item.id, enchantLevel);
        const sRows = sellByItem.get(targetId) ?? [];
        let bestRow: PriceRow | null = null;
        let bestProfit = -Infinity;
        for (const sr of sRows) {
          const net = sr.sell_price_min * (1 - deductionPct / 100) - totalCost;
          if (net > bestProfit) {
            bestProfit = net;
            bestRow = sr;
          }
        }
        if (!bestRow) continue;
        ranked.push({
          item,
          targetId,
          cost: totalCost,
          sellRow: bestRow,
          profit: bestProfit,
          margin: (bestProfit / totalCost) * 100,
        });
      }

      ranked.sort((a, b) => b.profit - a.profit);
      if (ranked.length === 0) {
        resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('cp.verdictNoSell'));
        statusEl.className = 'status err';
        statusEl.textContent = t('common.noData');
        return;
      }

      const top = ranked[0];
      const verdict =
        top.profit >= 0
          ? verdictHtml(
              'win',
              escapeHtml(`${top.item.en}${enchantLevel > 0 ? ` .${enchantLevel}` : ''} → ${craftCity} → ${top.sellRow.city}`),
              freshnessHtml(top.sellRow.sell_price_min_date, undefined, lang),
              `+${fmtSilver(top.profit)} ${t('common.silver')}`
            )
          : verdictHtml(
              'warn',
              escapeHtml(`${top.item.en}${enchantLevel > 0 ? ` .${enchantLevel}` : ''} → ${top.sellRow.city}`),
              undefined,
              `${fmtSilver(top.profit)} ${t('common.silver')}`
            );

      const rowsHtml = ranked
        .map((hit, idx) => {
          const cls = hit.profit >= 0 ? 'profit-pos' : 'profit-neg';
          const qLabel = QUALITY_LABELS[hit.sellRow.quality]?.[lang] ?? `Q${hit.sellRow.quality}`;
          return `
            <tr class="clickable-row${idx === 0 && hit.profit >= 0 ? ' best-row' : ''}" data-load-item="${hit.item.id}">
              <td>${idx + 1}</td>
              <td><div style="display:flex; align-items:center; gap:8px;">${itemIconHtml(hit.targetId, enchantLevel, 20)}<b>${escapeHtml(hit.item.en)}${enchantLevel > 0 ? ` .${enchantLevel}` : ''}</b></div></td>
              <td class="num">${fmtSilver(hit.cost)}</td>
              <td>${cityBadgeHtml(hit.sellRow.city)} <span class="hint">(${escapeHtml(qLabel)} · ${fmtSilver(hit.sellRow.sell_price_min)})</span></td>
              <td class="num ${cls}">${hit.profit >= 0 ? '+' : ''}${fmtSilver(hit.profit)}</td>
              <td class="num ${cls}">${hit.margin.toFixed(1)}%</td>
            </tr>`;
        })
        .join('');

      resultsEl.innerHTML = `
        ${verdict}
        <section class="panel">
          <div class="panel-head"><h2 class="eyebrow">${escapeHtml(t('cp.catLeaderboard', { city: craftCity }))}</h2></div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>${escapeHtml(t('ff.colItem'))}</th>
                  <th class="num">${escapeHtml(t('rf.colCost'))}</th>
                  <th>${escapeHtml(t('ff.colSell'))}</th>
                  <th class="num">${escapeHtml(t('rf.colProfit'))}</th>
                  <th class="num">${escapeHtml(t('rf.colMargin'))}</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </section>`;

      resultsEl.querySelectorAll<HTMLTableRowElement>('tr[data-load-item]').forEach((row) => {
        row.addEventListener('click', () => {
          const found = ITEM_BY_ID.get(row.dataset.loadItem ?? '');
          if (!found) return;
          craftItem = found;
          applyAutoBonusCity();
          renderChosen();
          renderCraftList();
          renderRecipe();
          void runCraftCalc();
        });
      });

      statusEl.className = 'status ok';
      statusEl.textContent = t('common.recordsFound', { n: ranked.length });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('common.fetchError', { msg }));
      statusEl.className = 'status err';
      statusEl.textContent = t('common.fetchError', { msg });
    } finally {
      setBusy(scanCatBtn, false);
    }
  }

  fetchBtn.addEventListener('click', () => void runCraftCalc());
  scanCatBtn.addEventListener('click', () => void runCategoryScan());

  container.querySelectorAll<HTMLButtonElement>('[data-cp-ex]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = ITEM_BY_ID.get(btn.dataset.cpEx ?? '');
      if (!item) return;
      craftItem = item;
      enchantLevel = parseInt(btn.dataset.cpEnch ?? '0', 10) || 0;
      syncEnchPills();
      const { itemType, weaponFamKey, armorMat } = detectItemMeta(item);
      if (itemType) activeType = itemType;
      activeSubcat = weaponFamKey ?? armorMat ?? null;
      renderTypeRow();
      renderSubPicker();
      applyAutoBonusCity();
      renderChosen();
      renderRecipe();
      void runCraftCalc();
    });
  });

  enchBarEl.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((btn) => {
    btn.addEventListener('click', () => {
      enchantLevel = parseInt(btn.dataset.ench ?? '0', 10) || 0;
      syncEnchPills();
      renderChosen();
      renderRecipe();
    });
  });

  cityEl.addEventListener('change', () => {
    if (craftItem) {
      const { itemType, weaponFamKey, armorMat } = detectItemMeta(craftItem);
      const bCity = getCraftBonusCity(weaponFamKey, armorMat, itemType);
      bonusEl.checked = bCity !== null && cityEl.value === bCity;
      syncRrr();
    } else {
      updateAdvSummary();
    }
  });
  hideoutEl.addEventListener('change', syncRrr);
  dailyBonusEl.addEventListener('change', syncRrr);
  bonusEl.addEventListener('change', syncRrr);
  focusEl.addEventListener('change', syncRrr);
  rrrEl.addEventListener('input', updateAdvSummary);
  taxEl.addEventListener('input', updateAdvSummary);
  setupEl.addEventListener('input', updateAdvSummary);
  sellModeEl.addEventListener('change', syncFees);

  renderTypeRow();
  renderSubPicker();
  renderChosen();
  updateAdvSummary();
  resultsEl.innerHTML = emptyStateHtml(t('cp.emptyTitle'), t('cp.emptyDetail'));

  return () => {};
}
