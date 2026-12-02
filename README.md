# AO Toolkit

Albion Online players' market & economy toolkit built with **Vanilla TypeScript + Vite** — clean core/UI separation ready for Web, PWA, Tauri (desktop), or Capacitor (mobile).

**Unofficial fan project.** Not affiliated with Sandbox Interactive GmbH or Albion Online.

## Features

- **Price Check** — Sell min, buy max, data freshness, daily trade volume, Black Market & enchanted resource support (`_LEVEL{N}@{N}`).
- **Build Prices** — 9-slot gear picker with single-city vs. mixed-buy comparison.
- **Craft Profit** — City bonus & Focus RRR presets, Black Market toggle, 7/8×5 profit matrix, and verdict summary.
- **Enchant Calculator** — Real `baseItem + Runes/Souls/Relics` upgrade cost vs. direct buy.
- **Refining Calculator** — Auto-detected Royal City bonus hub (`36.7%` / `53.9%` RRR), `.0–.4` support, and cross-city sell comparison.
- **Gold Price History** — Hourly gold chart (24h–90d) with interactive crosshair.
- **Bilingual TR / EN** + global **Premium (4% / 8% tax)** & **Server (Americas / Europe / Asia)** toggles.

## Running locally

```bash
npm install
npm run dev
```

To check types and create a production build in `dist/`:

```bash
npm run typecheck
npm run build
```

## Architecture

```text
src/
├── core/      # Pure UI-agnostic TypeScript (API, economy math, catalog, i18n, prefs)
├── data/      # Game items & crafting recipes JSON (from ao-bin-dumps)
├── pages/     # Views for each tool
├── styles/    # Design system CSS
└── ui/        # Reusable DOM components & navigation
```

## License

MIT — see [LICENSE](LICENSE).
