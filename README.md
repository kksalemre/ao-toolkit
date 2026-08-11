# AO Toolkit

A small collection of static, no-build-step web tools for Albion Online
players — price lookups, build cost calculators, crafting profit, enchanting
and refining calculators, and gold price history.

**Unofficial fan project.** Not affiliated with, endorsed by, or associated
with Sandbox Interactive GmbH or Albion Online in any way. All game data,
item names, and trademarks belong to their respective owners.

## Tools

- `albionitemprice/` — Price Check: cheapest-city price lookup for an item
- `totalbuildprices/` — Build Price Calculator: total silver cost for a full gear build
- `craftprofitcalculator/` — Craft Profit Calculator: material cost vs. sell price for crafting
- `enchantcalculator/` — Enchant Calculator
- `refinecalculator/` — Refining Calculator
- `goldprice/` — Gold Price History

## Running locally

No build step, no package manager. Serve the directory with any static file
server and open it in a browser:

```
python -m http.server 8000
```

Then visit `http://localhost:8000/`.

## Data source

Prices come from the public
[Albion Online Data Project](https://www.albion-online-data.com/) API. A
server switch (Americas / Europe / Asia) is available in the nav and
persists via `localStorage`.

## Structure

- `assets/ui.css` / `assets/ui.js` — shared design system, navigation, and
  server-selection state, loaded by every page
- `assets/item-db.js` — shared item catalog
- `assets/recipes.js` — shared crafting-recipe database
- Each tool lives in its own top-level directory with an `index.html`

## License

MIT — see [LICENSE](LICENSE).
