import { formatTimeAgo, getFreshness } from '../core/economy';
import { t } from '../core/i18n';
import type { Lang } from '../core/types';

const RENDER_BASE = 'https://render.albiononline.com/v1/item/';

let errorListenerAttached = false;
function ensureImageErrorListener(): void {
  if (errorListenerAttached) return;
  errorListenerAttached = true;
  document.addEventListener(
    'error',
    (e) => {
      const el = e.target;
      if (el instanceof HTMLImageElement && el.classList.contains('item-icon')) {
        el.classList.add('is-missing');
        el.closest('.item-icon-wrap')?.classList.add('is-missing');
      }
    },
    true
  );
}

export function escapeHtml(value: string | number): string {
  return String(value).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c)
  );
}

export function itemIconHtml(itemId: string, enchant?: number, px = 22): string {
  ensureImageErrorListener();
  const enchMatch = itemId.match(/@(\d+)$/);
  const lvl = enchant ?? (enchMatch ? parseInt(enchMatch[1], 10) : 0);
  const enchClass = lvl > 0 && lvl <= 4 ? ` ench-${lvl}` : '';
  const scaledPx = Math.max(46, Math.min(64, Math.round(px * 2.4)));
  return `<span class="item-icon-wrap${enchClass}"><img class="item-icon" width="${scaledPx}" height="${scaledPx}" loading="lazy" alt="" src="${RENDER_BASE}${encodeURIComponent(itemId)}.png?size=217"></span>`;
}

export function cityBadgeHtml(city: string): string {
  const slug = city.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `<span class="city-badge"><span class="city-dot city-dot--${slug}"></span>${escapeHtml(city)}</span>`;
}

export function verdictHtml(
  kind: 'win' | 'warn' | 'info',
  title: string,
  subtitle?: string,
  kpiText?: string
): string {
  return `
    <div class="verdict verdict--${kind}">
      <div class="verdict-body">
        <div class="verdict-title">${title}</div>
        ${subtitle ? `<div class="verdict-sub">${subtitle}</div>` : ''}
      </div>
      ${kpiText ? `<div class="verdict-kpi">${escapeHtml(kpiText)}</div>` : ''}
    </div>`;
}

export function pillBarHtml(
  items: ReadonlyArray<{ value: string; label: string; dataAttrName?: string }>,
  activeValue: string,
  id: string,
  dataAttr: string
): string {
  return `<div class="pill-bar" id="${id}">${items
    .map(
      (it) =>
        `<button type="button" class="pill-btn${it.value === activeValue ? ' active' : ''}" data-${dataAttr}="${escapeHtml(it.value)}">${escapeHtml(it.label)}</button>`
    )
    .join('')}</div>`;
}

export function freshnessHtml(dateStr: string | null | undefined, dailyVolume: number | undefined, lang: Lang): string {
  const level = getFreshness(dateStr);
  const ageText = formatTimeAgo(dateStr, lang);
  const dot = level === 'fresh' ? '🟢' : level === 'warn' ? '🟡' : level === 'stale' ? '🔴' : '⚪';
  let volHtml = '';
  if (dailyVolume !== undefined) {
    volHtml =
      dailyVolume > 0
        ? `<span class="vol-tag">${escapeHtml(t('common.perDay', { n: dailyVolume }, lang))}</span>`
        : `<span class="vol-tag" style="color:var(--red)">${escapeHtml(t('common.lowVolume', undefined, lang))}</span>`;
  }
  return `<span class="fresh-badge fresh-badge--${level}">${dot} ${escapeHtml(ageText)}</span>${volHtml}`;
}

export function emptyStateHtml(title: string, detail?: string): string {
  return `<div class="empty"><strong>${escapeHtml(title)}</strong>${detail ? `<span>${escapeHtml(detail)}</span>` : ''}</div>`;
}

export function skeletonHtml(rows = 5): string {
  return `<div class="skeleton">${Array.from({ length: rows }, (_, i) => `<div class="skeleton-row" style="width:${100 - i * 9}%"></div>`).join('')}</div>`;
}

export function helpTipHtml(tip: string): string {
  return `<span class="help-tip" tabindex="0" data-tip="${escapeHtml(tip)}" aria-label="${escapeHtml(tip)}">?</span>`;
}

export function footerHtml(): string {
  return `
    <footer class="site-footer">
      ${escapeHtml(t('common.footer'))}
      (<a href="https://www.albion-online-data.com/" target="_blank" rel="noopener">albion-online-data.com</a>)
    </footer>`;
}

export function setBusy(btn: HTMLButtonElement | null, busy: boolean, busyLabel?: string): void {
  if (!btn) return;
  if (busy) {
    if (!btn.dataset.idleLabel) btn.dataset.idleLabel = btn.textContent ?? '';
    btn.setAttribute('aria-busy', 'true');
    btn.disabled = true;
    if (busyLabel) btn.textContent = busyLabel;
  } else {
    btn.removeAttribute('aria-busy');
    btn.disabled = false;
    if (btn.dataset.idleLabel !== undefined) {
      btn.textContent = btn.dataset.idleLabel;
      delete btn.dataset.idleLabel;
    }
  }
}
