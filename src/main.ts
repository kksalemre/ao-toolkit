/// <reference types="vite/client" />
import './styles/ui.css';
import { t, type I18nKey } from './core/i18n';
import { getPrefs, subscribePrefs } from './core/prefs';
import { SERVERS } from './core/types';
import { mountBuildPrices } from './pages/buildPrices';
import { mountCraftProfit } from './pages/craftProfit';
import { mountEnchant } from './pages/enchant';
import { mountFlipFinder } from './pages/flipFinder';
import { mountGoldPrice } from './pages/goldPrice';
import { mountJournals } from './pages/journals';
import { mountPortfolio } from './pages/portfolio';
import { mountPriceCheck } from './pages/priceCheck';
import { mountRefining } from './pages/refining';
import { mountSalvage } from './pages/salvage';
import { mountStudy } from './pages/study';
import { mountTopItems } from './pages/topItems';
import { mountTransmutation } from './pages/transmutation';
import { renderNav } from './ui/nav';

interface RouteDef {
  hash: string;
  titleKey: I18nKey | null;
  mount: (container: HTMLElement) => () => void;
}

const ROUTE_MAP: ReadonlyArray<RouteDef> = [
  { hash: '#/price-check', titleKey: 'nav.priceCheck', mount: mountPriceCheck },
  { hash: '#/top-items', titleKey: 'nav.topItems', mount: mountTopItems },
  { hash: '#/gold-price', titleKey: 'nav.goldPrice', mount: mountGoldPrice },
  { hash: '#/salvage', titleKey: 'nav.salvage', mount: mountSalvage },
  { hash: '#/enchant', titleKey: 'nav.enchant', mount: mountEnchant },
  { hash: '#/flip-finder', titleKey: 'nav.flipFinder', mount: mountFlipFinder },
  { hash: '#/portfolio', titleKey: 'nav.portfolio', mount: mountPortfolio },
  { hash: '#/build-prices', titleKey: 'nav.buildPrices', mount: mountBuildPrices },
  { hash: '#/craft-profit', titleKey: 'nav.craftProfit', mount: mountCraftProfit },
  { hash: '#/refining', titleKey: 'nav.refining', mount: mountRefining },
  { hash: '#/transmutation', titleKey: 'nav.transmutation', mount: mountTransmutation },
  { hash: '#/journals', titleKey: 'nav.journals', mount: mountJournals },
  { hash: '#/study', titleKey: 'nav.study', mount: mountStudy },
];

const shellEl = document.getElementById('app-shell');
const backdropEl = document.getElementById('sidebar-backdrop');
const mobileBarEl = document.getElementById('mobile-bar');
const navRoot = document.getElementById('nav-root')!;
const pageRoot = document.getElementById('page-root')!;

let cleanupCurrent: (() => void) | null = null;
let currentRoute: RouteDef = ROUTE_MAP[0];
let serverNoticeBanner: string | null = null;

function resolveRoute(): RouteDef {
  const rawHash = window.location.hash || '#/price-check';
  const clean = rawHash.split('?')[0];
  return ROUTE_MAP.find((r) => r.hash === clean) ?? ROUTE_MAP[0];
}

function renderServerNoticeIfAny(): void {
  if (!serverNoticeBanner) {
    serverNoticeBanner = null;
    return;
  }
  const mainEl = pageRoot.querySelector('main.container');
  if (!mainEl) return;
  const notice = document.createElement('div');
  notice.className = 'info-banner';
  notice.style.marginBottom = 'var(--s-4)';
  notice.textContent = serverNoticeBanner;
  mainEl.insertBefore(notice, mainEl.firstChild);
  serverNoticeBanner = null;
}

function renderApp(): void {
  if (cleanupCurrent) {
    cleanupCurrent();
    cleanupCurrent = null;
  }
  shellEl?.classList.remove('sidebar-open');
  document.documentElement.lang = getPrefs().lang;
  currentRoute = resolveRoute();
  document.title = currentRoute.titleKey ? `${t(currentRoute.titleKey)} — AO Toolkit` : 'AO Toolkit';
  renderNav(navRoot, mobileBarEl, shellEl, backdropEl, currentRoute.hash);
  cleanupCurrent = currentRoute.mount(pageRoot);
  renderServerNoticeIfAny();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', renderApp);

subscribePrefs((prefs, changed) => {
  document.documentElement.lang = prefs.lang;
  renderNav(navRoot, mobileBarEl, shellEl, backdropEl, currentRoute.hash);

  if (changed.includes('server')) {
    const srvLabel = SERVERS.find((s) => s.host === getPrefs().server)?.label ?? '';
    serverNoticeBanner = t('common.serverSwitchedBanner', { server: srvLabel });
  }

  if (changed.includes('lang') || changed.includes('server') || changed.includes('premium')) {
    if (cleanupCurrent) cleanupCurrent();
    document.title = currentRoute.titleKey ? `${t(currentRoute.titleKey)} — AO Toolkit` : 'AO Toolkit';
    cleanupCurrent = currentRoute.mount(pageRoot);
    renderServerNoticeIfAny();
  }
});

renderApp();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
