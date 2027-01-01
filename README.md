# Navigation

Plan your own route anywhere in the UK. You tap the roads, and the page checks they join up legally and writes the notes as road signs. It never suggests a route and never shows where you are.

It's a plain static site: no server, accounts, database or keys. Routes are saved on your own device.

- `index.html`, `app.js`: the page
- `atlas.js`: draws the map like a road atlas
- `engine.js`: works out how the roads you tapped join up, and writes the notes
- `try/`: a trial of another way to build a route, at `/try/` on the site. The line goes through the exact spots you tap, and is dashed where roads are still missing. It shares `data/` and `lib/`
- `data/`: the roads and search index, as small gzipped files fetched when needed
- `lib/`: MapLibre and the Overpass font
- `build/`: scripts that make `data/` from open data
- `test/`: checks

## Run it

    python3 -m http.server 8765

## Test it

    node test/all.js            # everything below except the phone check
    node test/trips.js          # real trips
    node test/joins.js          # how tapped roads get joined up
    node test/legal.js london   # random routes, checked for illegal turns
    node test/phone.js          # the whole page on a phone-sized screen (needs Playwright and the server above)

## Rebuild the road data

The `site` workflow does this on the 2nd of every month, checks the result and publishes it. That needs Settings > Pages > Source set to GitHub Actions. If a check fails, the site stays as it was. To do it by hand:

Needs about 15 GB of memory, 5 GB of disk and 10 minutes.

    pip install -r build/requirements.txt
    python3 build/1_download.py && python3 build/2_pieces.py && python3 build/3_join.py
    python3 build/4_tiles.py data && python3 build/5_search.py data

## Data

Map: OpenFreeMap © OpenMapTiles, data from OpenStreetMap. Roads and places © OpenStreetMap contributors and Overture Maps Foundation ([ODbL](https://opendatacommons.org/licenses/odbl/), [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/)). Road numbers, roundabouts and postcodes contain OS data © Crown copyright and database right 2026, Royal Mail data © Royal Mail copyright and database right 2026, and National Statistics data © Crown copyright and database right 2026 ([OGL](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)).

Northern Ireland postcodes aren't in the open postcode list, so search there by place or road.
