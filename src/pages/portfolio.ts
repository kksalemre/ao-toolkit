import { fetchPrices } from '../core/api';
import { searchItems } from '../core/catalog';
import { buildAlbionItemId, computePortfolioFifo, fmtSilver, type PortfolioTrade } from '../core/economy';
import { t } from '../core/i18n';
import { getPrefs } from '../core/prefs';
import { QUALITY_LABELS, ROYAL_CITIES, type ItemEntry } from '../core/types';
import { emptyStateHtml, escapeHtml, footerHtml, itemIconHtml, setBusy } from '../ui/components';

const PORTFOLIO_STORAGE_KEY = 'ao_toolkit_portfolio_v1';

function loadTrades(): PortfolioTrade[] {
  try {
    const raw = localStorage.getItem(PORTFOLIO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PortfolioTrade[]) : [];
  } catch {
    return [];
  }
}

function saveTrades(trades: ReadonlyArray<PortfolioTrade>): void {
  try {
    localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(trades));
  } catch {
    // Ignore storage quota errors
  }
}

export function mountPortfolio(container: HTMLElement): () => void {
  const prefs = getPrefs();
  const lang = prefs.lang;

  let trades: PortfolioTrade[] = loadTrades();
  let chosenItem: ItemEntry | null = null;
  const livePriceMap = new Map<string, number>();

  container.innerHTML = `
    <main class="container">
      <header class="page-head">
        <div>
          <h1 class="page-title">${escapeHtml(t('pf.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('pf.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div class="cmd-grid">
            <div class="field" style="grid-column: span 2;">
              <label for="pfSearch">${escapeHtml(t('pc.searchLabel'))}</label>
              <input type="text" id="pfSearch" placeholder="${escapeHtml(t('pc.searchPlaceholder'))}">
            </div>
            <div class="field" style="max-width:100px;">
              <label for="pfEnch">${escapeHtml(t('common.enchant'))}</label>
              <select id="pfEnch">
                ${[0, 1, 2, 3, 4].map((n) => `<option value="${n}">.${n}</option>`).join('')}
              </select>
            </div>
            <div class="field" style="max-width:130px;">
              <label for="pfQuality">${escapeHtml(t('common.quality'))}</label>
              <select id="pfQuality">
                ${Object.entries(QUALITY_LABELS)
                  .map(([q, lbl]) => `<option value="${q}">${escapeHtml(lbl[lang])}</option>`)
                  .join('')}
              </select>
            </div>
          </div>

          <div class="option-list" id="pfSearchResults"></div>
          <div class="slot-chosen" id="pfChosen"></div>

          <div class="cmd-grid" style="margin-top:var(--s-3);">
            <div class="field" style="max-width:130px;">
              <label for="pfSide">${escapeHtml(t('pf.side'))}</label>
              <select id="pfSide">
                <option value="buy">${escapeHtml(t('pf.buy'))}</option>
                <option value="sell">${escapeHtml(t('pf.sell'))}</option>
              </select>
            </div>
            <div class="field" style="max-width:120px;">
              <label for="pfQty">${escapeHtml(t('common.qty'))}</label>
              <input type="number" id="pfQty" value="1" min="1" step="1">
            </div>
            <div class="field" style="max-width:160px;">
              <label for="pfPrice">${escapeHtml(t('pf.unitPrice'))}</label>
              <input type="number" id="pfPrice" value="" placeholder="150000" min="1" step="1">
            </div>
            <div class="field">
              <label for="pfCity">${escapeHtml(t('common.city'))}</label>
              <select id="pfCity">
                ${ROYAL_CITIES.map((c) => `<option value="${c}"${c === prefs.favoriteCity ? ' selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="cmd-footer">
            <div class="action-bar">
              <button class="btn btn--primary" id="pfAddBtn" type="button" disabled>${escapeHtml(t('pf.addTrade'))}</button>
              <button class="btn btn--secondary" id="pfRefreshBtn" type="button">${escapeHtml(t('pf.refreshPrices'))}</button>
              <button class="btn btn--ghost" id="pfClearBtn" type="button">${escapeHtml(t('pf.clearAll'))}</button>
            </div>
            <div class="status" id="pfStatus" aria-live="polite"></div>
          </div>
        </section>

        <div class="workspace-stack" id="pfBody"></div>
      </div>
    </main>
    ${footerHtml()}
  `;

  const searchEl = container.querySelector<HTMLInputElement>('#pfSearch')!;
  const enchEl = container.querySelector<HTMLSelectElement>('#pfEnch')!;
  const qualEl = container.querySelector<HTMLSelectElement>('#pfQuality')!;
  const searchResEl = container.querySelector<HTMLElement>('#pfSearchResults')!;
  const chosenEl = container.querySelector<HTMLElement>('#pfChosen')!;
  const sideEl = container.querySelector<HTMLSelectElement>('#pfSide')!;
  const qtyEl = container.querySelector<HTMLInputElement>('#pfQty')!;
  const priceEl = container.querySelector<HTMLInputElement>('#pfPrice')!;
  const cityEl = container.querySelector<HTMLSelectElement>('#pfCity')!;
  const addBtn = container.querySelector<HTMLButtonElement>('#pfAddBtn')!;
  const refreshBtn = container.querySelector<HTMLButtonElement>('#pfRefreshBtn')!;
  const clearBtn = container.querySelector<HTMLButtonElement>('#pfClearBtn')!;
  const statusEl = container.querySelector<HTMLElement>('#pfStatus')!;
  const bodyEl = container.querySelector<HTMLElement>('#pfBody')!;

  function renderChosen(): void {
    if (!chosenItem) {
      chosenEl.innerHTML = `<span class="hint">${escapeHtml(t('bp.noneSlot'))}</span>`;
      addBtn.disabled = true;
      return;
    }
    const ench = parseInt(enchEl.value, 10) || 0;
    const fullId = buildAlbionItemId(chosenItem.id, ench);
    const label = `${chosenItem.en}${ench > 0 ? ` .${ench}` : ''}`;
    addBtn.disabled = false;
    chosenEl.innerHTML = `
      ${itemIconHtml(fullId, ench, 22)}
      <span class="name">${escapeHtml(label)}</span>
      <button type="button" class="unselect-btn">${escapeHtml(t('bp.unselect'))}</button>`;
    chosenEl.querySelector('.unselect-btn')?.addEventListener('click', () => {
      chosenItem = null;
      renderChosen();
    });
  }

  function renderSearch(): void {
    const q = searchEl.value.trim();
    if (!q) {
      searchResEl.innerHTML = '';
      return;
    }
    const matches = searchItems(q, '', 12);
    searchResEl.innerHTML = '';
    matches.forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option' + (chosenItem?.id === m.id ? ' active' : '');
      btn.innerHTML = `${itemIconHtml(m.id, 0, 18)}<span>${escapeHtml(m.en)}</span>`;
      btn.addEventListener('click', () => {
        chosenItem = m;
        searchResEl.innerHTML = '';
        searchEl.value = '';
        renderChosen();
      });
      searchResEl.appendChild(btn);
    });
  }

  function renderPortfolio(): void {
    if (trades.length === 0) {
      bodyEl.innerHTML = emptyStateHtml(t('pf.positions'), t('pf.empty'));
      return;
    }

    const fifo = computePortfolioFifo(trades);
    let liveValue = 0;
    let unrealizedPl = 0;
    let hasLive = false;

    for (const pos of fifo.positions) {
      if (pos.heldQty <= 0) continue;
      const liveP = livePriceMap.get(`${pos.itemId}|${pos.quality}`) ?? 0;
      if (liveP > 0) {
        hasLive = true;
        liveValue += liveP * pos.heldQty;
        unrealizedPl += (liveP - pos.avgCost) * pos.heldQty;
      } else {
        liveValue += pos.costBasis;
      }
    }

    const posRows = fifo.positions
      .map((p) => {
        const liveP = livePriceMap.get(`${p.itemId}|${p.quality}`) ?? 0;
        const upl = liveP > 0 && p.heldQty > 0 ? (liveP - p.avgCost) * p.heldQty : null;
        const uplCls = upl === null ? 'profit-na' : upl >= 0 ? 'profit-pos' : 'profit-neg';
        const rplCls = p.realizedPl >= 0 ? 'profit-pos' : 'profit-neg';
        const qLabel = QUALITY_LABELS[p.quality]?.[lang] ?? `Q${p.quality}`;
        return `
          <tr>
            <td><div style="display:flex; align-items:center; gap:8px;">${itemIconHtml(p.itemId, 0, 18)}<b>${escapeHtml(p.itemName)}</b> <span class="hint">(${escapeHtml(qLabel)})</span></div></td>
            <td class="num">${fmtSilver(p.heldQty)}</td>
            <td class="num">${fmtSilver(p.avgCost)}</td>
            <td class="num">${liveP > 0 ? fmtSilver(liveP) : '—'}</td>
            <td class="num ${uplCls}">${upl !== null ? `${upl >= 0 ? '+' : ''}${fmtSilver(upl)}` : '—'}</td>
            <td class="num ${rplCls}">${p.realizedPl >= 0 ? '+' : ''}${fmtSilver(p.realizedPl)}</td>
          </tr>`;
      })
      .join('');

    const histRows = [...trades]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 30)
      .map((tr) => {
        const sideCls = tr.side === 'buy' ? 'profit-pos' : 'profit-neg';
        return `
          <tr>
            <td class="${sideCls}"><b>${escapeHtml(tr.side === 'buy' ? t('pf.buy') : t('pf.sell'))}</b></td>
            <td>${escapeHtml(tr.itemName)}</td>
            <td class="num">${fmtSilver(tr.qty)}</td>
            <td class="num">${fmtSilver(tr.price)}</td>
            <td class="num">${fmtSilver(tr.qty * tr.price)}</td>
            <td><button type="button" class="unselect-btn" data-del-trade="${escapeHtml(tr.id)}">✕</button></td>
          </tr>`;
      })
      .join('');

    const rplCls = fifo.totalRealizedPl >= 0 ? 'up' : 'down';
    const uplCls = !hasLive ? '' : unrealizedPl >= 0 ? 'up' : 'down';

    bodyEl.innerHTML = `
      <section class="panel">
        <div class="stat-grid">
          <div class="stat"><div class="label">${escapeHtml(t('pf.realized'))}</div><div class="value ${rplCls}">${fifo.totalRealizedPl >= 0 ? '+' : ''}${fmtSilver(fifo.totalRealizedPl)}</div></div>
          <div class="stat"><div class="label">${escapeHtml(t('pf.unrealized'))}</div><div class="value ${uplCls}">${hasLive ? `${unrealizedPl >= 0 ? '+' : ''}${fmtSilver(unrealizedPl)}` : '—'}</div></div>
          <div class="stat"><div class="label">${escapeHtml(t('pf.costBasis'))}</div><div class="value">${fmtSilver(fifo.totalCostBasis)}</div></div>
          <div class="stat"><div class="label">${escapeHtml(t('pf.marketValue'))}</div><div class="value">${fmtSilver(liveValue)}</div></div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><h2 class="eyebrow">${escapeHtml(t('pf.positions'))}</h2></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${escapeHtml(t('ff.colItem'))}</th>
                <th class="num">${escapeHtml(t('pf.colHeld'))}</th>
                <th class="num">${escapeHtml(t('pf.colAvgCost'))}</th>
                <th class="num">${escapeHtml(t('pf.colLive'))}</th>
                <th class="num">${escapeHtml(t('pf.colUpl'))}</th>
                <th class="num">${escapeHtml(t('pf.realized'))}</th>
              </tr>
            </thead>
            <tbody>${posRows}</tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><h2 class="eyebrow">${escapeHtml(t('pf.history'))}</h2></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${escapeHtml(t('pf.side'))}</th>
                <th>${escapeHtml(t('ff.colItem'))}</th>
                <th class="num">${escapeHtml(t('common.qty'))}</th>
                <th class="num">${escapeHtml(t('pf.unitPrice'))}</th>
                <th class="num">${escapeHtml(t('bp.colTotal'))}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>${histRows}</tbody>
          </table>
        </div>
      </section>`;

    bodyEl.querySelectorAll<HTMLButtonElement>('[data-del-trade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.delTrade;
        trades = trades.filter((tr) => tr.id !== id);
        saveTrades(trades);
        renderPortfolio();
      });
    });
  }

  async function refreshLivePrices(): Promise<void> {
    const ids = [...new Set(trades.map((tr) => tr.itemId))];
    if (ids.length === 0) return;
    const city = cityEl.value;
    setBusy(refreshBtn, true);
    try {
      const rows = await fetchPrices(getPrefs().server, ids, [city], [1, 2, 3, 4, 5]);
      livePriceMap.clear();
      rows.forEach((r) => {
        if (r.sell_price_min > 0) livePriceMap.set(`${r.item_id}|${r.quality}`, r.sell_price_min);
      });
      statusEl.className = 'status ok';
      statusEl.textContent = t('common.recordsFound', { n: rows.length });
      renderPortfolio();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      statusEl.className = 'status err';
      statusEl.textContent = t('common.fetchError', { msg });
    } finally {
      setBusy(refreshBtn, false);
    }
  }

  searchEl.addEventListener('input', renderSearch);
  enchEl.addEventListener('change', renderChosen);
  addBtn.addEventListener('click', () => {
    if (!chosenItem) return;
    const ench = parseInt(enchEl.value, 10) || 0;
    const quality = parseInt(qualEl.value, 10) || 1;
    const qty = Math.max(1, parseInt(qtyEl.value, 10) || 1);
    const price = Math.max(0, parseInt(priceEl.value, 10) || 0);
    if (price <= 0) {
      statusEl.className = 'status err';
      statusEl.textContent = `${t('pf.unitPrice')} > 0`;
      priceEl.focus();
      return;
    }
    const fullId = buildAlbionItemId(chosenItem.id, ench);
    const name = `${chosenItem.en}${ench > 0 ? ` .${ench}` : ''}`;
    trades.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      itemId: fullId,
      itemName: name,
      quality,
      side: sideEl.value === 'sell' ? 'sell' : 'buy',
      qty,
      price,
      timestamp: Date.now(),
    });
    saveTrades(trades);
    renderPortfolio();
    void refreshLivePrices();
  });

  refreshBtn.addEventListener('click', () => void refreshLivePrices());
  clearBtn.addEventListener('click', () => {
    trades = [];
    saveTrades(trades);
    renderPortfolio();
  });

  renderChosen();
  renderPortfolio();

  return () => {};
}
