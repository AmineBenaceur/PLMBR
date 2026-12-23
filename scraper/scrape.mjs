// Refreshes data/prices-YYYY-MM-DD.txt for the Calgary plumbing prices app.
// Run on your own computer:  npm i playwright && npx playwright install chromium && node scraper/scrape.mjs
// It opens a real browser window, visits each store's public search, and saves the results.
// Store-specific notes live in README.md.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";

const TERMS = ["1/2 pex pipe","3/4 pex pipe","1/2 pex elbow","1/2 pex crimp ring","1/2 ball valve","3/4 ball valve",
  "sharkbite 1/2 coupling","1/2 copper pipe","1/2 copper elbow","abs p-trap 1-1/2","abs cement","teflon tape",
  "toilet wax ring","toilet fill valve","toilet flapper","faucet supply line","washing machine hose",
  "kitchen faucet","sump pump","water heater"];
const PER_TERM = 6;
const HD_STORE = "7037"; // Home Depot Calgary North Hill (7061 Marlborough, 7063 Chinook, 7067 Shawnessy)
const pause = ms => new Promise(r => setTimeout(r, ms));
const clean = s => String(s ?? "").replace(/[|\n\r]/g, " ").replace(/\s+/g, " ").trim();

// Each adapter returns rows: [categoryIndex, name, brand, price, id]
const adapters = {
  hd: { home: "https://www.homedepot.ca/", run: (page, i, q) => page.evaluate(async ([q, store, n]) => {
      const j = await fetch(`/api/search/v1/search?q=${encodeURIComponent(q)}&page=1&pageSize=12&lang=en&store=${store}`).then(r => r.json());
      return (j.products || []).filter(p => p.pricing?.displayPrice).slice(0, n)
        .map(p => [p.name, p.brand, p.pricing.displayPrice.value, p.code]);
    }, [q, HD_STORE, PER_TERM]) },

  rona: { home: "https://www.rona.ca/en", run: (page, i, q) => page.evaluate(async ([q, n]) => {
      // Uses whatever RONA store is selected in the browser (set it to a Calgary store once).
      const h = await fetch("/en/search?q=" + encodeURIComponent(q)).then(r => r.text());
      const d = new DOMParser().parseFromString(h, "text/html");
      return [...d.querySelectorAll(".product-tile")].filter(t => +t.dataset.price > 0).slice(0, n)
        .map(t => [t.querySelector(".product-tile__title")?.textContent, t.querySelector(".product-tile__brand")?.textContent, +t.dataset.price, t.dataset.sku]);
    }, [q, PER_TERM]) },

  sheret: { home: "https://www.sheret.com/", run: (page, i, q) => page.evaluate(async ([q, n]) => {
      const j = await fetch(`/account/catalog/product/search?query=${encodeURIComponent(q)}&suggested=false&sortField=relevance&sortDir=asc&size=12&page=0`).then(r => r.json());
      return (j.products || []).filter(p => p.displayPrice > 0).slice(0, n)
        .map(p => [p.displayName || p.name, p.displayBrand?.name, p.displayPrice, p.id]);
    }, [q, PER_TERM]) },

  robinson: { home: "https://www.robinsonco.ca/", onlyCats: [13, 14, 17], run: (page, i, q) => page.evaluate(async ([q, n]) => {
      const j = await fetch(`/search/suggest.json?q=${encodeURIComponent(q)}&resources[type]=product&resources[limit]=${n}`).then(r => r.json());
      return (j.resources?.results?.products || []).filter(p => +p.price > 0).map(p => [p.title, p.vendor, +p.price, p.handle]);
    }, [q, PER_TERM]) },

  ct: { home: "https://www.canadiantire.ca/en.html", run: async (page, i, q) => {
      // Canadian Tire renders results in the page, so we load each search and read the product cards.
      await page.goto("https://www.canadiantire.ca/en/search-results.html?q=" + encodeURIComponent(q), { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => [...document.querySelectorAll('a[href*="/pdp/"]')].some(a => /\$\d/.test(a.innerText)), null, { timeout: 20000 }).catch(() => {});
      return page.evaluate(n => {
        const seen = new Set(), out = [];
        for (const a of document.querySelectorAll('a[href*="/pdp/"]')) {
          const id = a.getAttribute("href").split("?")[0].replace(/.*\/pdp\//, "").replace(".html", "");
          const L = a.innerText.split("\n").map(s => s.trim()).filter(Boolean), p = L.find(s => /\$\d/.test(s));
          if (!p || seen.has(id)) continue; seen.add(id);
          out.push([L[0], "", +p.replace(/.*?\$([\d,.]+).*/, "$1").replace(",", ""), id]);
          if (out.length >= n) break;
        }
        return out;
      }, PER_TERM);
    } },
};

const browser = await chromium.launch({ headless: false });
const page = await browser.newPage();
let text = "";
for (const [key, a] of Object.entries(adapters)) {
  text += `#store ${key}\n`;
  await page.goto(a.home, { waitUntil: "domcontentloaded" });
  await pause(2500);
  for (let i = 0; i < TERMS.length; i++) {
    if (a.onlyCats && !a.onlyCats.includes(i)) continue;
    try {
      const rows = await a.run(page, i, TERMS[i]);
      for (const [name, brand, price, id] of rows) text += [i, clean(name), clean(brand), price, clean(id)].join("|") + "\n";
      console.log(key, TERMS[i], rows.length);
    } catch (e) { console.warn(key, TERMS[i], "failed:", e.message); }
    await pause(1200); // be polite
  }
}
await browser.close();
mkdirSync("data", { recursive: true });
const d = new Date(), file = `data/prices-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.txt`;
writeFileSync(file, text);
console.log("Saved", file, "- now run: python build.py");
