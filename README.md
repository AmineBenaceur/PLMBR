# Calgary plumbing prices

A phone-friendly app that compares plumbing supply prices across Calgary stores: search, filter by category or store, sort by price or unit price, see similar products from other stores, and pick items to compare side by side.

## Files

- `index.html` – the built app (data baked in). Open it in any browser.
- `src/app.html` – app source; `/*DATA*/` is replaced at build time.
- `data/prices-YYYY-MM-DD.txt` – one price snapshot. Format: `#store <key>` header, then `category|name|brand|price|store-id` per line.
- `scraper/scrape.mjs` – refreshes the snapshot from the stores' public sites.
- `build.py` – bakes the newest snapshot into `index.html`.

## Refreshing prices

```
npm i playwright
npx playwright install chromium
node scraper/scrape.mjs
python build.py
```

The scraper opens a visible browser window and goes slowly on purpose. Run it from a Calgary connection, and on RONA pick a Calgary store once so its prices are local.

## Store coverage (checked Dec 20, 2026)

| Store | Status |
|---|---|
| Home Depot | Included. Public prices, Calgary North Hill store. |
| RONA | Included. RONA+ Sunridge Way NE. |
| Canadian Tire | Included. Online prices. |
| Andrew Sheret | Included. Public catalogue prices; trade accounts may see lower pricing. |
| BA Robinson / Robinson Supply | Included via robinsonco.ca, which only lists showroom items (faucets, toilet parts). |
| Wolseley | Needs a trade account (Wolseley Express). |
| EMCO | Needs an existing customer account (shop.emco.ca). |
| Bartle & Gibson | Needs an account sign-in. |
| Noble | No public online catalogue found. |
| Amre Supply | Site blocks automated visitors with a bot check. |
| Plumbateria | Showroom only, no online prices. |
| Kasa Supply | No Calgary web store found (listing is in Surrey, BC). |

### Adding the trade-account stores

Once you have accounts with Wolseley, EMCO or Bartle & Gibson, sign in to them in the scraper's browser window and add an adapter in `scrape.mjs` that reads their search results the same way the others do. Their prices are your negotiated account prices, so they're only meaningful to you. Check each supplier's terms of use before automating access to an account.
