import { ITEM_BY_ID, ITEM_DB, normalizeText } from '../core/catalog';
import { buildAlbionItemId } from '../core/economy';
import { t } from '../core/i18n';
import type { ItemEntry } from '../core/types';
import { escapeHtml, itemIconHtml, pillBarHtml } from './components';

export interface ItemPickerExample {
  id: string;
  label: string;
  enchant?: number;
  tier?: number;
}

export interface ItemPickerOptions {
  inputId?: string;
  placeholder?: string;
  searchLabel?: string;
  tiers?: ReadonlyArray<string>;
  initialTier?: string;
  enchants?: ReadonlyArray<number>;
  initialEnchant?: number;
  requireQueryForResults?: boolean;
  filterItem?: (item: ItemEntry) => boolean;
  examples?: ReadonlyArray<ItemPickerExample>;
  examplesLabel?: string;
  isSelected?: (item: ItemEntry, enchant: number) => boolean;
  formatItemIdForIcon?: (item: ItemEntry, enchant: number) => string;
  formatItemLabel?: (item: ItemEntry, enchant: number) => string;
  maxResults?: number;
  compact?: boolean;
  onSelect: (item: ItemEntry, enchant: number, tier: string) => void;
  onExample?: (ex: ItemPickerExample) => void;
  onStateChange?: (tier: string, enchant: number) => void;
}

export interface ItemPickerController {
  getTier: () => string;
  getEnchant: () => number;
  setTier: (tier: string) => void;
  setEnchant: (enchant: number) => void;
  setQuery: (q: string) => void;
  clearQuery: () => void;
  refresh: () => void;
}

let pickerSeq = 0;

export function mountItemPicker(
  host: HTMLElement,
  opts: ItemPickerOptions
): ItemPickerController {
  const uid = `aop_${++pickerSeq}`;
  const inputId = opts.inputId ?? `${uid}_search`;
  const tiers = opts.tiers ?? ['', '4', '5', '6', '7', '8'];
  const enchants = opts.enchants ?? [0, 1, 2, 3, 4];
  const hasTiers = tiers.length > 0;
  const hasEnchants = enchants.length > 0;
  const maxResults = opts.maxResults ?? 20;

  let activeTier = opts.initialTier ?? (tiers.includes('') ? '' : tiers[0] ?? '');
  let activeEnchant = opts.initialEnchant ?? (enchants[0] ?? 0);

  const tierPills = tiers.map((v) => ({
    value: v,
    label: v === '' ? t('common.all') : `T${v}`,
  }));
  const enchPills = enchants.map((n) => ({
    value: String(n),
    label: `.${n}`,
  }));

  host.innerHTML = `
    <div class="picker-shell${opts.compact ? ' picker-shell--compact' : ''}">
      <div class="picker-grid">
        <div class="field picker-search-field">
          <label for="${escapeHtml(inputId)}">${escapeHtml(opts.searchLabel ?? t('pc.searchLabel'))}</label>
          <div class="picker-input-wrap">
            <svg class="picker-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>
            </svg>
            <input type="text" id="${escapeHtml(inputId)}" placeholder="${escapeHtml(opts.placeholder ?? t('pc.searchPlaceholder'))}" autocomplete="off">
            <button type="button" class="picker-clear-btn" id="${uid}_clr" aria-label="${escapeHtml(t('common.clear'))}" style="display:none;"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
          </div>
        </div>
        ${
          hasTiers
            ? `<div class="field">
                <span class="label">${escapeHtml(t('common.tier'))}</span>
                ${pillBarHtml(tierPills, activeTier, `${uid}_tiers`, 'tier')}
              </div>`
            : ''
        }
        ${
          hasEnchants
            ? `<div class="field">
                <span class="label">${escapeHtml(t('common.enchant'))}</span>
                ${pillBarHtml(enchPills, String(activeEnchant), `${uid}_enchs`, 'ench')}
              </div>`
            : ''
        }
      </div>

      ${
        opts.examples && opts.examples.length > 0
          ? `<div class="example-bar">
              <span class="hint">${escapeHtml(opts.examplesLabel ?? t('common.examples'))}</span>
              ${opts.examples
                .map(
                  (ex, idx) =>
                    `<button type="button" class="example-chip" data-picker-ex="${idx}">${escapeHtml(ex.label)}</button>`
                )
                .join('')}
            </div>`
          : ''
      }

      <div class="option-list picker-results" id="${uid}_res"></div>
    </div>
  `;

  const searchEl = host.querySelector<HTMLInputElement>(`#${CSS.escape(inputId)}`)!;
  const clearBtn = host.querySelector<HTMLButtonElement>(`#${uid}_clr`)!;
  const tierBarEl = host.querySelector<HTMLElement>(`#${uid}_tiers`);
  const enchBarEl = host.querySelector<HTMLElement>(`#${uid}_enchs`);
  const resEl = host.querySelector<HTMLElement>(`#${uid}_res`)!;

  function syncPills(): void {
    tierBarEl?.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tier === activeTier);
    });
    enchBarEl?.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((b) => {
      b.classList.toggle('active', b.dataset.ench === String(activeEnchant));
    });
  }

  function renderResults(): void {
    const raw = searchEl.value.trim();
    clearBtn.style.display = raw ? '' : 'none';

    if (opts.requireQueryForResults && !raw) {
      resEl.innerHTML = '';
      return;
    }
    if (!raw && (!hasTiers || activeTier === '')) {
      resEl.innerHTML = '';
      return;
    }

    const qLower = raw.toLowerCase();
    const nq = normalizeText(raw);
    const seen = new Set<string>();
    const matches: ItemEntry[] = [];

    for (const item of ITEM_DB) {
      if (hasTiers && activeTier && String(item.tier) !== activeTier) continue;
      if (opts.filterItem && !opts.filterItem(item)) continue;
      if (raw) {
        const hit =
          normalizeText(item.en).includes(nq) ||
          item.en.toLowerCase().includes(qLower) ||
          item.id.toLowerCase().includes(qLower);
        if (!hit) continue;
      }
      const dedupeKey = `${item.id}|${item.tier}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      matches.push(item);
      if (matches.length >= maxResults) break;
    }

    if (matches.length === 0) {
      resEl.innerHTML = `<span class="hint">${escapeHtml(t('common.noData'))}</span>`;
      return;
    }

    resEl.innerHTML = '';
    for (const item of matches) {
      const iconId = opts.formatItemIdForIcon
        ? opts.formatItemIdForIcon(item, activeEnchant)
        : buildAlbionItemId(item.id, activeEnchant);
      const label = opts.formatItemLabel
        ? opts.formatItemLabel(item, activeEnchant)
        : `${item.en}${activeEnchant > 0 ? ` .${activeEnchant}` : ''} (T${item.tier})`;
      const selected = opts.isSelected ? opts.isSelected(item, activeEnchant) : false;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option' + (selected ? ' active' : '');
      btn.innerHTML = `${itemIconHtml(iconId, activeEnchant, opts.compact ? 18 : 20)}<span>${escapeHtml(label)}</span>`;
      btn.addEventListener('click', () => {
        opts.onSelect(item, activeEnchant, activeTier);
        renderResults();
      });
      resEl.appendChild(btn);
    }
  }

  searchEl.addEventListener('input', renderResults);
  clearBtn.addEventListener('click', () => {
    searchEl.value = '';
    searchEl.focus();
    renderResults();
  });

  tierBarEl?.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTier = btn.dataset.tier ?? '';
      syncPills();
      opts.onStateChange?.(activeTier, activeEnchant);
      renderResults();
    });
  });

  enchBarEl?.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeEnchant = parseInt(btn.dataset.ench ?? '0', 10) || 0;
      syncPills();
      opts.onStateChange?.(activeTier, activeEnchant);
      renderResults();
    });
  });

  host.querySelectorAll<HTMLButtonElement>('[data-picker-ex]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.pickerEx ?? '-1', 10);
      const ex = opts.examples?.[idx];
      if (!ex) return;
      if (opts.onExample) {
        opts.onExample(ex);
        syncPills();
        renderResults();
        return;
      }
      const baseId = ex.id.replace(/_LEVEL\d+@\d+$/, '').replace(/@\d+$/, '');
      const found = ITEM_BY_ID.get(baseId);
      if (!found) return;
      if (typeof ex.enchant === 'number' && hasEnchants) activeEnchant = ex.enchant;
      if (typeof ex.tier === 'number' && tiers.includes(String(ex.tier))) activeTier = String(ex.tier);
      syncPills();
      opts.onSelect(found, activeEnchant, activeTier);
      renderResults();
    });
  });

  return {
    getTier: () => activeTier,
    getEnchant: () => activeEnchant,
    setTier: (tier: string) => {
      activeTier = tier;
      syncPills();
      renderResults();
    },
    setEnchant: (enchant: number) => {
      activeEnchant = enchant;
      syncPills();
      renderResults();
    },
    setQuery: (q: string) => {
      searchEl.value = q;
      renderResults();
    },
    clearQuery: () => {
      searchEl.value = '';
      renderResults();
    },
    refresh: renderResults,
  };
}
