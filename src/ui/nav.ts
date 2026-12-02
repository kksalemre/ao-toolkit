import { REFINING_BONUS_CITY, REFINING_PAIRS } from '../core/economy';
import { t, type I18nKey } from '../core/i18n';
import { getPrefs, updatePrefs } from '../core/prefs';
import { SERVERS, type ServerHost } from '../core/types';
import { escapeHtml } from './components';

interface NavRouteItem {
  hash: string;
  titleKey: I18nKey;
  icon: string;
  badgeKey?: I18nKey;
}

const ICONS = {
  price: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
  top: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18M7 16v-5M12 16V7M17 16v-9"/></svg>',
  gold: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 7.5v9M14.5 9.5H11a1.75 1.75 0 0 0 0 3.5h2a1.75 1.75 0 0 1 0 3.5H9.5"/></svg>',
  salvage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>',
  enchant: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 4 2.2 5.8L20 12l-5.8 2.2L12 20l-2.2-5.8L4 12l5.8-2.2z"/></svg>',
  flip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17l6-6 4 4 6-8M15 7h5v5"/></svg>',
  portfolio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><path d="M3 13h18"/></svg>',
  build: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 4v5c0 5-3 8-7 9-4-1-7-4-7-9V7l7-4z"/></svg>',
  craft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
  refine: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 21v-9M20 7.5l-8 4.5M4 7.5l8 4.5"/></svg>',
  transmute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3"/></svg>',
  journals: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>',
  study: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c0 2 3 3 6 3s6-1 6-3v-5"/></svg>',
};

const MARKET_ROUTES: ReadonlyArray<NavRouteItem> = [
  { hash: '#/price-check', titleKey: 'nav.priceCheck', icon: ICONS.price },
  { hash: '#/top-items', titleKey: 'nav.topItems', icon: ICONS.top, badgeKey: 'nav.newBadge' },
  { hash: '#/gold-price', titleKey: 'nav.goldPrice', icon: ICONS.gold },
  { hash: '#/salvage', titleKey: 'nav.salvage', icon: ICONS.salvage },
  { hash: '#/enchant', titleKey: 'nav.enchant', icon: ICONS.enchant },
];

const TRADING_ROUTES: ReadonlyArray<NavRouteItem> = [
  { hash: '#/flip-finder', titleKey: 'nav.flipFinder', icon: ICONS.flip },
  { hash: '#/portfolio', titleKey: 'nav.portfolio', icon: ICONS.portfolio },
  { hash: '#/build-prices', titleKey: 'nav.buildPrices', icon: ICONS.build },
];

const CALC_ROUTES: ReadonlyArray<NavRouteItem> = [
  { hash: '#/craft-profit', titleKey: 'nav.craftProfit', icon: ICONS.craft },
  { hash: '#/refining', titleKey: 'nav.refining', icon: ICONS.refine },
  { hash: '#/transmutation', titleKey: 'nav.transmutation', icon: ICONS.transmute },
  { hash: '#/journals', titleKey: 'nav.journals', icon: ICONS.journals },
  { hash: '#/study', titleKey: 'nav.study', icon: ICONS.study },
];

export const ROUTES: ReadonlyArray<NavRouteItem> = [...MARKET_ROUTES, ...TRADING_ROUTES, ...CALC_ROUTES];

const SHORT_SERVER_LABEL: Record<ServerHost, string> = {
  west: 'US',
  europe: 'EU',
  east: 'Asia',
};

let shortcutBound = false;

export function renderNav(
  railEl: HTMLElement,
  mobileBarEl: HTMLElement | null,
  shellEl: HTMLElement | null,
  backdropEl: HTMLElement | null,
  activeHash: string
): void {
  const prefs = getPrefs();
  const srvShort = SHORT_SERVER_LABEL[prefs.server];
  const activeItem = ROUTES.find((r) => r.hash === activeHash) ?? MARKET_ROUTES[0];
  const premLabel = t(prefs.premium ? 'nav.premiumShortOn' : 'nav.premiumShortOff');

  // 1. Left Icon Rail (Desktop 52px icons + Mobile Drawer full links)
  railEl.innerHTML = `
    <a class="rail-brand" href="#/price-check" title="AO Toolkit">
      <span class="brand-logo-wrap"><img class="brand-logo" src="./logo.jpg" alt="AO Toolkit" width="30" height="30"></span>
      <span class="rail-brand-text">AO Toolkit</span>
    </a>

    <nav class="rail-nav" aria-label="Primary">
      ${[
        { key: 'nav.groupMarket' as I18nKey, list: MARKET_ROUTES },
        { key: 'nav.groupTrading' as I18nKey, list: TRADING_ROUTES },
        { key: 'nav.groupCalc' as I18nKey, list: CALC_ROUTES },
      ]
        .map(
          (grp, gIdx) => `
          ${gIdx > 0 ? '<div class="rail-divider"></div>' : ''}
          <div class="rail-group-label">${escapeHtml(t(grp.key))}</div>
          ${grp.list
            .map((r) => {
              const isCurrent = activeHash === r.hash;
              return `<a class="rail-link" href="${r.hash}" title="${escapeHtml(t(r.titleKey))}"${isCurrent ? ' aria-current="page"' : ''}>
                ${r.icon}
                <span class="rail-label">${escapeHtml(t(r.titleKey))}</span>
                ${r.badgeKey ? `<span class="rail-badge">${escapeHtml(t(r.badgeKey))}</span>` : ''}
              </a>`;
            })
            .join('')}`
        )
        .join('')}
    </nav>

    <div class="rail-mobile-prefs">
      <div class="sb-group-label">${escapeHtml(t('nav.profile'))}</div>
      <div class="segmented" id="aoMobileServerSwitch">
        ${SERVERS.map(
          (s) =>
            `<button type="button" data-server="${s.host}"${s.host === prefs.server ? ' class="active"' : ''}>${SHORT_SERVER_LABEL[s.host]}</button>`
        ).join('')}
      </div>
      <div class="sb-profile-row">
        <button type="button" class="prem-pill${prefs.premium ? ' active' : ''}" id="aoMobilePremBtn">${escapeHtml(premLabel)}</button>
        <button type="button" class="lang-btn" id="aoDrawerLangBtn">${prefs.lang.toUpperCase()}</button>
      </div>
    </div>`;

  // 2. Center Terminal Header (#topbar)
  const topbarEl = document.getElementById('topbar');
  if (topbarEl) {
    topbarEl.innerHTML = `
      <div class="th-pair">
        <span class="th-title">${escapeHtml(t(activeItem.titleKey))}</span>
        <span class="th-sub">/ ALBION · ${srvShort}</span>
      </div>
      <div class="th-stats">
        <div class="th-stat"><span class="k">${escapeHtml(t('nav.topServer'))}</span><span class="v">${srvShort}</span></div>
        <div class="th-stat"><span class="k">${escapeHtml(t('nav.topTax'))}</span><span class="v">${prefs.premium ? '4%' : '8%'}</span></div>
        <div class="th-stat"><span class="k">${escapeHtml(t('nav.topSetup'))}</span><span class="v">2.5%</span></div>
        <div class="th-stat"><span class="k">Premium</span><span class="v ${prefs.premium ? 'pos' : 'neg'}">${escapeHtml(t(prefs.premium ? 'nav.topOn' : 'nav.topOff'))}</span></div>
        <div class="segmented" id="aoTopLangSwitch" role="group" aria-label="${escapeHtml(t('nav.langAria'))}" style="width:auto;">
          <button type="button" data-lang="tr"${prefs.lang === 'tr' ? ' class="active"' : ''}>Türkçe</button>
          <button type="button" data-lang="en"${prefs.lang === 'en' ? ' class="active"' : ''}>English</button>
        </div>
      </div>`;

    topbarEl.querySelectorAll<HTMLButtonElement>('#aoTopLangSwitch [data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.lang === 'en' ? 'en' : 'tr';
        updatePrefs({ lang: nextLang });
      });
    });
  }

  // 4. Right Inspector Pane (#inspector-root)
  const inspectorEl = document.getElementById('inspector-root');
  if (inspectorEl) {
    const favorites = prefs.favorites.slice(0, 5);
    const premBtnLabel = prefs.lang === 'tr' ? 'Premium %4' : 'Premium 4%';
    const stdBtnLabel = prefs.lang === 'tr' ? 'Standart %8' : 'Standard 8%';
    const activeTaxLabel = prefs.premium ? premBtnLabel : stdBtnLabel;
    inspectorEl.innerHTML = `
      <div class="ins-section ins-profile">
        <div class="ins-avatar"><img class="brand-logo" src="./logo.jpg" alt="AO" width="28" height="28"></div>
        <div class="ins-profile-meta">
          <div class="ins-name">${escapeHtml(t('nav.profile'))}</div>
          <div class="ins-sub">${srvShort} · ${escapeHtml(activeTaxLabel)}</div>
        </div>
      </div>

      <div class="ins-section">
        <div class="ins-field-label">${escapeHtml(t('nav.serverAria'))}</div>
        <div class="ins-server-bar" id="aoServerSwitch" role="group" aria-label="${escapeHtml(t('nav.serverAria'))}">
          ${SERVERS.map(
            (s) =>
              `<button type="button" data-server="${s.host}" aria-pressed="${s.host === prefs.server}"${s.host === prefs.server ? ' class="active"' : ''}>${SHORT_SERVER_LABEL[s.host]}</button>`
          ).join('')}
        </div>

        <div class="ins-btn-row">
          <button type="button" class="ins-btn ins-btn--green${prefs.premium ? ' active' : ''}" id="aoPremOnBtn" title="${escapeHtml(t('nav.premiumOn'))}">${escapeHtml(premBtnLabel)}</button>
          <button type="button" class="ins-btn ins-btn--red${!prefs.premium ? ' active' : ''}" id="aoPremOffBtn" title="${escapeHtml(t('nav.premiumOff'))}">${escapeHtml(stdBtnLabel)}</button>
        </div>

        <div class="ins-kv">
          <span>${escapeHtml(t('cp.sellTax'))}</span>
          <strong class="${prefs.premium ? 'pos' : 'neg'}">${prefs.premium ? '4.0%' : '8.0%'}</strong>
        </div>
        <div class="ins-kv">
          <span>${escapeHtml(t('cp.setupFee'))}</span>
          <strong>2.5%</strong>
        </div>
      </div>

      <div class="ins-section ins-book">
        <div class="ins-book-head">
          <span>${escapeHtml(t('rf.modeLabel'))}</span>
          <span class="pos">+36.7%</span>
        </div>
        <div class="ins-book-rows">
          ${REFINING_PAIRS.map((pair) => {
            const city = REFINING_BONUS_CITY[pair.raw];
            const label = prefs.lang === 'tr' ? pair.labelTr.split(' ')[0] : pair.raw;
            return `<a class="ins-book-row" href="#/refining"><span>${escapeHtml(city)}</span><span class="mono pos">${escapeHtml(label)}</span></a>`;
          }).join('')}
        </div>
      </div>

      <div class="ins-section ins-book">
        <div class="ins-book-head">
          <span>${escapeHtml(t('common.favorites').replace(':', ''))}</span>
          <span>${favorites.length}</span>
        </div>
        <div class="ins-book-rows">
          ${
            favorites.length > 0
              ? favorites
                  .map(
                    (f) => `<a class="ins-book-row" href="#/price-check?item=${encodeURIComponent(f.id)}&ench=${f.enchant}&name=${encodeURIComponent(f.en)}"><span class="ins-fav-name">${escapeHtml(f.en)}</span><span class="mono">→</span></a>`
                  )
                  .join('')
              : `<div class="ins-empty-fav">${escapeHtml(t('common.noData'))}</div>`
          }
        </div>
      </div>`;

    inspectorEl.querySelectorAll<HTMLButtonElement>('#aoServerSwitch [data-server]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const host = btn.dataset.server as ServerHost | undefined;
        if (host) updatePrefs({ server: host });
      });
    });
    inspectorEl.querySelector('#aoPremOnBtn')?.addEventListener('click', () => updatePrefs({ premium: true }));
    inspectorEl.querySelector('#aoPremOffBtn')?.addEventListener('click', () => updatePrefs({ premium: false }));
  }

  // 5. Mobile Sticky Bar
  if (mobileBarEl) {
    mobileBarEl.innerHTML = `
      <div class="mobile-bar-left">
        <button type="button" class="mobile-menu-btn" id="aoMobileMenuBtn" aria-label="${escapeHtml(t('nav.menu'))}">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        </button>
        <span class="mobile-page-title">${escapeHtml(t(activeItem.titleKey))}</span>
      </div>
      <div style="display:flex; align-items:center; gap:6px;">
        <button type="button" class="lang-btn" id="aoMobileLangBtn">${prefs.lang.toUpperCase()}</button>
      </div>`;
  }

  if (!shortcutBound) {
    shortcutBound = true;
    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const pcInput = document.getElementById('pcSearch') as HTMLInputElement | null;
        if (pcInput) {
          pcInput.focus();
          pcInput.select();
        } else {
          window.location.hash = '#/price-check';
          window.setTimeout(() => {
            const nextInput = document.getElementById('pcSearch') as HTMLInputElement | null;
            nextInput?.focus();
          }, 30);
        }
      }
    });
  }

  const closeSidebar = () => shellEl?.classList.remove('sidebar-open');

  mobileBarEl?.querySelector('#aoMobileMenuBtn')?.addEventListener('click', () => {
    shellEl?.classList.toggle('sidebar-open');
  });
  mobileBarEl?.querySelector('#aoMobileLangBtn')?.addEventListener('click', () => {
    updatePrefs({ lang: getPrefs().lang === 'tr' ? 'en' : 'tr' });
  });
  if (backdropEl) {
    backdropEl.onclick = closeSidebar;
  }

  railEl.querySelectorAll<HTMLButtonElement>('#aoMobileServerSwitch [data-server]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const host = btn.dataset.server as ServerHost | undefined;
      if (host) updatePrefs({ server: host });
    });
  });
  railEl.querySelector('#aoMobilePremBtn')?.addEventListener('click', () => {
    updatePrefs({ premium: !getPrefs().premium });
  });
  railEl.querySelector('#aoDrawerLangBtn')?.addEventListener('click', () => {
    updatePrefs({ lang: getPrefs().lang === 'tr' ? 'en' : 'tr' });
  });
  railEl.querySelectorAll('.rail-link, .rail-brand').forEach((link) => {
    link.addEventListener('click', closeSidebar);
  });
}
