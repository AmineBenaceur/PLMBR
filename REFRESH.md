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
Last artifact version: 1798030496-f354

## PENDING one-time expansion (Amine asked Dec 23): do this on the next run where the browser is reachable, then delete this section
Goal: add categories 20-49 (already in src/app.html CATS), add photos (6th field `img`, https URL) to every item, and show warranties (the app parses "N Year"/"lifetime" from names automatically; also include store protection-plan/extended-warranty products if a search returns them, under the item's category name prefix "Protection plan:").
Line format becomes `cat|name|brand|price|id|img`.
New terms (index = 20 + position):
```js
const T2=["tankless water heater","air conditioner","furnace","boiler","water softener","pressure reducing valve","expansion tank","whole house water filter","check valve","1/4 turn shut off valve","water hammer arrestor","frost free hose bib","shower valve","toilet","garbage disposal","gas connector","thermostat","furnace filter","abs pipe","pipe insulation","pipe strap","lead free solder","soldering flux","propane torch","pipe cutter","pex crimp tool","pipe wrench","drain auger","plunger","pipe thread sealant"];
const OK2=[n=>/tankless/i.test(n),n=>/air condition|heat pump|mini.?split/i.test(n)&&!/cover|filter|bracket|pad/i.test(n),n=>/furnace/i.test(n)&&!/filter|cement|igniter/i.test(n),n=>/boiler/i.test(n),n=>/soften/i.test(n)&&!/salt|cleaner/i.test(n),n=>/pressure/i.test(n)&&/valve|regulat/i.test(n),n=>/expansion tank/i.test(n),n=>/filter/i.test(n)&&/whole|house|system/i.test(n),n=>/check valve|backflow/i.test(n),n=>/valve/i.test(n)&&/stop|shut|turn/i.test(n),n=>/hammer/i.test(n),n=>/hose bib|sillcock|frost/i.test(n),n=>/shower/i.test(n)&&/valve/i.test(n),n=>/toilet/i.test(n)&&!/seat|flapper|fill|wax|bolt|brush|paper|cleaner|handle|lever/i.test(n),n=>/disposal|disposer/i.test(n)&&!/cleaner|wrench/i.test(n),n=>/gas/i.test(n)&&/connector/i.test(n),n=>/thermostat/i.test(n),n=>/furnace filter|air filter|merv|mpr/i.test(n),n=>/abs/i.test(n)&&/pipe/i.test(n)&&!/cement|trap|fitting|elbow/i.test(n),n=>/insulat/i.test(n),n=>/strap|hanger|clamp/i.test(n),n=>/solder/i.test(n)&&!/iron|gun|station/i.test(n),n=>/flux/i.test(n),n=>/torch/i.test(n),n=>/cutter/i.test(n),n=>/crimp/i.test(n)&&/tool/i.test(n),n=>/wrench/i.test(n),n=>/auger|snake/i.test(n),n=>/plunger/i.test(n),n=>/sealant|dope|compound/i.test(n)];
const IMG=o=>{let r='';JSON.stringify(o,(k,v)=>{if(!r&&typeof v==='string'&&/^(https:)?\/\/\S+\.(jpe?g|png|webp)/i.test(v))r=v;return v});return r?(r.startsWith('//')?'https:'+r:r):''};
```
Per store: run T2 with OK2 like the main snippets (up to 5 items per term), appending `|img` from IMG(product) (HD/Sheret/Robinson JSON), `tile.querySelector('img')` src/data-src (RONA), or the card's img src (CT). Robinson only has toilets/shower valves, so run it for 32,33.
For existing items: during the price pass also collect id->img and add the 6th field to every existing line found.
Check images load from GitHub Pages; if a store's images fail (hotlink blocked), drop that store's img fields.
After: tell Amine in the thread how many new items and categories were added, and that photos and warranty labels are in.
