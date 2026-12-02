import { fetchPrices } from '../core/api';
import {
  ARMOR_MATERIALS,
  ITEM_BY_ID,
  ITEM_DB,
  WEAPON_FAMILIES,
  armorMaterialToken,
  itemCategoryToken,
  normalizeText,
  weaponFamilyToken,
} from '../core/catalog';
import { buildAlbionItemId, fmtSilver } from '../core/economy';
import { t, trTerm } from '../core/i18n';
import { getPrefs } from '../core/prefs';
import { QUALITY_LABELS, ROYAL_CITIES, SERVERS, type ItemEntry, type PriceRow } from '../core/types';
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

const DEFAULT_SLOTS = [
  'Weapon',
  'Off-hand',
  'Head',
  'Armor',
  'Shoes',
  'Cape',
  'Food',
  'Potion',
  'Mount',
] as const;

const SLOT_CATEGORY_MAP: Record<string, string[]> = {
  Weapon: ['WEAPON'],
  'Off-hand': ['OFF'],
  Cape: ['CAPE'],
  Head: ['HEAD'],
  Armor: ['ARMOR'],
  Shoes: ['SHOES'],
  Food: ['FOOD'],
  Potion: ['POTION'],
  Mount: ['MOUNT'],
};

interface MetaBuildPreset {
  tierBadge: 'S' | 'A';
  labelTr: string;
  labelEn: string;
  items: ReadonlyArray<{ slotIdx: number; id: string; enchant: number }>;
}

const META_PRESETS: ReadonlyArray<MetaBuildPreset> = [
  {
    tierBadge: 'S',
    labelTr: 'Mist Bloodletter',
    labelEn: 'Mist Bloodletter',
    items: [
      { slotIdx: 0, id: 'T6_MAIN_RAPIER_MORGANA', enchant: 1 },
      { slotIdx: 1, id: 'T6_OFF_HORN_KEEPER', enchant: 1 },
      { slotIdx: 2, id: 'T6_HEAD_CLOTH_HELL', enchant: 1 },
      { slotIdx: 3, id: 'T6_ARMOR_LEATHER_SET3', enchant: 1 },
      { slotIdx: 4, id: 'T6_SHOES_PLATE_SET1', enchant: 1 },
      { slotIdx: 5, id: 'T6_CAPEITEM_UNDEAD', enchant: 0 },
      { slotIdx: 6, id: 'T7_MEAL_OMELETTE', enchant: 0 },
      { slotIdx: 7, id: 'T6_POTION_HEAL', enchant: 0 },
      { slotIdx: 8, id: 'T4_MOUNT_HORSE', enchant: 0 },
    ],
  },
  {
    tierBadge: 'S',
    labelTr: 'Corrupted Carving',
    labelEn: 'Corrupted Carving',
    items: [
      { slotIdx: 0, id: 'T6_2H_CLEAVER_HELL', enchant: 1 },
      { slotIdx: 2, id: 'T6_HEAD_LEATHER_SET2', enchant: 1 },
      { slotIdx: 3, id: 'T6_ARMOR_LEATHER_FEY', enchant: 1 },
      { slotIdx: 4, id: 'T6_SHOES_PLATE_SET1', enchant: 1 },
      { slotIdx: 5, id: 'T6_CAPEITEM_FW_MARTLOCK', enchant: 0 },
      { slotIdx: 6, id: 'T8_MEAL_STEW', enchant: 0 },
      { slotIdx: 7, id: 'T6_POTION_HEAL', enchant: 0 },
      { slotIdx: 8, id: 'T4_MOUNT_HORSE', enchant: 0 },
    ],
  },
  {
    tierBadge: 'S',
    labelTr: 'Solo Battleaxe',
    labelEn: 'Solo Battleaxe',
    items: [
      { slotIdx: 0, id: 'T6_MAIN_AXE', enchant: 1 },
      { slotIdx: 1, id: 'T6_OFF_TORCH', enchant: 1 },
      { slotIdx: 2, id: 'T6_HEAD_LEATHER_SET2', enchant: 1 },
      { slotIdx: 3, id: 'T6_ARMOR_LEATHER_SET1', enchant: 1 },
      { slotIdx: 4, id: 'T6_SHOES_PLATE_SET1', enchant: 1 },
      { slotIdx: 5, id: 'T6_CAPEITEM_FW_THETFORD', enchant: 0 },
      { slotIdx: 6, id: 'T8_MEAL_STEW', enchant: 0 },
      { slotIdx: 7, id: 'T6_POTION_HEAL', enchant: 0 },
      { slotIdx: 8, id: 'T4_MOUNT_HORSE', enchant: 0 },
    ],
  },
  {
    tierBadge: 'A',
    labelTr: 'ZvZ Permafrost',
    labelEn: 'ZvZ Permafrost',
    items: [
      { slotIdx: 0, id: 'T6_2H_ICECRYSTAL_UNDEAD', enchant: 2 },
      { slotIdx: 2, id: 'T6_HEAD_PLATE_SET3', enchant: 1 },
      { slotIdx: 3, id: 'T6_ARMOR_CLOTH_SET1', enchant: 1 },
      { slotIdx: 4, id: 'T6_SHOES_CLOTH_SET2', enchant: 1 },
      { slotIdx: 5, id: 'T6_CAPEITEM_FW_MARTLOCK', enchant: 0 },
      { slotIdx: 6, id: 'T7_MEAL_OMELETTE', enchant: 0 },
      { slotIdx: 7, id: 'T7_POTION_STONESKIN', enchant: 0 },
      { slotIdx: 8, id: 'T5_MOUNT_ARMORED_HORSE', enchant: 0 },
    ],
  },
  {
    tierBadge: 'A',
    labelTr: 'Group Holy Healer',
    labelEn: 'Group Holy Healer',
    items: [
      { slotIdx: 0, id: 'T6_MAIN_HOLYSTAFF', enchant: 1 },
      { slotIdx: 1, id: 'T6_OFF_CENSER_AVALON', enchant: 1 },
      { slotIdx: 2, id: 'T6_HEAD_CLOTH_ROYAL', enchant: 1 },
      { slotIdx: 3, id: 'T6_ARMOR_CLOTH_ROYAL', enchant: 1 },
      { slotIdx: 4, id: 'T6_SHOES_CLOTH_SET1', enchant: 1 },
      { slotIdx: 5, id: 'T6_CAPEITEM_FW_LYMHURST', enchant: 0 },
      { slotIdx: 6, id: 'T7_MEAL_OMELETTE', enchant: 0 },
      { slotIdx: 7, id: 'T7_POTION_STONESKIN', enchant: 0 },
      { slotIdx: 8, id: 'T5_MOUNT_ARMORED_HORSE', enchant: 0 },
    ],
  },
];

interface SlotItemState {
  slot: string;
  chosen: ItemEntry | null;
  enchant: number;
  activeCat: string;
}

export function mountBuildPrices(container: HTMLElement): () => void {
  const lang = getPrefs().lang;
  const selectedCities = new Set<string>(ROYAL_CITIES);
  const slotState: SlotItemState[] = DEFAULT_SLOTS.map((slot) => ({
    slot,
    chosen: null,
    enchant: 0,
    activeCat: '',
  }));
  let openSlotIdx: number | null = 0;

  container.innerHTML = `
    <main class="container">
      <header class="page-head">
        <div>
          <h1 class="page-title">${escapeHtml(t('bp.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('bp.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div class="panel-head">
            <span class="step-num">1</span>
            <h2 class="eyebrow">${escapeHtml(t('bp.step1'))}</h2>
          </div>

          <div class="example-bar" style="margin-top:0; margin-bottom:var(--s-4);">
            <span class="hint">${escapeHtml(t('bp.metaPresets'))}</span>
            ${META_PRESETS.map(
              (preset, idx) =>
                `<button type="button" class="example-chip" data-meta-preset="${idx}"><span class="tier-badge tier-badge--${preset.tierBadge.toLowerCase()}">${preset.tierBadge}</span><span>${escapeHtml(lang === 'tr' ? preset.labelTr : preset.labelEn)}</span></button>`
            ).join('')}
          </div>

          <div class="field-grid" style="max-width:560px; margin-bottom:var(--s-4);">
            <div class="field">
              <label for="bpBulkTier">${escapeHtml(t('bp.bulkTier'))}</label>
              <select id="bpBulkTier">
                ${[4, 5, 6, 7, 8].map((n) => `<option value="${n}"${n === 8 ? ' selected' : ''}>T${n}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="bpBulkEnch">${escapeHtml(t('bp.bulkEnchant'))}</label>
              <select id="bpBulkEnch">
                <option value="0" selected>.0</option>
                <option value="1">.1</option>
                <option value="2">.2</option>
                <option value="3">.3</option>
                <option value="4">.4</option>
              </select>
            </div>
            <div class="field">
              <span class="label">&nbsp;</span>
              <button class="btn btn--secondary" id="bpBulkBtn" type="button">${escapeHtml(t('bp.bulkApply'))}</button>
            </div>
          </div>

          <div id="bpSlots"></div>

          <details class="advanced-box" style="margin-top:var(--s-4);">
            <summary id="bpFilterSummary"></summary>
            <div class="field" style="max-width:240px;">
              <label for="bpQuality">${escapeHtml(t('common.quality'))}</label>
              <select id="bpQuality">
                ${Object.entries(QUALITY_LABELS)
                  .map(([q, lbls]) => `<option value="${q}">${escapeHtml(lbls[lang])}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field" style="margin-top:var(--s-3);">
              <span class="label">${escapeHtml(t('common.cities'))}</span>
              <div class="toggle-group" id="bpCities"></div>
            </div>
          </details>

          <div class="cmd-footer">
            <div class="action-bar">
              <button class="btn btn--primary" id="bpFetchBtn" type="button">${escapeHtml(t('bp.btnFetch'))}</button>
              <button class="btn btn--secondary" id="bpShareBtn" type="button">${escapeHtml(t('common.shareLink'))}</button>
            </div>
            <div class="status" id="bpStatus" aria-live="polite"></div>
          </div>
        </section>

        <div class="workspace-stack" id="bpResults"></div>
      </div>
    </main>
    ${footerHtml()}
  `;

  const slotsEl = container.querySelector<HTMLElement>('#bpSlots')!;
  const filterSummaryEl = container.querySelector<HTMLElement>('#bpFilterSummary')!;
  const qualityEl = container.querySelector<HTMLSelectElement>('#bpQuality')!;
  const citiesEl = container.querySelector<HTMLElement>('#bpCities')!;
  const fetchBtn = container.querySelector<HTMLButtonElement>('#bpFetchBtn')!;
  const shareBtn = container.querySelector<HTMLButtonElement>('#bpShareBtn')!;
  const statusEl = container.querySelector<HTMLElement>('#bpStatus')!;
  const resultsEl = container.querySelector<HTMLElement>('#bpResults')!;

  function setStatus(msg: string, kind?: 'ok' | 'err'): void {
    statusEl.className = 'status' + (kind ? ` ${kind}` : '');
    statusEl.textContent = msg;
  }

  function updateFilterSummary(): void {
    const q = parseInt(qualityEl.value, 10) || 1;
    const qName = QUALITY_LABELS[q]?.[lang] ?? 'Normal';
    filterSummaryEl.textContent = t('bp.filterSummary', {
      cities: selectedCities.size,
      quality: qName,
    });
  }

  function itemsInCategory(slot: string, catKey: string, tier: string): ItemEntry[] {
    let list: ItemEntry[];
    if (slot === 'Weapon') {
      const fam = WEAPON_FAMILIES.find((f) => f.key === catKey);
      if (!fam || !fam.tokens) return [];
      list = ITEM_DB.filter((i) => itemCategoryToken(i.id) === 'WEAPON' && fam.tokens!.includes(weaponFamilyToken(i.id)));
    } else {
      list = ITEM_DB.filter((i) => itemCategoryToken(i.id) === slot.toUpperCase() && armorMaterialToken(i.id) === catKey);
    }
    return tier ? list.filter((i) => String(i.tier) === tier) : list;
  }

  function searchSlotItems(slot: string, query: string, tier: string): ItemEntry[] {
    const allowed = SLOT_CATEGORY_MAP[slot] ?? [];
    let list = ITEM_DB.filter((i) => allowed.includes(itemCategoryToken(i.id)));
    if (tier) list = list.filter((i) => String(i.tier) === tier);
    const nq = normalizeText(query);
    if (nq) {
      const rawQ = query.trim().toLowerCase();
      list = list.filter((i) => normalizeText(i.en).includes(nq) || i.id.toLowerCase().includes(rawQ));
    } else if (!tier) {
      return [];
    }
    return list.slice(0, 20);
  }

  function renderSlotSummary(idx: number, rowEl: HTMLElement): void {
    const s = slotState[idx];
    const summaryEl = rowEl.querySelector<HTMLElement>('.slot-summary')!;
    const actionEl = rowEl.querySelector<HTMLElement>('.slot-action-label')!;
    const chosenEl = rowEl.querySelector<HTMLElement>('.slot-chosen')!;

    if (!s.chosen) {
      summaryEl.innerHTML = `<span class="hint">${escapeHtml(t('bp.noneSlot'))}</span>`;
      actionEl.textContent = t('bp.pickSlot');
      chosenEl.innerHTML = `<span class="hint">${escapeHtml(t('bp.noneSlot'))}</span>`;
      return;
    }

    const fullId = buildAlbionItemId(s.chosen.id, s.enchant);
    const suffix = s.enchant > 0 ? ` .${s.enchant}` : '';
    const displayName = `${s.chosen.en}${suffix}`;
    summaryEl.innerHTML = `${itemIconHtml(fullId, s.enchant, 20)}<span>${escapeHtml(displayName)}</span>`;
    actionEl.textContent = t('bp.changeSlot');
    chosenEl.innerHTML = `
      ${itemIconHtml(fullId, s.enchant, 24)}
      <span class="name">${escapeHtml(displayName)}</span>
      <button type="button" class="unselect-btn">${escapeHtml(t('bp.unselect'))}</button>`;
    chosenEl.querySelector('.unselect-btn')?.addEventListener('click', () => {
      s.chosen = null;
      renderSlotSummary(idx, rowEl);
      renderSlotOptions(idx, rowEl);
    });
  }

  function renderAllSlotSummaries(): void {
    slotsEl.querySelectorAll<HTMLElement>('.slot-row').forEach((rowEl) => {
      const idx = parseInt(rowEl.dataset.row ?? '0', 10);
      rowEl.querySelector<HTMLSelectElement>('.slot-enchant')!.value = String(slotState[idx].enchant);
      renderSlotSummary(idx, rowEl);
    });
  }

  function renderSlotOptions(idx: number, rowEl: HTMLElement): void {
    const s = slotState[idx];
    const outEl = rowEl.querySelector<HTMLElement>('.slot-results')!;
    const tierVal = rowEl.querySelector<HTMLSelectElement>('.slot-tier')!.value;
    const isCatSlot = ['Weapon', 'Head', 'Armor', 'Shoes'].includes(s.slot);

    let list: ItemEntry[] = [];
    if (isCatSlot) {
      if (!s.activeCat) {
        outEl.innerHTML = '';
        return;
      }
      list = itemsInCategory(s.slot, s.activeCat, tierVal);
    } else {
      const q = rowEl.querySelector<HTMLInputElement>('.slot-search')!.value;
      list = searchSlotItems(s.slot, q, tierVal);
    }

    if (list.length === 0) {
      outEl.innerHTML = s.activeCat || tierVal ? `<span class="hint">${escapeHtml(t('common.noData'))}</span>` : '';
      return;
    }

    outEl.innerHTML = '';
    list.forEach((item) => {
      const isSel = s.chosen?.id === item.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option' + (isSel ? ' active' : '');
      btn.innerHTML = `${itemIconHtml(item.id, 0, 20)}<span>${escapeHtml(`${item.en} (T${item.tier})`)}</span>`;
      btn.addEventListener('click', () => {
        s.chosen = isSel ? null : item;
        renderSlotSummary(idx, rowEl);
        renderSlotOptions(idx, rowEl);
      });
      outEl.appendChild(btn);
    });
  }

  function syncAccordion(): void {
    slotsEl.querySelectorAll<HTMLElement>('.slot-row').forEach((rowEl) => {
      const idx = parseInt(rowEl.dataset.row ?? '0', 10);
      const isOpen = openSlotIdx === idx;
      rowEl.classList.toggle('open', isOpen);
      rowEl.querySelector<HTMLButtonElement>('.slot-head')?.setAttribute('aria-expanded', String(isOpen));
    });
  }

  function buildSlotRows(): void {
    slotsEl.innerHTML = slotState
      .map((s, idx) => {
        const categories = s.slot === 'Weapon' ? WEAPON_FAMILIES : ['Head', 'Armor', 'Shoes'].includes(s.slot) ? ARMOR_MATERIALS : null;
        return `
        <div class="slot-row${openSlotIdx === idx ? ' open' : ''}" data-row="${idx}">
          <button type="button" class="slot-head" aria-expanded="${openSlotIdx === idx}">
            <div class="slot-head-left">
              <span class="slot-name">${escapeHtml(trTerm(s.slot, lang))}</span>
              <span class="slot-summary"><span class="hint">${escapeHtml(t('bp.noneSlot'))}</span></span>
            </div>
            <div class="slot-head-right">
              <span class="slot-action-label">${escapeHtml(t('bp.pickSlot'))}</span>
              <span>▾</span>
            </div>
          </button>
          <div class="slot-body">
            <div class="slot-picker">
              <div class="row">
                ${
                  categories
                    ? ''
                    : `<div class="field" style="min-width:190px;">
                         <label>${escapeHtml(t('pc.searchLabel'))}</label>
                         <input type="text" class="slot-search" placeholder="${escapeHtml(t('bp.searchPlaceholder'))}">
                       </div>`
                }
                <div class="field" style="max-width:105px;">
                  <label>${escapeHtml(t('common.tier'))}</label>
                  <select class="slot-tier">
                    <option value="">${escapeHtml(t('common.all'))}</option>
                    ${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<option value="${n}">T${n}</option>`).join('')}
                  </select>
                </div>
                <div class="field" style="max-width:95px;">
                  <label>Enchant</label>
                  <select class="slot-enchant">
                    <option value="0">.0</option><option value="1">.1</option>
                    <option value="2">.2</option><option value="3">.3</option><option value="4">.4</option>
                  </select>
                </div>
              </div>
              ${
                categories
                  ? `<div class="option-list">${categories
                      .map((c) => `<button type="button" class="option cat-chip" data-cat="${c.key}">${escapeHtml(trTerm(c.label, lang))}</button>`)
                      .join('')}</div>`
                  : ''
              }
              <div class="slot-results option-list"></div>
              <div class="slot-chosen"><span class="hint">${escapeHtml(t('bp.noneSlot'))}</span></div>
            </div>
          </div>
        </div>`;
      })
      .join('');

    slotsEl.querySelectorAll<HTMLElement>('.slot-row').forEach((rowEl) => {
      const idx = parseInt(rowEl.dataset.row ?? '0', 10);
      rowEl.querySelector<HTMLButtonElement>('.slot-head')?.addEventListener('click', () => {
        openSlotIdx = openSlotIdx === idx ? null : idx;
        syncAccordion();
      });

      rowEl.querySelectorAll<HTMLButtonElement>('.cat-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          const key = chip.dataset.cat ?? '';
          slotState[idx].activeCat = slotState[idx].activeCat === key ? '' : key;
          rowEl.querySelectorAll<HTMLButtonElement>('.cat-chip').forEach((c) => {
            c.classList.toggle('active', c.dataset.cat === slotState[idx].activeCat);
          });
          renderSlotOptions(idx, rowEl);
        });
      });

      rowEl.querySelector('.slot-tier')?.addEventListener('change', () => renderSlotOptions(idx, rowEl));
      rowEl.querySelector('.slot-search')?.addEventListener('input', () => renderSlotOptions(idx, rowEl));
      rowEl.querySelector<HTMLSelectElement>('.slot-enchant')?.addEventListener('change', (e) => {
        slotState[idx].enchant = parseInt((e.target as HTMLSelectElement).value, 10) || 0;
        renderSlotSummary(idx, rowEl);
      });
    });
  }

  function renderCities(): void {
    citiesEl.innerHTML = '';
    ROYAL_CITIES.forEach((city) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toggle' + (selectedCities.has(city) ? ' active' : '');
      btn.textContent = city;
      btn.addEventListener('click', () => {
        if (selectedCities.has(city)) selectedCities.delete(city);
        else selectedCities.add(city);
        renderCities();
        updateFilterSummary();
      });
      citiesEl.appendChild(btn);
    });
  }

  container.querySelector('#bpBulkBtn')?.addEventListener('click', () => {
    const targetTier = container.querySelector<HTMLSelectElement>('#bpBulkTier')!.value;
    const targetEnch = parseInt(container.querySelector<HTMLSelectElement>('#bpBulkEnch')!.value, 10) || 0;
    let applied = 0;
    let missing = 0;
    slotsEl.querySelectorAll<HTMLElement>('.slot-row').forEach((rowEl) => {
      const idx = parseInt(rowEl.dataset.row ?? '0', 10);
      const s = slotState[idx];
      if (!s.chosen) return;
      const newId = `T${targetTier}${s.chosen.id.replace(/^T\d+/, '')}`;
      const found = ITEM_DB.find((i) => i.id === newId);
      if (found) {
        s.chosen = found;
        applied++;
      } else {
        missing++;
      }
      s.enchant = targetEnch;
      rowEl.querySelector<HTMLSelectElement>('.slot-enchant')!.value = String(targetEnch);
      renderSlotSummary(idx, rowEl);
    });
    const missStr = missing > 0 ? t('bp.bulkMissing', { n: missing }) : '';
    setStatus(t('bp.bulkApplied', { applied, tier: targetTier, ench: targetEnch, missing: missStr }), missing > 0 ? 'err' : 'ok');
  });

  function renderResults(lineItems: Array<{ id: string; en: string; slot: string; enchant: number }>, rows: PriceRow[]): void {
    const priceMap = new Map<string, Map<string, number>>();
    rows.forEach((r) => {
      if (!priceMap.has(r.item_id)) priceMap.set(r.item_id, new Map());
      priceMap.get(r.item_id)!.set(r.city, r.sell_price_min || 0);
    });

    const cities = Array.from(selectedCities);
    const cityTotals = cities.map((city) => {
      let total = 0;
      let found = 0;
      lineItems.forEach((li) => {
        const p = priceMap.get(li.id)?.get(city) ?? 0;
        if (p > 0) {
          found++;
          total += p;
        }
      });
      return { city, total, found, complete: found === lineItems.length };
    });

    const perItem = lineItems.map((li) => {
      const m = priceMap.get(li.id);
      let best: { city: string; price: number } | null = null;
      if (m) {
        for (const [city, price] of m.entries()) {
          if (price > 0 && (!best || price < best.price)) {
            best = { city, price };
          }
        }
      }
      return { ...li, best };
    });

    const mixedTotal = perItem.reduce((sum, x) => sum + (x.best?.price ?? 0), 0);
    const completeCities = cityTotals.filter((c) => c.complete).sort((a, b) => a.total - b.total);
    const incompleteCities = cityTotals.filter((c) => !c.complete).sort((a, b) => b.found - a.found);

    const verdict =
      completeCities.length > 0
        ? verdictHtml(
            'win',
            escapeHtml(
              t('bp.verdictWin', {
                city: completeCities[0].city,
                total: fmtSilver(completeCities[0].total),
                mixed: fmtSilver(mixedTotal),
                save: fmtSilver(Math.max(0, completeCities[0].total - mixedTotal)),
              })
            ),
            undefined,
            `${fmtSilver(completeCities[0].total)} ${t('common.silver')}`
          )
        : verdictHtml(
            'warn',
            escapeHtml(t('bp.verdictNoFull', { mixed: fmtSilver(mixedTotal) })),
            undefined,
            `${fmtSilver(mixedTotal)} ${t('common.silver')}`
          );

    const cityRowsHtml = [...completeCities, ...incompleteCities]
      .map((c, i) => {
        const detailId = `bp-det-${i}`;
        const detailRows = lineItems
          .map((li) => {
            const p = priceMap.get(li.id)?.get(c.city) ?? 0;
            return `
              <tr>
                <td>${itemIconHtml(li.id, li.enchant, 20)} <b>${escapeHtml(trTerm(li.slot, lang))}</b> — ${escapeHtml(li.en)}</td>
                <td class="num ${p > 0 ? 'profit-pos' : 'profit-neg'}">${p > 0 ? fmtSilver(p) : escapeHtml(t('common.noData'))}</td>
              </tr>`;
          })
          .join('');
        return `
          <tr class="city-row${c.complete && completeCities[0]?.city === c.city ? ' best-row' : ''}" data-target="${detailId}">
            <td><span class="chev">▶</span>${cityBadgeHtml(c.city)}</td>
            <td class="num">${c.found}/${lineItems.length}</td>
            <td class="num">${c.found > 0 ? fmtSilver(c.total) : '—'}</td>
            <td><span class="pill ${c.complete ? 'win' : ''}">${escapeHtml(t(c.complete ? 'bp.complete' : 'bp.missing'))}</span></td>
          </tr>
          <tr class="city-detail" id="${detailId}">
            <td colspan="4">
              <div class="city-detail-inner">
                <table><tbody>${detailRows}</tbody></table>
              </div>
            </td>
          </tr>`;
      })
      .join('');

    const mixedRowsHtml = perItem
      .map(
        (li) => `
        <tr>
          <td>${itemIconHtml(li.id, li.enchant, 20)} <b>${escapeHtml(trTerm(li.slot, lang))}</b> — ${escapeHtml(li.en)}</td>
          <td>${li.best ? cityBadgeHtml(li.best.city) : escapeHtml(t('common.noData'))}</td>
          <td class="num">${li.best ? fmtSilver(li.best.price) : '—'}</td>
        </tr>`
      )
      .join('');

    resultsEl.innerHTML = `
      ${verdict}
      <section class="panel">
        <div class="panel-head"><h2 class="eyebrow">${escapeHtml(t('bp.cityTableTitle'))}</h2></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>${escapeHtml(t('common.city'))}</th><th class="num">${escapeHtml(t('bp.colAvail'))}</th><th class="num">${escapeHtml(t('bp.colTotal'))}</th><th>${escapeHtml(t('bp.colStatus'))}</th></tr></thead>
            <tbody>${cityRowsHtml}</tbody>
          </table>
        </div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2 class="eyebrow">${escapeHtml(t('bp.mixedTableTitle'))}</h2></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>${escapeHtml(t('bp.colSlotItem'))}</th><th>${escapeHtml(t('common.city'))}</th><th class="num">${escapeHtml(t('bp.colTotal'))}</th></tr></thead>
            <tbody>${mixedRowsHtml}</tbody>
            <tfoot><tr><td colspan="2" class="num"><b>${escapeHtml(t('bp.mixedTotal'))}</b></td><td class="num"><b>${fmtSilver(mixedTotal)}</b></td></tr></tfoot>
          </table>
        </div>
      </section>`;

    resultsEl.querySelectorAll<HTMLElement>('tr.city-row').forEach((row) => {
      row.addEventListener('click', () => {
        const det = resultsEl.querySelector<HTMLElement>(`#${row.dataset.target}`);
        if (!det) return;
        const willOpen = !det.classList.contains('open');
        row.classList.toggle('open', willOpen);
        det.classList.toggle('open', willOpen);
      });
    });
  }

  async function runBuildCalc(): Promise<void> {
    const lineItems = slotState
      .filter((s) => s.chosen !== null)
      .map((s) => ({
        id: buildAlbionItemId(s.chosen!.id, s.enchant),
        en: s.chosen!.en + (s.enchant > 0 ? ` .${s.enchant}` : ''),
        slot: s.slot,
        enchant: s.enchant,
      }));

    if (lineItems.length === 0) {
      setStatus(t('bp.errNoSlot'), 'err');
      return;
    }
    const cities = Array.from(selectedCities);
    if (cities.length === 0) {
      setStatus(t('pc.errNoCity'), 'err');
      return;
    }

    const quality = parseInt(qualityEl.value, 10) || 1;
    const serverAtStart = getPrefs().server;
    setBusy(fetchBtn, true, t('bp.fetching'));
    resultsEl.innerHTML = skeletonHtml(6);
    setStatus(t('bp.fetching'));

    try {
      const rows = await fetchPrices(
        serverAtStart,
        lineItems.map((l) => l.id),
        cities,
        [quality]
      );
      if (getPrefs().server !== serverAtStart) {
        const srvLabel = SERVERS.find((s) => s.host === getPrefs().server)?.label ?? '';
        resultsEl.innerHTML = emptyStateHtml(t('common.serverChanged'), t('common.serverChangedDetail', { server: srvLabel }));
        setStatus('');
        return;
      }
      renderResults(lineItems, rows);
      setStatus(t('common.recordsFound', { n: rows.length }), 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('common.fetchError', { msg }));
      setStatus(t('common.fetchError', { msg }), 'err');
    } finally {
      setBusy(fetchBtn, false);
    }
  }

  fetchBtn.addEventListener('click', () => void runBuildCalc());

  container.querySelectorAll<HTMLButtonElement>('[data-meta-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.metaPreset ?? '-1', 10);
      const preset = META_PRESETS[idx];
      if (!preset) return;
      slotState.forEach((s) => {
        s.chosen = null;
        s.enchant = 0;
      });
      preset.items.forEach((p) => {
        const found = ITEM_BY_ID.get(p.id);
        if (found && slotState[p.slotIdx]) {
          slotState[p.slotIdx].chosen = found;
          slotState[p.slotIdx].enchant = p.enchant;
        }
      });
      openSlotIdx = null;
      syncAccordion();
      renderAllSlotSummaries();
      void runBuildCalc();
    });
  });

  shareBtn.addEventListener('click', async () => {
    const parts = slotState
      .map((s, idx) => (s.chosen ? `${idx}:${s.chosen.id}:${s.enchant}` : null))
      .filter((x): x is string => x !== null);
    if (parts.length === 0) {
      setStatus(t('bp.errNoSlot'), 'err');
      return;
    }
    const q = qualityEl.value || '1';
    const hash = `#/build-prices?build=${encodeURIComponent(parts.join(','))}&q=${q}`;
    const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState({}, '', hash);
    try {
      await navigator.clipboard.writeText(fullUrl);
    } catch {
      // Clipboard may be blocked
    }
    setStatus(t('common.linkCopied'), 'ok');
  });

  qualityEl.addEventListener('change', updateFilterSummary);
  buildSlotRows();
  renderCities();
  updateFilterSummary();
  resultsEl.innerHTML = emptyStateHtml(t('bp.emptyTitle'), t('bp.emptyDetail'));

  const qIndex = window.location.hash.indexOf('?');
  if (qIndex >= 0) {
    const params = new URLSearchParams(window.location.hash.slice(qIndex + 1));
    const buildParam = params.get('build');
    const qParam = params.get('q');
    if (qParam && QUALITY_LABELS[parseInt(qParam, 10)]) {
      qualityEl.value = qParam;
      updateFilterSummary();
    }
    if (buildParam) {
      let loaded = 0;
      buildParam.split(',').forEach((entry) => {
        const [idxStr, id, enchStr] = entry.split(':');
        const idx = parseInt(idxStr ?? '', 10);
        const ench = parseInt(enchStr ?? '0', 10) || 0;
        const found = id ? ITEM_BY_ID.get(id) : undefined;
        if (found && slotState[idx]) {
          slotState[idx].chosen = found;
          slotState[idx].enchant = Math.max(0, Math.min(4, ench));
          loaded++;
        }
      });
      if (loaded > 0) {
        openSlotIdx = null;
        syncAccordion();
        renderAllSlotSummaries();
        void runBuildCalc();
      }
    }
  }

  return () => {};
}
