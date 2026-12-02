import { fetchGoldHistory } from '../core/api';
import { fmtSilver } from '../core/economy';
import { t } from '../core/i18n';
import { getPrefs } from '../core/prefs';
import type { GoldPoint } from '../core/types';
import { escapeHtml, footerHtml } from '../ui/components';

export function mountGoldPrice(container: HTMLElement): () => void {
  const lang = getPrefs().lang;
  const locale = lang === 'tr' ? 'tr-TR' : 'en-US';
  let currentHours = 168;

  container.innerHTML = `
    <main class="container">
      <header class="page-head">
        <div>
          <h1 class="page-title">${escapeHtml(t('gp.title'))}</h1>
          <p class="page-sub">${escapeHtml(t('gp.sub'))}</p>
        </div>
      </header>

      <div class="workspace-stack">
        <section class="cmd-card">
          <div class="panel-head" style="margin-bottom:var(--s-3);">
            <h2 class="eyebrow">${escapeHtml(t('gp.range'))}</h2>
            <button class="btn btn--secondary btn--sm" id="gpToggleBtn" type="button">${escapeHtml(t('gp.showTable'))}</button>
          </div>
          <div class="pill-bar" id="gpRanges">
            <button type="button" class="pill-btn" data-hours="24">24h</button>
            <button type="button" class="pill-btn active" data-hours="168">7d</button>
            <button type="button" class="pill-btn" data-hours="720">30d</button>
            <button type="button" class="pill-btn" data-hours="2160">90d</button>
          </div>
          <div class="status" id="gpStatus" style="margin-top:var(--s-3);" aria-live="polite">${escapeHtml(t('gp.loading'))}</div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2 class="eyebrow">${escapeHtml(t('gp.summary'))}</h2></div>
          <div class="stat-grid" id="gpStats"></div>
        </section>

        <section class="panel">
          <div class="panel-head"><h2 class="eyebrow">${escapeHtml(t('gp.chart'))}</h2></div>
          <div class="chart-wrap" id="gpChartWrap">
            <svg class="chart-svg" id="gpSvg" viewBox="0 0 1000 300" preserveAspectRatio="none">
              <defs>
                <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#22c55e" stop-opacity="0.30"/>
                  <stop offset="100%" stop-color="#22c55e" stop-opacity="0"/>
                </linearGradient>
              </defs>
              <g id="gpGrid"></g>
              <path id="gpArea" class="price-area"></path>
              <path id="gpLine" class="price-line"></path>
              <g id="gpHover" style="display:none;">
                <line id="gpCrossV" class="crosshair-line" x1="0" y1="0" x2="0" y2="300"></line>
                <circle id="gpCrossDot" class="crosshair-dot" r="4.5"></circle>
              </g>
              <rect id="gpTarget" class="hover-target" x="0" y="0" width="1000" height="300"></rect>
            </svg>
            <div class="tooltip" id="gpTooltip"></div>
          </div>
          <div class="table-wrap table-toggle-wrap" id="gpTableWrap">
            <table>
              <thead><tr><th>${escapeHtml(t('gp.colDate'))}</th><th class="num">${escapeHtml(t('gp.colPrice'))}</th></tr></thead>
              <tbody id="gpTableBody"></tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
    ${footerHtml()}
  `;

  const statusEl = container.querySelector<HTMLElement>('#gpStatus')!;
  const statsEl = container.querySelector<HTMLElement>('#gpStats')!;
  const rangesEl = container.querySelector<HTMLElement>('#gpRanges')!;
  const toggleBtn = container.querySelector<HTMLButtonElement>('#gpToggleBtn')!;
  const tableWrap = container.querySelector<HTMLElement>('#gpTableWrap')!;
  const tableBody = container.querySelector<HTMLElement>('#gpTableBody')!;
  const chartWrap = container.querySelector<HTMLElement>('#gpChartWrap')!;
  const svg = container.querySelector<SVGSVGElement>('#gpSvg')!;
  const gridGroup = container.querySelector<SVGGElement>('#gpGrid')!;
  const areaPath = container.querySelector<SVGPathElement>('#gpArea')!;
  const linePath = container.querySelector<SVGPathElement>('#gpLine')!;
  const hoverGroup = container.querySelector<SVGGElement>('#gpHover')!;
  const crossV = container.querySelector<SVGLineElement>('#gpCrossV')!;
  const crossDot = container.querySelector<SVGCircleElement>('#gpCrossDot')!;
  const hoverTarget = container.querySelector<SVGRectElement>('#gpTarget')!;
  const tooltip = container.querySelector<HTMLElement>('#gpTooltip')!;

  const W = 1000,
    H = 300,
    PAD_L = 48,
    PAD_R = 10,
    PAD_T = 14,
    PAD_B = 24;

  let activeData: GoldPoint[] = [];
  let xScaleFn: (i: number) => number = () => 0;
  let yScaleFn: (p: number) => number = () => 0;

  function fmtTs(ts: string, hours: number): string {
    const utcTs = ts.endsWith('Z') ? ts : `${ts}Z`;
    const d = new Date(utcTs);
    if (hours <= 168) {
      return d.toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function renderStats(data: GoldPoint[]): void {
    if (!data.length) {
      statsEl.innerHTML = `<div class="status err">${escapeHtml(t('common.noData'))}</div>`;
      return;
    }
    const prices = data.map((d) => d.price);
    const current = prices[prices.length - 1];
    const first = prices[0];
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const avg = Math.round(prices.reduce((a, b) => a + b, 0) / prices.length);
    const delta = current - first;
    const pct = first ? ((delta / first) * 100).toFixed(2) : '0.00';
    const cls = delta > 0 ? 'up' : delta < 0 ? 'down' : '';
    const sign = delta > 0 ? '+' : '';

    statsEl.innerHTML = `
      <div class="stat"><div class="label">${escapeHtml(t('gp.current'))}</div><div class="value" style="color:var(--gold);">${fmtSilver(current)}</div></div>
      <div class="stat"><div class="label">${escapeHtml(t('gp.change'))}</div><div class="value ${cls}">${sign}${fmtSilver(delta)} (${sign}${pct}%)</div></div>
      <div class="stat"><div class="label">${escapeHtml(t('gp.high'))}</div><div class="value">${fmtSilver(max)}</div></div>
      <div class="stat"><div class="label">${escapeHtml(t('gp.low'))}</div><div class="value">${fmtSilver(min)}</div></div>
      <div class="stat"><div class="label">${escapeHtml(t('gp.avg'))}</div><div class="value">${fmtSilver(avg)}</div></div>`;
  }

  function renderChart(data: GoldPoint[]): void {
    activeData = data;
    if (!data.length) {
      linePath.setAttribute('d', '');
      areaPath.setAttribute('d', '');
      gridGroup.innerHTML = '';
      hoverGroup.style.display = 'none';
      return;
    }
    const prices = data.map((d) => d.price);
    let min = Math.min(...prices);
    let max = Math.max(...prices);
    if (min === max) {
      min -= 1;
      max += 1;
    }
    const pad = (max - min) * 0.08;
    min -= pad;
    max += pad;

    xScaleFn = (i) => PAD_L + (i / (data.length - 1 || 1)) * (W - PAD_L - PAD_R);
    yScaleFn = (p) => PAD_T + (1 - (p - min) / (max - min)) * (H - PAD_T - PAD_B);

    let d = '';
    data.forEach((pt, i) => {
      d += `${i === 0 ? 'M' : 'L'}${xScaleFn(i).toFixed(2)},${yScaleFn(pt.price).toFixed(2)} `;
    });
    linePath.setAttribute('d', d.trim());
    const baseY = H - PAD_B;
    areaPath.setAttribute('d', `${d.trim()} L${xScaleFn(data.length - 1).toFixed(2)},${baseY} L${xScaleFn(0).toFixed(2)},${baseY} Z`);

    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const y = PAD_T + (i / 4) * (H - PAD_T - PAD_B);
      const val = max - (i / 4) * (max - min);
      grid += `<line class="grid-line" x1="${PAD_L}" y1="${y.toFixed(1)}" x2="${W - PAD_R}" y2="${y.toFixed(1)}"></line>`;
      grid += `<text class="axis-label" x="4" y="${(y + 3).toFixed(1)}">${fmtSilver(val)}</text>`;
    }
    gridGroup.innerHTML = grid;
  }

  function updateHover(clientX: number): void {
    if (!activeData.length) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    let closest = 0;
    let bestDist = Infinity;
    activeData.forEach((_, i) => {
      const dist = Math.abs(xScaleFn(i) - relX);
      if (dist < bestDist) {
        bestDist = dist;
        closest = i;
      }
    });
    const pt = activeData[closest];
    const x = xScaleFn(closest);
    const y = yScaleFn(pt.price);
    hoverGroup.style.display = '';
    crossV.setAttribute('x1', String(x));
    crossV.setAttribute('x2', String(x));
    crossV.setAttribute('y1', String(PAD_T));
    crossV.setAttribute('y2', String(H - PAD_B));
    crossDot.setAttribute('cx', String(x));
    crossDot.setAttribute('cy', String(y));

    const wrapRect = chartWrap.getBoundingClientRect();
    tooltip.style.left = `${(x / W) * wrapRect.width}px`;
    tooltip.style.top = `${(y / H) * rect.height}px`;
    tooltip.style.opacity = '1';
    tooltip.innerHTML = `<div class="t-date">${escapeHtml(fmtTs(pt.timestamp, currentHours))}</div><div class="t-price">${fmtSilver(pt.price)} ${escapeHtml(t('common.silver'))}</div>`;
  }

  function hideHover(): void {
    hoverGroup.style.display = 'none';
    tooltip.style.opacity = '0';
  }

  hoverTarget.addEventListener('mousemove', (e) => updateHover(e.clientX));
  hoverTarget.addEventListener('mouseleave', hideHover);
  hoverTarget.addEventListener('touchstart', (e) => {
    if (e.touches[0]) updateHover(e.touches[0].clientX);
  }, { passive: true });
  hoverTarget.addEventListener('touchmove', (e) => {
    if (e.touches[0]) updateHover(e.touches[0].clientX);
  }, { passive: true });
  hoverTarget.addEventListener('touchend', hideHover);

  async function loadRange(hours: number): Promise<void> {
    statusEl.className = 'status';
    statusEl.textContent = t('gp.loading');
    const serverAtStart = getPrefs().server;
    try {
      const data = await fetchGoldHistory(serverAtStart, hours);
      if (getPrefs().server !== serverAtStart) return;
      renderStats(data);
      renderChart(data);
      tableBody.innerHTML = data
        .slice()
        .reverse()
        .map((pt) => `<tr><td>${escapeHtml(fmtTs(pt.timestamp, hours))}</td><td class="num">${fmtSilver(pt.price)}</td></tr>`)
        .join('');
      statusEl.className = 'status ok';
      statusEl.textContent = t('gp.loaded', { n: data.length });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      statusEl.className = 'status err';
      statusEl.textContent = t('common.fetchError', { msg });
    }
  }

  rangesEl.querySelectorAll<HTMLButtonElement>('button[data-hours]').forEach((chip) => {
    chip.addEventListener('click', () => {
      rangesEl.querySelectorAll('button[data-hours]').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      currentHours = parseInt(chip.dataset.hours ?? '168', 10);
      void loadRange(currentHours);
    });
  });

  toggleBtn.addEventListener('click', () => {
    const active = tableWrap.classList.toggle('active');
    toggleBtn.textContent = active ? t('gp.showChart') : t('gp.showTable');
    chartWrap.style.display = active ? 'none' : '';
  });

  void loadRange(currentHours);
  return () => {};
}
