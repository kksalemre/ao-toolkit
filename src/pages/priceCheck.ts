import { fetchDailyVolume, fetchPrices } from '../core/api';
import { ITEM_BY_ID, searchItems } from '../core/catalog';
import { buildAlbionItemId, fmtSilver } from '../core/economy';
import { t } from '../core/i18n';
import { getPrefs, isFavorite, toggleFavorite } from '../core/prefs';
import { BLACK_MARKET, QUALITY_LABELS, ROYAL_CITIES, SERVERS, type PriceRow } from '../core/types';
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

const QUICK_EXAMPLES = [
  { id: 'T6_MAIN_RAPIER_MORGANA@1', en: "Master's Bloodletter .1", tier: 6, enchant: 1 },
  { id: 'T5_FIBER_LEVEL1@1', en: 'Skyflower .1', tier: 5, enchant: 1 },
  { id: 'T8_BAG', en: "Elder's Bag", tier: 8, enchant: 0 },
];

export function mountPriceCheck(container: HTMLElement): () => void {
  const lang = getPrefs().lang;

  const selectedItems = new Map<string, { id: string; en: string; tier: number; enchant: number }>();
  const selectedCities = new Set<string>(ROYAL_CITIES);
  const selectedQualities = new Set<number>([1]);
  let includeBlackMarket = false;
  let activeTier = '';
  let activeEnchant = 0;
  let lastVolumes = new Map<string, number>();

  const tierPills = [
    { value: '', label: t('common.all') },
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: `T${n}` })),
  ];
  const enchPills = [0, 1, 2, 3, 4].map((n) => ({ value: String(n), label: `.${n}` }));

  container.innerHTML = `
    <main class="container">
      <header class="page-head">
        <div>
          <h1 class="page-title">${escapeHtml(t('pc.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('pc.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div class="cmd-grid">
            <div class="field" style="grid-column: span 2;">
              <label for="pcSearch">${escapeHtml(t('pc.searchLabel'))}</label>
              <input type="text" id="pcSearch" placeholder="${escapeHtml(t('pc.searchPlaceholder'))}">
            </div>
            <div class="field">
              <span class="label">${escapeHtml(t('common.tier'))}</span>
              ${pillBarHtml(tierPills, activeTier, 'pcTierPills', 'tier')}
            </div>
            <div class="field">
              <span class="label">${escapeHtml(t('common.enchant'))}</span>
              ${pillBarHtml(enchPills, String(activeEnchant), 'pcEnchPills', 'ench')}
            </div>
          </div>

          <div class="example-bar" style="margin-top:var(--s-3);">
            <span class="hint">${escapeHtml(t('common.examples'))}</span>
            ${QUICK_EXAMPLES.map(
              (ex) => `<button type="button" class="example-chip" data-ex-id="${ex.id}">${escapeHtml(ex.en)}</button>`
            ).join('')}
          </div>
          <div id="pcFavBar" class="example-bar" style="display:none;"></div>

          <div id="pcSearchResults" class="option-list"></div>

          <div class="field" style="margin-top:var(--s-3);">
            <span class="label">${escapeHtml(t('pc.selected'))} (<span id="pcSelCount">0</span>)</span>
            <div id="pcSelectedChips" class="option-list" style="margin-top:4px;"></div>
          </div>

          <details class="advanced-box">
            <summary id="pcFilterSummary"></summary>
            <div class="field">
              <span class="label">${escapeHtml(t('common.quality'))}</span>
              <div class="toggle-group" id="pcQualityToggles"></div>
            </div>
            <div class="field" style="margin-top:var(--s-3);">
              <span class="label">${escapeHtml(t('common.cities'))}</span>
              <div class="toggle-group" id="pcCityToggles"></div>
            </div>
            <label class="switch-row" style="margin-top:var(--s-3);">
              <span>${escapeHtml(t('pc.includeBM'))} ${helpTipHtml(t('pc.bmHelp'))}</span>
              <input type="checkbox" id="pcBmToggle">
            </label>
          </details>

          <div class="cmd-footer">
            <div class="action-bar">
              <button class="btn btn--primary" id="pcFetchBtn" type="button">${escapeHtml(t('pc.btnCheck'))}</button>
              <button class="btn btn--ghost" id="pcClearBtn" type="button">${escapeHtml(t('common.clear'))}</button>
            </div>
            <div class="status" id="pcStatus" aria-live="polite"></div>
          </div>
        </section>

        <div class="workspace-stack" id="pcResults"></div>
      </div>
    </main>
    ${footerHtml()}
  `;

  const searchEl = container.querySelector<HTMLInputElement>('#pcSearch')!;
  const tierBarEl = container.querySelector<HTMLElement>('#pcTierPills')!;
  const enchBarEl = container.querySelector<HTMLElement>('#pcEnchPills')!;
  const favBarEl = container.querySelector<HTMLElement>('#pcFavBar')!;
  const searchResEl = container.querySelector<HTMLElement>('#pcSearchResults')!;
  const chipsEl = container.querySelector<HTMLElement>('#pcSelectedChips')!;
  const selCountEl = container.querySelector<HTMLElement>('#pcSelCount')!;
  const filterSummaryEl = container.querySelector<HTMLElement>('#pcFilterSummary')!;
  const qualityEl = container.querySelector<HTMLElement>('#pcQualityToggles')!;
  const cityEl = container.querySelector<HTMLElement>('#pcCityToggles')!;
  const bmToggleEl = container.querySelector<HTMLInputElement>('#pcBmToggle')!;
  const fetchBtn = container.querySelector<HTMLButtonElement>('#pcFetchBtn')!;
  const clearBtn = container.querySelector<HTMLButtonElement>('#pcClearBtn')!;
  const statusEl = container.querySelector<HTMLElement>('#pcStatus')!;
  const resultsEl = container.querySelector<HTMLElement>('#pcResults')!;

  function setStatus(msg: string, kind?: 'ok' | 'err'): void {
    statusEl.className = 'status' + (kind ? ` ${kind}` : '');
    statusEl.textContent = msg;
  }

  function syncPillBars(): void {
    tierBarEl.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tier === activeTier);
    });
    enchBarEl.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((b) => {
      b.classList.toggle('active', b.dataset.ench === String(activeEnchant));
    });
  }

  function renderFavoritesBar(): void {
    const favs = getPrefs().favorites;
    if (favs.length === 0) {
      favBarEl.style.display = 'none';
      favBarEl.innerHTML = '';
      return;
    }
    favBarEl.style.display = 'flex';
    favBarEl.innerHTML =
      `<span class="hint">★ ${escapeHtml(t('common.favorites'))}</span>` +
      favs
        .map((f) => `<button type="button" class="example-chip" data-fav-id="${escapeHtml(f.id)}">${escapeHtml(f.en)}</button>`)
        .join('');

    favBarEl.querySelectorAll<HTMLButtonElement>('[data-fav-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fav = getPrefs().favorites.find((x) => x.id === btn.dataset.favId);
        if (!fav) return;
        const tierMatch = fav.id.match(/^T(\d+)_/);
        const tier = tierMatch ? parseInt(tierMatch[1], 10) : 4;
        selectedItems.clear();
        selectedItems.set(fav.id, { id: fav.id, en: fav.en, tier, enchant: fav.enchant });
        activeEnchant = fav.enchant;
        syncPillBars();
        renderChips();
        renderSearch();
        void runCheck();
      });
    });
  }

  function updateFilterSummary(): void {
    filterSummaryEl.textContent = t('pc.filterSummary', {
      cities: selectedCities.size,
      qualities: selectedQualities.size,
      bm: includeBlackMarket ? t('pc.bmTag') : '',
    });
  }

  function renderQualities(): void {
    qualityEl.innerHTML = '';
    Object.entries(QUALITY_LABELS).forEach(([qStr, labels]) => {
      const q = parseInt(qStr, 10);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toggle' + (selectedQualities.has(q) ? ' active' : '');
      btn.textContent = labels[lang];
      btn.addEventListener('click', () => {
        if (selectedQualities.has(q)) selectedQualities.delete(q);
        else selectedQualities.add(q);
        renderQualities();
        updateFilterSummary();
      });
      qualityEl.appendChild(btn);
    });
  }

  function renderCities(): void {
    cityEl.innerHTML = '';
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
      cityEl.appendChild(btn);
    });
  }

  function renderChips(): void {
    selCountEl.textContent = String(selectedItems.size);
    chipsEl.innerHTML = '';
    if (selectedItems.size === 0) {
      chipsEl.innerHTML = `<span class="hint">${escapeHtml(t('pc.nothingSelected'))}</span>`;
      return;
    }
    selectedItems.forEach((item) => {
      const wrap = document.createElement('div');
      wrap.style.display = 'inline-flex';
      wrap.style.alignItems = 'center';
      wrap.style.gap = '4px';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option active';
      btn.innerHTML = `${itemIconHtml(item.id, item.enchant, 20)}<span>${escapeHtml(item.en)}</span> ×`;
      btn.addEventListener('click', () => {
        selectedItems.delete(item.id);
        renderChips();
        renderSearch();
      });

      const starBtn = document.createElement('button');
      starBtn.type = 'button';
      const fav = isFavorite(item.id);
      starBtn.className = 'fav-star' + (fav ? ' active' : '');
      starBtn.textContent = fav ? '★' : '☆';
      starBtn.title = 'Favorite';
      starBtn.addEventListener('click', () => {
        const next = toggleFavorite({ id: item.id, en: item.en, enchant: item.enchant });
        starBtn.classList.toggle('active', next);
        starBtn.textContent = next ? '★' : '☆';
        renderFavoritesBar();
      });

      wrap.appendChild(btn);
      wrap.appendChild(starBtn);
      chipsEl.appendChild(wrap);
    });
  }

  function renderSearch(): void {
    const query = searchEl.value;
    if (!query.trim() && !activeTier) {
      searchResEl.innerHTML = '';
      return;
    }
    const items = searchItems(query, activeTier, 20);
    if (items.length === 0) {
      searchResEl.innerHTML = `<span class="hint">${escapeHtml(t('common.noData'))}</span>`;
      return;
    }
    searchResEl.innerHTML = '';
    items.forEach((base) => {
      const fullId = buildAlbionItemId(base.id, activeEnchant);
      const displayName = base.en + (activeEnchant > 0 ? ` .${activeEnchant}` : '');
      const isSel = selectedItems.has(fullId);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option' + (isSel ? ' active' : '');
      btn.innerHTML = `${itemIconHtml(fullId, activeEnchant, 20)}<span>${escapeHtml(displayName)}</span>`;
      btn.addEventListener('click', () => {
        if (selectedItems.has(fullId)) selectedItems.delete(fullId);
        else selectedItems.set(fullId, { id: fullId, en: displayName, tier: base.tier, enchant: activeEnchant });
        renderChips();
        renderSearch();
      });
      searchResEl.appendChild(btn);
    });
  }

  function renderResults(rows: PriceRow[]): void {
    const priced = rows.filter((r) => r.sell_price_min > 0);
    if (priced.length === 0) {
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('pc.noResults'));
      setStatus(t('pc.noResults'), 'err');
      return;
    }

    const byItem = new Map<string, PriceRow[]>();
    priced.forEach((r) => {
      const arr = byItem.get(r.item_id) ?? [];
      arr.push(r);
      byItem.set(r.item_id, arr);
    });
    byItem.forEach((list) => list.sort((a, b) => a.sell_price_min - b.sell_price_min));

    let verdict = '';
    if (byItem.size === 1) {
      const [itemId, list] = Array.from(byItem.entries())[0];
      const meta = selectedItems.get(itemId);
      const best = list[0];
      const qLabel = QUALITY_LABELS[best.quality]?.[lang] ?? `Q${best.quality}`;
      verdict = verdictHtml(
        'win',
        escapeHtml(
          t('pc.verdictSingle', {
            item: meta?.en ?? itemId,
            city: best.city,
            price: fmtSilver(best.sell_price_min),
            quality: qLabel,
          })
        ),
        freshnessHtml(best.sell_price_min_date, lastVolumes.get(`${best.item_id}|${best.city}|${best.quality}`), lang),
        `${fmtSilver(best.sell_price_min)} ${t('common.silver')}`
      );
    } else {
      verdict = verdictHtml('info', escapeHtml(t('pc.verdictMulti', { count: byItem.size })));
    }

    const bestCards: string[] = [];
    const tables: string[] = [];

    byItem.forEach((list, itemId) => {
      const meta = selectedItems.get(itemId);
      const name = meta?.en ?? itemId;
      const best = list[0];
      const qLabel = QUALITY_LABELS[best.quality]?.[lang] ?? `Q${best.quality}`;

      bestCards.push(`
        <div class="best-card">
          <div class="item">${itemIconHtml(itemId, meta?.enchant, 28)}<span>${escapeHtml(name)}</span></div>
          <div class="where">
            <div class="city">${escapeHtml(best.city)}</div>
            <div class="price">${fmtSilver(best.sell_price_min)} ${escapeHtml(t('common.silver'))} · ${escapeHtml(qLabel)}</div>
          </div>
        </div>`);

      const bodyRows = list
        .map((r, idx) => {
          const vol = lastVolumes.get(`${r.item_id}|${r.city}|${r.quality}`);
          const rQual = QUALITY_LABELS[r.quality]?.[lang] ?? `Q${r.quality}`;
          return `
            <tr class="${idx === 0 ? 'best-row' : ''}">
              <td>${cityBadgeHtml(r.city)}${idx === 0 ? `<span class="tag">${escapeHtml(t('pc.cheapestTag'))}</span>` : ''}</td>
              <td>${escapeHtml(rQual)}</td>
              <td class="num"><strong>${fmtSilver(r.sell_price_min)}</strong></td>
              <td class="num">${r.buy_price_max > 0 ? fmtSilver(r.buy_price_max) : '—'}</td>
              <td class="num">${idx === 0 ? '—' : '+' + fmtSilver(r.sell_price_min - best.sell_price_min)}</td>
              <td>${freshnessHtml(r.sell_price_min_date, vol, lang)}</td>
            </tr>`;
        })
        .join('');

      tables.push(`
        <section class="panel">
          <div class="panel-head">
            ${itemIconHtml(itemId, meta?.enchant, 24)}
            <h2 class="eyebrow">${escapeHtml(name)}</h2>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>${escapeHtml(t('common.city'))}</th>
                  <th>${escapeHtml(t('common.quality'))}</th>
                  <th class="num">${escapeHtml(t('pc.colSell'))}</th>
                  <th class="num">${escapeHtml(t('pc.colBuy'))}</th>
                  <th class="num">${escapeHtml(t('pc.colDiff'))}</th>
                  <th>${escapeHtml(t('pc.colFresh'))}</th>
                </tr>
              </thead>
              <tbody>${bodyRows}</tbody>
            </table>
          </div>
        </section>`);
    });

    resultsEl.innerHTML = `
      ${verdict}
      ${byItem.size > 1 ? `<section class="panel"><div class="best-grid">${bestCards.join('')}</div></section>` : ''}
      ${tables.join('')}`;
  }

  async function runCheck(): Promise<void> {
    if (selectedItems.size === 0) {
      setStatus(t('pc.errNoItem'), 'err');
      return;
    }
    const cities = Array.from(selectedCities);
    if (includeBlackMarket) cities.push(BLACK_MARKET);
    if (cities.length === 0) {
      setStatus(t('pc.errNoCity'), 'err');
      return;
    }
    const qualities = Array.from(selectedQualities).sort((a, b) => a - b);
    if (qualities.length === 0) {
      setStatus(t('pc.errNoQuality'), 'err');
      return;
    }

    const serverAtStart = getPrefs().server;
    const itemIds = Array.from(selectedItems.keys());
    setBusy(fetchBtn, true, t('pc.checking'));
    resultsEl.innerHTML = skeletonHtml(6);
    setStatus(t('pc.checking'));

    try {
      const [rows, volumes] = await Promise.all([
        fetchPrices(serverAtStart, itemIds, cities, qualities),
        fetchDailyVolume(serverAtStart, itemIds, cities, qualities),
      ]);

      if (getPrefs().server !== serverAtStart) {
        const srvLabel = SERVERS.find((s) => s.host === getPrefs().server)?.label ?? '';
        resultsEl.innerHTML = emptyStateHtml(t('common.serverChanged'), t('common.serverChangedDetail', { server: srvLabel }));
        setStatus('');
        return;
      }

      lastVolumes = volumes;
      renderResults(rows);
      const count = rows.filter((r) => r.sell_price_min > 0).length;
      if (count > 0) setStatus(t('common.recordsFound', { n: count }), 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      resultsEl.innerHTML = emptyStateHtml(t('common.noData'), t('common.fetchError', { msg }));
      setStatus(t('common.fetchError', { msg }), 'err');
    } finally {
      setBusy(fetchBtn, false);
    }
  }

  searchEl.addEventListener('input', renderSearch);
  tierBarEl.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTier = btn.dataset.tier ?? '';
      syncPillBars();
      renderSearch();
    });
  });
  enchBarEl.querySelectorAll<HTMLButtonElement>('[data-ench]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeEnchant = parseInt(btn.dataset.ench ?? '0', 10) || 0;
      syncPillBars();
      renderSearch();
    });
  });

  bmToggleEl.addEventListener('change', () => {
    includeBlackMarket = bmToggleEl.checked;
    updateFilterSummary();
  });

  container.querySelectorAll<HTMLButtonElement>('[data-ex-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ex = QUICK_EXAMPLES.find((e) => e.id === btn.dataset.exId);
      if (!ex) return;
      selectedItems.clear();
      selectedItems.set(ex.id, { ...ex });
      activeEnchant = ex.enchant;
      syncPillBars();
      renderChips();
      renderSearch();
      void runCheck();
    });
  });

  fetchBtn.addEventListener('click', () => void runCheck());
  clearBtn.addEventListener('click', () => {
    selectedItems.clear();
    renderChips();
    renderSearch();
    resultsEl.innerHTML = emptyStateHtml(t('pc.emptyTitle'), t('pc.emptyDetail'));
    setStatus('');
  });

  renderQualities();
  renderCities();
  updateFilterSummary();
  renderFavoritesBar();
  renderChips();
  resultsEl.innerHTML = emptyStateHtml(t('pc.emptyTitle'), t('pc.emptyDetail'));

  const qIndex = window.location.hash.indexOf('?');
  if (qIndex >= 0) {
    const params = new URLSearchParams(window.location.hash.slice(qIndex + 1));
    const itemParam = params.get('item');
    if (itemParam) {
      const enchFromParam = parseInt(params.get('ench') ?? '', 10);
      const suffixMatch = itemParam.match(/@(\d+)$/);
      const ench = Number.isFinite(enchFromParam)
        ? Math.max(0, Math.min(4, enchFromParam))
        : suffixMatch
          ? Math.max(0, Math.min(4, parseInt(suffixMatch[1], 10)))
          : 0;
      const baseId = itemParam.replace(/_LEVEL\d+@\d+$/, '').replace(/@\d+$/, '');
      const baseItem = ITEM_BY_ID.get(baseId);
      const tierMatch = baseId.match(/^T(\d+)_/);
      const tier = baseItem?.tier ?? (tierMatch ? parseInt(tierMatch[1], 10) : 4);
      const fullId = buildAlbionItemId(baseId, ench);
      const nameParam = params.get('name');
      const displayName = nameParam || (baseItem ? `${baseItem.en}${ench > 0 ? ` .${ench}` : ''}` : itemParam);

      selectedItems.clear();
      selectedItems.set(fullId, { id: fullId, en: displayName, tier, enchant: ench });
      activeEnchant = ench;
      syncPillBars();
      renderChips();
      void runCheck();
    }
  }

  return () => {};
}
