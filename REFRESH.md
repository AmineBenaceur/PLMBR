# PLMBR price refresh runbook (for the scheduled task)

Runs in Claude's built-in browser on Amine's PC (Calgary connection). Container can't reach store sites.

1. For each store below: navigate the built-in browser to the store home, run the JS (javascript_tool). Each returns lines `cat|name|brand|price|id`.
   Canadian Tire needs one navigation per term (results render client-side): navigate to the search URL, then run the CT extractor with that term's index.
2. Write all lines to `/mnt/project-files/plumbing-app/data/prices-YYYY-MM-DD-HHMM.txt` with `#store <key>` headers (hd, rona, ct, sheret, robinson). If a store fails or returns <20 lines, copy its block from the previous data file instead (keep last good prices).
3. `python3 build.py` (uses the newest data file). Also update the "checked" date text: build.py stamps nothing, the app shows the date in `src/app.html` (`checked Dec 20, 2026` in two places and the Stores note) - replace with the run date/time.
4. Re-publish artifact slug 118e9431-35ff-4d4f-af0c-1b5a168fc41d with publish_files (get_artifact first for base_version).
5. Delete data files older than 3 days except the newest one.

## Shared terms and filter (prepend to every JS snippet)

```js
const T=["1/2 pex pipe","3/4 pex pipe","1/2 pex elbow","1/2 pex crimp ring","1/2 ball valve","3/4 ball valve","sharkbite 1/2 coupling","1/2 copper pipe","1/2 copper elbow","abs p-trap 1-1/2","abs cement","teflon tape","toilet wax ring","toilet fill valve","toilet flapper","faucet supply line","washing machine hose","kitchen faucet","sump pump","water heater"];
const OK=[n=>/pex/i.test(n)&&/pipe|tubing/i.test(n),n=>/pex/i.test(n)&&/pipe|tubing/i.test(n),n=>/elbow|tee/i.test(n),n=>/ring|clamp/i.test(n)&&!/tool|crimper|jaw|kit/i.test(n),n=>/valve/i.test(n),n=>/valve/i.test(n),n=>/coupling/i.test(n),n=>/copper/i.test(n)&&/pipe|tubing/i.test(n),n=>/elbow/i.test(n),n=>/trap/i.test(n),n=>/cement/i.test(n),n=>/tape/i.test(n)&&!/wrap|light|sealing tape, 4/i.test(n),n=>/wax|seal|gasket/i.test(n)&&!/seat|holder/i.test(n),n=>/fill/i.test(n)&&/valve/i.test(n),n=>/flapper/i.test(n),n=>/connector|supply/i.test(n)&&!/mixing|valve/i.test(n),n=>/wash/i.test(n)&&/hose|connector|kit/i.test(n)&&!/valve/i.test(n),n=>/kitchen/i.test(n)&&/faucet/i.test(n)&&!/plate|power/i.test(n),n=>/pump/i.test(n)&&!/chain|platform/i.test(n),n=>/water heater/i.test(n)&&!/expansion|wrench|element|dispenser/i.test(n)];
const C=s=>String(s??'').replace(/[|\n\r]/g,' ').replace(/\s+/g,' ').trim();
const L=(i,n,b,p,id)=>[i,C(n).slice(0,95),C(b),+(+p).toFixed(2),C(id)].join('|');
```

## Home Depot (navigate https://www.homedepot.ca/ first)
```js
const out=[];for(let i=0;i<T.length;i++){const j=await fetch('/api/search/v1/search?q='+encodeURIComponent(T[i])+'&page=1&pageSize=12&lang=en&store=7037').then(r=>r.json());(j.products||[]).filter(p=>p.pricing?.displayPrice&&OK[i](p.name)).slice(0,6).forEach(p=>out.push(L(i,p.name,p.brand,p.pricing.displayPrice.value,p.code)))}out.join('\n')
```

## RONA (navigate https://www.rona.ca/en first; store should show RONA+ Sunridge Calgary)
Terms 17-19 use alternates: "pull down kitchen faucet","submersible sump pump","gas water heater".
```js
const A={17:"pull down kitchen faucet",18:"submersible sump pump",19:"gas water heater"};const out=[];for(let i=0;i<T.length;i++){const h=await fetch('/en/search?q='+encodeURIComponent(A[i]||T[i])).then(r=>r.text());const d=new DOMParser().parseFromString(h,'text/html');[...d.querySelectorAll('.product-tile')].filter(t=>+t.dataset.price>0).map(t=>[t.querySelector('.product-tile__title')?.textContent||'',t]).filter(([n])=>OK[i](n)).slice(0,6).forEach(([n,t])=>out.push(L(i,n,t.querySelector('.product-tile__brand')?.textContent,t.dataset.price,t.dataset.sku)))}out.join('\n')
```

## Andrew Sheret (navigate https://www.sheret.com/ first)
```js
const out=[];for(let i=0;i<T.length;i++){const j=await fetch('/account/catalog/product/search?query='+encodeURIComponent(T[i])+'&suggested=false&sortField=relevance&sortDir=asc&size=15&page=0').then(r=>r.json());(j.products||[]).filter(p=>p.displayPrice>0&&OK[i](p.displayName||p.name)).slice(0,6).forEach(p=>{let n=p.displayName||p.name;if(/pipe|tubing/i.test(n)&&p.displayPrice<10&&!/per f/i.test(n))n+=' (per ft)';out.push(L(i,n.replace(/\(Price per Foot\)/i,'(per ft)'),p.displayBrand?.name,p.displayPrice,p.id))})}out.join('\n')
```

## Robinson (navigate https://www.robinsonco.ca/ first) - categories 13, 14, 17 only
```js
const out=[];for(const i of [13,14,17]){const j=await fetch('/search/suggest.json?q='+encodeURIComponent(T[i])+'&resources[type]=product&resources[limit]=8').then(r=>r.json());(j.resources?.results?.products||[]).filter(p=>+p.price>0&&OK[i](p.title)).slice(0,5).forEach(p=>out.push(L(i,p.title.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()),p.vendor,p.price,p.handle)))}out.join('\n')
```

## Canadian Tire (per term: navigate https://www.canadiantire.ca/en/search-results.html?q=<term>, then run with i = term index)
```js
(async(i)=>{let cards=[];for(let k=0;k<20;k++){cards=[...document.querySelectorAll('a[href*="/pdp/"]')].filter(a=>/\$\d/.test(a.innerText));if(cards.length>3)break;await new Promise(r=>setTimeout(r,700))}const seen=new Set(),res=[];for(const a of cards){const id=a.getAttribute('href').split('?')[0].replace(/.*\/pdp\//,'').replace('.html','');if(seen.has(id))continue;seen.add(id);const X=a.innerText.split('\n').map(s=>s.trim()).filter(Boolean),p=X.find(s=>/\$\d/.test(s));if(!p||!OK[i](X[0]))continue;res.push(L(i,X[0],'',p.replace(/.*?\$([\d,.]+).*/,'$1').replace(',',''),id));if(res.length>=5)break}return res.join('\n')})(INDEX)
```

## Faster method used since Dec 23 (preferred)
Instead of rewriting whole store blocks, re-check prices of the curated items by id:
build a `{id:price}` map per store from the newest data file, run each store's search terms in-page to collect fresh `{id:price}` for everything returned (HD pageSize=40 plus a search by code for misses; RONA re-search misses by SKU; Sheret size=40; Robinson `/products/<handle>.js` price/100; CT step through the 20 search pages with localStorage accumulation), return only changed prices, and patch them into a copy of the file. Items not found keep their old price. Treat a drop of more than 50% as suspect and keep the old price.
Date text: replace the previous "checked <date>" (3 places in src/app.html) with the run's Calgary date/time.
After building: republish the artifact, then copy index.html, src/app.html and the new data file into /home/user/plmbr, commit and push main (Pages workflow deploys).
Last artifact version: 1798063733-cb0c


## Dec 23 expansion (done)
50 categories now (20-49 added: tankless, AC, furnaces, boilers, softeners, PRVs, expansion tanks, filters, check/backflow, stops, hammer arresters, hose bibs, shower valves, toilets, disposals, gas connectors, thermostats, furnace filters, ABS pipe, insulation, hangers, solder, flux, torches, cutters, crimp tools, wrenches, augers, plungers, sealants).
Line format: `cat|name|brand|price|id|img` (img optional). Photos: HD and RONA images are built from the id in the app (no img field needed); Robinson uses full Shopify URLs; CT uses `~path` (app prefixes https://media-www.canadiantire.ca/product/); Sheret has no product photos.
The price pass (id diff method) covers new categories automatically since they are in the data file. Search terms for 20-49 are in git history of this file if a full re-scrape is needed.
Store addresses/phones are in STORES in src/app.html (HD North Hill, RONA+ Sunridge, CT Pacific Place, Sheret Highfield Cres SE, Robinson Blackfoot Trail SE).
TODO when convenient: add CT photos for the 68 original CT items (old lines have no img).
Last artifact version: see memory/plumbing-price-app.md or get_artifact.

## Dec 29: heating & hot water push (Amine: furnaces, tanks, boilers from all sources)
Category 19 is now labelled "Hot water tanks" (still water heaters). Home view has a "Heating & hot water" row (data-big buttons for 19, 20, 22, 23) and these four chips come first. Search aliases in ALIAS (tank, hvac, hydronic, combi...).
Added 93 items: HD 16 tanks + 6 wall furnaces, RONA 12 tanks + 3 boilers, Sheret 18 tanks + 17 furnaces + 21 boilers.
In the price pass, include these search terms so the new ids are re-found (misses keep old price):
- HD (pageSize=40): "gas water heater", "electric water heater", "hybrid heat pump water heater", "gas furnace", "boiler"
- RONA: "natural gas water heater 40 gallon", "water heater 50 gallon", "hybrid water heater", "boiler", "combi boiler" ("electric water heater", "gas water heater", "hot water tank" return 0 on RONA)
- Sheret (size=40): "gas water heater", "electric water heater", "water heater 50", "high efficiency gas furnace", "furnace 96%", "combi boiler", "boiler", "electric boiler"
Not sold online: CT has no furnaces/boilers; Robinson only has under-sink instant hot tanks (left out); HD/RONA list wall furnaces only.
