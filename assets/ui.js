/* ===========================================================================
   Korvy Tools — shared UI behaviour
   Renders the site-wide navigation into <div id="nav-root"></div> so every
   page gets the same header and can jump straight to any other tool.
   Adding a tool = one entry in KORVY_TOOLS below; every page picks it up.
   =========================================================================== */

const KORVY_TOOLS = [
  { path: "/albionitemprice/",       name: "Price Check" },
  { path: "/totalbuildprices/",      name: "Build Prices" },
  { path: "/craftprofitcalculator/", name: "Craft Profit" },
  { path: "/enchantcalculator/",     name: "Enchant" },
  { path: "/refinecalculator/",      name: "Refining" },
  { path: "/goldprice/",             name: "Gold Price" },
];

const KORVY_SERVERS = [
  { host: "west",   label: "Americas" },
  { host: "europe", label: "Europe" },
  { host: "east",   label: "Asia" },
];
const KORVY_DEFAULT_SERVER = "europe";
const KORVY_SERVER_STORAGE_KEY = "korvyServer";

function korvyIsValidServer(host){
  return KORVY_SERVERS.some(s => s.host === host);
}

// Session-scoped override: set by korvySetServer() regardless of whether the
// localStorage write below succeeds, so a selection still applies for this
// page view even when storage is blocked (e.g. private browsing). It is a
// plain JS variable, so it resets on every navigation/reload — that's
// expected, since each page load re-executes this script from scratch and
// localStorage (when available) is what makes a choice persist across pages.
let korvyServerOverride = null;

// Precedence: an in-memory override from this page view wins first (see
// above), then a `?server=` query param naming a valid host (a read-only hook
// for a future shareable-link feature — a shared link must not silently
// overwrite the visitor's own stored preference), then localStorage, then
// KORVY_DEFAULT_SERVER. An invalid value from any source is treated as absent.
function korvyGetServer(){
  if(korvyServerOverride && korvyIsValidServer(korvyServerOverride)) return korvyServerOverride;
  const fromParam = new URLSearchParams(window.location.search).get("server");
  if(fromParam && korvyIsValidServer(fromParam)) return fromParam;
  try{
    const stored = window.localStorage.getItem(KORVY_SERVER_STORAGE_KEY);
    if(stored && korvyIsValidServer(stored)) return stored;
  }catch(e){ /* localStorage unavailable (e.g. private browsing) */ }
  return KORVY_DEFAULT_SERVER;
}

function korvySetServer(host){
  if(!korvyIsValidServer(host)) return;
  const changed = korvyGetServer() !== host;
  korvyServerOverride = host;
  try{
    window.localStorage.setItem(KORVY_SERVER_STORAGE_KEY, host);
  }catch(e){ /* localStorage unavailable; selection still applies for this page view via korvyServerOverride */ }
  const url = new URL(window.location.href);
  if(url.searchParams.has("server")){
    url.searchParams.delete("server");
    window.history.replaceState({}, "", url);
  }
  document.querySelectorAll("#korvyServerSwitch [data-server]").forEach(btn => {
    const isActive = btn.dataset.server === host;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });
  if(changed){
    document.dispatchEvent(new CustomEvent("korvy:serverchange", { detail: { host } }));
  }
}

function korvyApiBase(){
  return `https://${korvyGetServer()}.albion-online-data.com/api/v2/stats/prices/`;
}

function korvyGoldApiUrl(){
  return `https://${korvyGetServer()}.albion-online-data.com/api/v2/stats/gold`;
}

function korvyRenderNav(){
  const root = document.getElementById("nav-root");
  if(!root) return;

  // Normalise "/tool" and "/tool/index.html" to "/tool/" so the active state
  // works however the page was reached.
  let here = window.location.pathname.replace(/index\.html$/, "");
  if(!here.endsWith("/")) here += "/";

  const linksHtml = KORVY_TOOLS.map(t => {
    const active = here === t.path;
    return `<a class="nav-link" href="${t.path}"${active ? ' aria-current="page"' : ""}>${t.name}</a>`;
  }).join("");

  const currentServer = korvyGetServer();
  const serverSwitchHtml = `
    <div class="segmented" id="korvyServerSwitch" role="group" aria-label="Game server">
      ${KORVY_SERVERS.map(s =>
        `<button type="button" data-server="${s.host}" aria-pressed="${s.host === currentServer}"${s.host === currentServer ? ' class="active"' : ""}>${s.label}</button>`
      ).join("")}
    </div>`;

  root.innerHTML = `
    <nav class="nav" data-open="false">
      <div class="nav-inner">
        <a class="nav-brand" href="/"><span class="mark">AO</span>Toolkit</a>
        <div class="nav-links" id="korvyNavLinks">${linksHtml}</div>
        <div class="nav-actions">
          ${serverSwitchHtml}
          <button class="btn btn--ghost btn--sm nav-toggle" id="korvyNavToggle"
                  type="button" aria-expanded="false" aria-controls="korvyNavLinks"
                  aria-label="Toggle navigation">Menu</button>
        </div>
      </div>
    </nav>`;

  root.querySelectorAll("#korvyServerSwitch [data-server]").forEach(btn => {
    btn.addEventListener("click", () => korvySetServer(btn.dataset.server));
  });

  const nav = root.querySelector(".nav");
  const toggle = root.querySelector("#korvyNavToggle");
  toggle.addEventListener("click", () => {
    const open = nav.dataset.open === "true";
    nav.dataset.open = String(!open);
    toggle.setAttribute("aria-expanded", String(!open));
  });
  document.addEventListener("keydown", (e) => {
    if(e.key === "Escape"){
      nav.dataset.open = "false";
      toggle.setAttribute("aria-expanded", "false");
    }
  });
}

/* ---------- Item icons ---------- */

// Albion's own render service. Item ids carry their enchantment as "@N", which
// the service understands directly, so the id can be passed through as-is.
const KORVY_RENDER_BASE = "https://render.albiononline.com/v1/item/";

// Most render paths build HTML strings, so this returns markup rather than a
// node. We always request size=64 (~8KB) and scale down in CSS so the icon
// stays sharp on high-DPI screens.
function korvyItemIconHtml(itemId, px){
  const size = px || 20;
  return `<img class="item-icon" width="${size}" height="${size}" loading="lazy" alt=""`
       + ` src="${KORVY_RENDER_BASE}${encodeURIComponent(itemId)}.png?size=64">`;
}

// Not every id in the catalog has a render, and a miss leaves a broken-image
// glyph. "error" doesn't bubble, so listen in the capture phase — that also
// catches images injected later via innerHTML, and avoids inline onerror
// handlers (see the migration-readiness rules in CLAUDE.md).
document.addEventListener("error", (e) => {
  const el = e.target;
  if(el instanceof HTMLImageElement && el.classList.contains("item-icon")){
    el.classList.add("is-missing");
  }
}, true);

/* ---------- Shared helpers ---------- */

// Toggle a button's busy state without each page reinventing a spinner.
function korvySetBusy(btn, busy, busyLabel){
  if(!btn) return;
  if(busy){
    if(!btn.dataset.idleLabel) btn.dataset.idleLabel = btn.textContent;
    btn.setAttribute("aria-busy", "true");
    btn.disabled = true;
    if(busyLabel) btn.textContent = busyLabel;
  } else {
    btn.removeAttribute("aria-busy");
    btn.disabled = false;
    if(btn.dataset.idleLabel){
      btn.textContent = btn.dataset.idleLabel;
      delete btn.dataset.idleLabel;
    }
  }
}

// Placeholder markup for a results area while a fetch is in flight.
function korvySkeleton(rows){
  const n = rows || 5;
  return `<div class="skeleton">${
    Array.from({ length: n }, (_, i) =>
      `<div class="skeleton-row" style="width:${100 - i * 9}%"></div>`
    ).join("")
  }</div>`;
}

function korvyEmpty(title, detail){
  return `<div class="empty"><strong>${title}</strong>${detail ? `<span>${detail}</span>` : ""}</div>`;
}

function korvyServerChangedNotice(){
  const server = KORVY_SERVERS.find(s => s.host === korvyGetServer());
  return korvyEmpty("Server changed", `Fetch again to see ${server ? server.label : ""} prices.`);
}

// Create an accessible toggle or option button with keyboard support.
// className: "toggle" (multi-select) or "option" (single/multi-select)
// isActive: boolean, sets aria-pressed and .active class
// onClick: callback function fired on click or Enter/Space key
function korvyButton(text, className, isActive, onClick){
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = className + (isActive ? " active" : "");
  if(className === "toggle" || className === "option"){
    btn.setAttribute("aria-pressed", String(isActive));
  }
  btn.textContent = text;

  const handleActivate = () => onClick();
  btn.addEventListener("click", handleActivate);
  btn.addEventListener("keydown", (e) => {
    if(e.key === "Enter" || e.key === " "){
      e.preventDefault();
      handleActivate();
    }
  });

  return btn;
}

// Create an accessible icon button (for removing selected items, etc).
// Accepts HTML content (e.g. icon + text).
// ariaLabel: required for accessibility when content is just an icon
function korvyIconButton(htmlContent, className, ariaLabel, onClick){
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = className;
  btn.innerHTML = htmlContent;
  if(ariaLabel) btn.setAttribute("aria-label", ariaLabel);

  const handleActivate = () => onClick();
  btn.addEventListener("click", handleActivate);
  btn.addEventListener("keydown", (e) => {
    if(e.key === "Enter" || e.key === " "){
      e.preventDefault();
      handleActivate();
    }
  });

  return btn;
}

if(document.readyState === "loading"){
  document.addEventListener("DOMContentLoaded", korvyRenderNav);
} else {
  korvyRenderNav();
}
