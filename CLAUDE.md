# CoShare.jp (smart-travel-companion) — CLAUDE.md

卒業制作: 同一運航便のコードシェア価格差を検出・解説する航空券比較Webアプリ。
Owner: Gabriel (4年・松村ゼミ)。Interim presentation 2026-07-30 (done). Final assessment: January 2027.

Product context: @PRODUCT.md / Design system: @DESIGN.md

## Priorities (target: January 2027 final assessment)
The 2026-07-30 mid-term demo has passed. Still off-limits WITHOUT an explicit request:
- renaming normalized offer keys (see Data Contracts)
- changing the codeshare pairing logic (`groupOffers`: nonstop grouping by airports + `Departure Time` + `Operating IATA`, see Architecture)
- removing the ZZ / HR exclusions
- DB DELETE/DDL (see Guardrails)
Small, reviewable diffs. Show the diff before explaining it.

## Run / Dev
- Setup: `pip install -r requirements-dev.txt` (Flask and the dev tools on top of `requirements.txt`),
  `cd frontend && npm install`. **`requirements.txt` is what Vercel installs**: only what `api/` imports
  (`requests`, `psycopg2-binary`, `python-dotenv` and their dependencies). A package used only by
  `local_server.py`, scripts or tests goes in `requirements-dev.txt`. Keep `psycopg2-binary`, not
  `psycopg2` (no Linux wheel). Dependency changes need the owner's go-ahead.
- Backend: `python3 local_server.py` from repo root → Flask on **http://127.0.0.1:8000**
  - Port 5000 is macOS AirPlay — never use it. Scripts and `curl` must use `127.0.0.1`,
    not `localhost` (IPv6 resolution sends requests to the wrong listener). The Vite proxy
    targets `localhost:8000` and works for the browser in dev (see Known issues).
- Frontend: `cd frontend && npm run dev` → Vite on :5173, proxies `/api` → :8000
  (see `frontend/vite.config.js`; no path rewrite).
- Both servers must run for the app to work. If `/api/*` returns ECONNREFUSED in the
  browser console, Flask is down — restart it before debugging anything else.
- After any agent session that spawned test servers (e.g. Playwright), assume dev
  servers are dead; restart both before manual testing.
- **Check before starting a server**: run `lsof -nP -iTCP:8000 -sTCP:LISTEN` and
  `lsof -nP -iTCP:5173 -sTCP:LISTEN`. If a server is already running and responds, reuse it
  for verification instead of starting another.
- **Only stop processes you started in this session.** Never kill a process you did not
  start. If the port is held by something else, report it and ask the owner.
- **If you start Flask or Vite for a check, stop it before you finish** (stop the parent
  process first; Flask debug mode runs a reloader parent and child). State in your report
  which servers you started and that they are stopped.
- The Flask debug reloader picks up code edits, so a restart is usually not needed. If you
  think one is, ask the owner.

## Architecture
- `frontend/` React + Vite SPA. Pages: HomePage `/`, ResultsPage `/results`, TrendPage `/trends`,
  VerificationPage `/verification`, AboutPage `/about`, DestinationPage `/destinations` (placeholder).
  ResultsPage state lives in **URL search params** (useSearchParams) — a new search
  updates the query string, and the fetch effect depends on it. Do not move search
  state back to location.state (breaks re-search on the results page). The effect depends on
  `searchKeyOf(searchParams)`, the query **without** `flight` / `step` / `fare` (see "Flight detail,
  booking demo and Plan your stay"), so keep any new view-only param out of that key too.
- `local_server.py` (repo root) Flask routes under `/api/*` for local dev.
- `api/<area>/*.py` Vercel serverless handlers; shared backend modules live in `api/_lib/`.
- `api/_lib/api_routes.py`: the search, codeshare, trend and airport-suggestion routes, written once
  and called by both Flask and the handlers. Change a route there, not in `local_server.py`.
  Verified checks, real prices and airline trust share their own functions the same way.
  `tests/test_vercel_parity.py` compares the two servers for every endpoint: each handler file runs in
  its own process from an empty directory (`tests/vercel_harness.py`; db, config and requests stubbed,
  sockets blocked). Add a case there for any new route.
- `api/_lib/duffel_service.py` Duffel API calls (offer_requests, return_offers=true).
- `api/_lib/normalizer.py` raw Duffel → normalized offers. All display-carrier logic is here.
- `api/_lib/search_service.py` `get_normalized_offers(origin, destination, departure_date,
  passengers, cabin_class)`: the one search path. Used by `/api/flights/search` and
  `/api/codeshare/detect` in both `local_server.py` and the Vercel handlers. Cache read, else
  Duffel fetch → normalize (ZZ dropped) → `search_cache` write + `price_history`. **The cache
  always holds the FULL normalized list**, under the key `cache_route()` =
  `f"{SEARCH_CACHE_VERSION}:{origin}-{destination}"` (`"v2:KIX-TPE"`; `route` is varchar(20) in
  both tables). Bump `SEARCH_CACHE_VERSION` when the cached payload changes; old rows are left
  to expire (the 24h TTL), never deleted. A Duffel error (`errors` or no `data`) or an empty
  normalized list writes nothing and returns `[]`, so the next request retries Duffel.
  `price_history` keeps the unprefixed route (`KIX-TPE`), which `trend_service` reads. The history
  rows of one search go in as a single batch (`db.save_price_history_batch`: one connection, one
  INSERT, one transaction) and **only for economy with exactly one adult** (`passengers == ["adult"]`,
  JPY offers only): the table has no cabin or passenger column, and a 2-adult total is double.
  A failed `search_cache` or history write is logged as a warning and never breaks the response
  (a failed batch rolls back that search's history rows). `db.save_price_history` (one row) remains.
- `api/_lib/snapshot_service.py` + `api/_lib/demo_snapshots/<ORIGIN>-<DEST>_<DATE>.json` (stdlib only):
  saved Duffel test-environment results for the demo, one file per exact search (full normalized
  list + `route`, `departure_date`, `cabin_class`, `passengers`, `source`, `captured_at`). Hook:
  `search_service.search_offers()` wraps `get_normalized_offers` (unchanged) and `search_payload()`
  builds the response body; `api_routes` calls `search_payload` for Flask and Vercel.
  A snapshot is served only for an exact match (economy, one adult, a file for that route and date)
  and only when `DEMO_SNAPSHOT` is on (returns before any cache, Duffel or DB access) or when the
  live search raised or returned no offers. It then goes through the same mode filter as live data
  and is never written to `search_cache` / `price_history`. See "Demo mode" below.
- `api/_lib/codeshare_service.py` `filter_codeshare_offers(normalized)`: the keep rule for codeshare
  mode. An offer is kept if (a) it passes the original rule, `is Codeshare` and `Owner Airline IATA`
  not in `{"HR"}` (an *anchor*), or (b) it is a non-HR nonstop offer in the same pairing group as
  an anchor. The group key is the one `groupOffers` uses: `Departure Airport`, `Arrival Airport`,
  `Departure Time`, `Operating IATA`. So the operating carrier's own-code offer (BR131 next to
  NH5811, NH829 next to AI8001) stays beside the codeshare offer it is compared with. Connecting
  offers (`'Segment Count' > 1`, their key describes only the last leg) and rows lacking
  `Departure Time` or `Operating IATA` are never grouped, so they pass only on rule (a) and never
  anchor a group. HR-displayed offers are always dropped and never anchor. `get_codeshare_offers(raw)`
  is the same rule on a raw Duffel response. Only `/api/codeshare/detect` (ResultsPage mode
  `codeshare`) applies it, **after** the cache read on every request; `/api/flights/search`
  (mode `both`) returns the full list, so it does no server-side HR filtering. It changes only
  which offers are returned: the cache, `price_history` and the trend tab never see the filter.
- **Pairing runs in the frontend**: `groupOffers(offers, mode)` in
  `frontend/src/utils/groupOffers.js` (pure; tests in `groupOffers.test.mjs`), called from
  `ResultsPage.jsx`. Nonstop offers are grouped by
  `` `${Departure Airport}_${Arrival Airport}_${Departure Time}_${Operating IATA}` `` (airports
  keep e.g. HND and NRT departures at the same time from pairing);
  groups with >1 offer are codeshare groups (gap logic in `frontend/src/utils/codeshareGap.js`).
  Display order (order only, not pairing): groups with a real gap, largest gap first (stable, so equal
  gaps keep their arrival order), then tied groups, then single offers (then connecting offers in 両方 mode);
  tests in `groupOffers.order.test.mjs`.
  An offer with `'Segment Count' > 1` never joins a group (its key describes only the last leg);
  offers with `'Segment Count'` 1 or absent (older cache rows) group as before. Codeshare mode
  drops connecting offers (and single nonstop offers whose `is Codeshare` is false).
- **What the list shows** (`ResultsList.jsx` + `frontend/src/utils/singleFlights.js`, after pairing):
  pairs first; single cards de-duplicated (same display carrier, times and stop count → cheapest),
  sorted by price, capped at 10 behind 「さらに{n}件を見る」; connecting offers (両方 mode only)
  hidden until 「乗り継ぎ便も見る」.
- **Home hero and About example**: `pickGapExample` (`frontend/src/utils/heroExample.js`) takes the
  largest-gap pair on the **official** basis for `DEMO_SEARCH` (`constants/demoExample.js`) from
  `/api/real-prices`. No price is written in code; no usable pair or a failed request shows the
  fallback headline (About: section omitted). Look and states: DESIGN.md.
- **Results header**: `SearchSummaryBar` (`frontend/src/components/search/`) shows the submitted
  search from the URL params, collapsed; the mode tabs and the shared `SearchBar` open inside it.
- **One airport-name map**: `frontend/src/constants/airportNames.js` (ja / en / pt city names). Read it
  through `airportLabel` (`utils/pairSummary.js`, city + code; `titleAirport` calls it) or
  `airportName` (same file as the map, city only). Do not add a second map.
- `api/_lib/db.py` Neon PostgreSQL: `search_cache`, `price_history`.
- `seed_trend_data.py` (repo root) populates price history for demo routes (GET loop via :8000).

## Data Contracts (do not change silently)
- **Search API**: `GET /api/flights/search?origin=KIX&destination=TPE&departureDate=YYYY-MM-DD&passengers=adult&cabinClass=economy`
  — camelCase param names. Response: `{"data": [<normalized offers>]}`. When a saved demo snapshot
  is served, three more top-level fields appear: `data_source` (`"snapshot"`), `captured_at` (ISO UTC)
  and `snapshot_source`; live responses carry none of them. `departure_date` / `cabin_class` are
  accepted as aliases. Failures of search, trends and suggestions are `{"error": <ja sentence>}` with
  504 (outside service timed out), 502 (unreachable or unreadable reply) or 500; the frontend shows its
  own error text for any non-200.
- **Outgoing timeouts** (connect, read): Duffel search (5, 40), suggestions (3, 7), Google Places
  (3, 10). `vercel.json` sets `maxDuration` 60 s; keep a search's timeouts well inside it.
  `passengers` is ONE comma-separated param, one entry per traveller
  (`passengers=adult,adult,child`; default `adult`); each entry becomes a Duffel
  `{"type": ...}` passenger and the joined string is the cache key.
- **Normalized offer keys are Title Case with spaces**: `'Total Amount'`, `'Currency'`,
  `'Marketing Carrier'`, `'Operating Carrier'`, … Do NOT rename to snake_case/camelCase;
  React components and `save_price_history` read these exact strings.
- **Which segment each key reflects.** The normalizer's segment loop overwrites the same
  keys on every segment, so for connecting itineraries the last segment wins for some keys
  and the first segment for others:
  - *Last segment* (overwritten per segment): `'Operating Carrier'`, `'Operating IATA'`,
    `'Marketing Carrier'`, `'Marketing IATA'`, `'Departure Time'`, `'Arrival Time'`,
    `'is Codeshare'` (also compares `offer.owner` to the operating carrier),
    `'is Marketing Codeshare'` (Marketing IATA != Operating IATA only; `offer.owner` is ignored;
    absent on `search_cache` rows written before it existed).
  - *First segment* (`slices[0].segments[0]`, set before the loop): `'Owner Airline'`,
    `'Owner Airline IATA'`, `'First Departure Time'` (the departure to DISPLAY; absent on
    `search_cache` rows written before it existed, so the UI reads it via `displayDeparture` in
    `frontend/src/utils/flightDetails.js`, which falls back to `'Departure Time'`), and the
    additive detail keys `'Marketing Flight Number'`, `'Operating Flight Number'` (may be null),
    `'Departure Airport'`, `'Arrival Airport'`,
    `'Segment Count'` (segments in slice 0). Detail keys are absent on `search_cache` rows
    written before they existed — the UI omits absent fields.
  - **Expandable details.** Every result card can be expanded on the results page: くわしく見る on
    pair cards, 詳細を見る on single cards, ending in the booking demo and "Plan your stay". A single
    card shows the flight-detail **rows** (airports, flight numbers) only when `Segment Count === 1`;
    connecting offers and older rows open with the actions alone. Outside the results page (no
    `FlightViewContext`) a single card gets a toggle only when `Segment Count === 1`.
  - `'Departure Time'` stays the LAST leg: grouping/pairing and verified-checks code keep using
    it, but it must NOT be used to display a departure (use `displayDeparture`). For
    `'Segment Count' > 1` the cards show 「乗り継ぎ{n-1}回」 and 「乗り継ぎ便」 instead of the
    last leg's operator.
  - So on a connection the display carrier (first leg) and the pairing key
    (`Departure Time` + `Operating IATA`, last leg) describe different legs; for that reason
    connecting offers are excluded from pairing (see Architecture).
- **Display carrier = `slices[0].segments[0].marketing_carrier`** (name + iata_code),
  flight number from `marketing_carrier_flight_number`. Duffel's `offer.owner` is the
  *ticketing* entity, not the seller — never use it for display. Fallback to owner only
  if marketing_carrier is missing.
  **`'Owner Airline'` / `'Owner Airline IATA'` hold this display carrier, not `offer.owner`** —
  the names are misleading but renaming is off-limits (see Priorities).
- **Excluded carriers**: `ZZ` (Duffel Airways, test-env synthetic) dropped in
  `api/_lib/normalizer.py` (checked on the display carrier); `HR` (Hahn Air, ticketing broker —
  no consumer booking page) excluded from codeshare comparison pairs in
  `api/_lib/codeshare_service.py` (checked on `Owner Airline IATA`).
- **DB carrier columns store NAMES, not IATA codes** (`marketing_airline = 'China Airlines'`).
  Write SQL against names.
- **Trend cutoff**: price-history aggregation excludes rows where `departure_date >
  recorded_at + 10 months` (airline schedule horizon skews averages; relative to when the row
  was recorded, not to today). Rows with NULL `recorded_at` are excluded. Applies to the chart
  AND the 最安月/最高値月 stat cards, server-side, in `api/_lib/trend_service.py` (the only place;
  `local_server.py` and the Vercel handlers call it). Search itself is not date-limited.
- Prices JPY; fixed rate ¥155/USD (real-time FX is post-demo roadmap).
  The normalizer converts USD offers at that fixed 155 and turns a JPY amount into a number; any other
  currency is left as Duffel sent it, so the UI hides every offer whose `Currency` is not JPY
  (`isJpyOffer` in `groupOffers.js`), and `price_history` never records one.
- Booking links: static map `frontend/src/constants/airlineBookingUrls.js`, keyed by
  IATA code, values are official-site URLs (Japan locale where available). URLs are
  hand-verified by clicking — an agent must not "correct" them from pattern-guessing
  (that's how `/jp/ja` broke; China Airlines is `/jp/jp`). Missing code → no button; the fare row says
  「公式サイトで検索してください」.

## Real prices dataset (hand-curated)
- Data: `api/_lib/real_prices.json`; loader/validator/lookup: `api/_lib/real_prices.py`
  (`lookup_response`, shared by `local_server.py` and `api/real-prices/index.py`); tests:
  `tests/test_real_prices.py`, `tests/test_real_price_pair_fields.py`,
  `tests/test_real_price_site_check.py`. Shown on ResultsPage in a panel apart from the Duffel cards,
  nonstop flights only. The panel heading is 「公式サイトの価格」 when every seller in its pairs and
  最安 rows is the airline's own site (`allOwnSiteSellers`), else 「Skyscannerで見つけた価格」.
  One record per (origin, destination, flight_date).
- `real_prices.json` is re-read on every request, so JSON edits need no restart.
  `airline_trust.json` is cached per process: restart Flask after editing it or the Python (the
  debug reloader normally covers Python edits; see Run / Dev).
- The owner verifies and maintains the data. A scraper run (`scripts/fetch_real_prices.py`, not
  committed) only produces a candidate; hand-verified overrides are applied before merging, and
  the record's `source` says so (「…・一部手動確認」).
- **Outlier rule:** when the lowest listed price is more than 30% below the official site price,
  store the official price (`seller` = the official site, `airline_site_price_jpy` = same value)
  and say why in the entry's `note`. Tested in `Feb2027RecordsTest`.
- `same_flight_as` goes on the pricier flight. Set `operating_code` and `same_flight_as` only for
  codeshares whose operating carrier is confirmed; otherwise keep the flights as plain entries.
- **One price basis per pair, never mixed:** `official` only when BOTH fares have
  `airline_site_price_jpy`, else `seller` (`price_jpy`). Only `pairPricing` in
  `frontend/src/utils/pairSummary.js` computes the basis and gap the pair view shows (headline, fare
  boxes, GapBar). The backend's `gap_jpy` is the seller-price gap; it orders the pairs and is not
  shown.
- Optional per entry: `airline_site_checked_on` (`YYYY-MM-DD`) and `airline_site_source` (short
  text, e.g. 「EVA Air公式サイト(手動確認)」), describing `airline_site_price_jpy`. When present,
  the date must be a real ISO date and the source a non-empty string, or the whole file fails to
  load (500). Pair sides carry them only when the entry has them. The date is shown beside the
  official price; the source is stored (and returned by the API) but not shown.
- **Text from this file is translated in the display layer** (`frontend/src/utils/dataText.js`); the data keeps its
  Japanese strings and the code that compares against them (`isAirlineOwnSite`, the generic seller
  `最安の予約サイト`) keeps comparing the raw strings. The generic seller is never shown, in any language (its
  brackets, line or table column are left out). Own-site sellers read "<airline> official site" /
  "Site oficial da <airline>" in en / pt (ja shows the data string). The `source` method text goes through a
  lookup on its exact string (unknown strings show as written). `note` is the Japanese original; optional
  `note_en` / `note_pt` sit beside it (validated in `real_prices.py`, passed through by the Flask route and the
  Vercel handler, fall back to `note`). **Update all three together**:
  `tests/test_real_price_note_translations.py` requires both translations for every stored note and fails
  if digit sequences or URLs differ.
- **Check dates are shown without a year** (「12月1日確認」, `formatMonthDayIn`), so a check made in
  2027 would also show only month and day and could not be told apart from a 2026 one.
- Official prices entered before 2026-12-01 have no recorded date or source (any entry without the
  two fields). Do not invent them.
- **Pre-assessment freeze**, in this order. **[HUMAN]** = the owner must look; an agent may type in
  what they found, never guess it.
  1. **[HUMAN]** Re-run the scraper (`scripts/fetch_real_prices.py`, local only). Its output is a
     candidate; apply hand-verified overrides and the outlier rule before merging.
  2. **[HUMAN]** The same day, hand-check every official price with the same settings: one adult,
     one-way, taxes included, cheapest economy fare, 2027-02-22.
  3. Set `airline_site_checked_on` and `airline_site_source` on each.
  4. Update `note`, `note_en` and `note_pt` together wherever numbers changed.
  5. **[HUMAN]** IOSA recheck in the registry: set each checked airline's `iosa.checked_on` (and
     `expires` if renewed). Move the top-level `checked_on` (shown on the page) only if everything in
     the file was rechecked.
  6. Update `DATA_TODAY` (`tests/test_real_prices.py`; it rejects a later `captured_on`) and the other
     data-tied pins: prices, gaps, `captured_on`, checked-on dates, the note numbers in
     `test_real_price_note_translations.py`, top-level `checked_on` in `test_airline_trust*.py`, and
     the stored-data tests in `pairPriceBasis.test.mjs` / `pairSiteCheck.test.mjs`. Do not weaken
     assertions.
  7. Run backend and frontend tests and ESLint. Then stop touching the data.

## Flight detail, booking demo and Plan your stay (layout prototype)
No booking exists: no form, no payment, no API call. Code: `utils/flightView.js` (URL params and
lookup), `context/flightView.js`, `components/results/FlightActions.jsx`, `BookingDemoScreen.jsx`,
`components/stay/PlanYourStay.jsx`, `constants/staySearch.js`.
- **URL params** on `/results`, beside the search params:
  - `flight=<key>`: the card whose detail is open (one at a time). `d-<dep airport>-<arr airport>-<departure
    digits>-<operating IATA>` (Duffel pair), `s-<airline>-<departure>-<arrival>-<segments>` (single card),
    `r-<cheaper flight>-<pricier flight>` (real-price pair). Built from flight facts, never `Offer ID`.
  - `step=booking-demo` with `fare=<flight code, else airline code>`: the confirmation screen for that
    fare. A missing or unknown `fare` (or flight) is dropped with `step`, leaving the flight detail.
  - Opening and closing replace the history entry; starting the demo pushes one (Back returns to the card).
    A new search drops all three.
- **Demo buttons:** one per fare, cheaper first, labelled with flight code and price. The official-site
  link stays the main button.
- **Confirmation screen**, in this order: tinted warning notice, the chosen fare only, Plan your stay,
  activities link, back button. The price keeps the card's basis: a real price shows its own
  `priceSource` (plus the seller note and Skyscanner date for a seller's price) and never the other
  basis; a Duffel price keeps `TestDataNotice`, the snapshot date and any verified badge.
- **A connection's destination is the searched one**: `'Arrival Airport'` is the first leg's.
- **Never search an outside site with an airport code.** Booking.com, Google Hotels and Klook get the
  English city name from `constants/airportNames.js`; an airport without one (anything but KIX, NRT,
  TPE, BOM) shows no Plan your stay and no activities link. Search results carry no city name.
- Areas are listed for TPE only (names alone: no facts, prices or ratings).
- The URLs in `staySearch.js` were built here, not supplied by the sites: check by clicking after any
  change. The Booking.com ones are **not verified** (headless Chrome got 0 results even for "Taipei").

## Demo mode (saved test data)
So the demo does not depend on what Duffel returns that day, two searches can be served from saved
Duffel test-environment results (`api/_lib/demo_snapshots/`). The results page then shows
「保存したデータ(M月D日取得)」 (the UTC date of `captured_at`, without the year) as a second line
inside the test-data note.
- Run the backend in demo mode (after the `lsof` check above): `DEMO_SNAPSHOT=1 python3 local_server.py`
  (or put `DEMO_SNAPSHOT=1` in `.env.local`; values `1`, `true`, `yes`, `on` count). The variable is
  read on every request. On Vercel it is a project environment variable.
- Run the frontend as usual: `cd frontend && npm run dev`, then open http://localhost:5173.
- Only these searches match a snapshot (route, date, economy, 1 adult; any other search is live):
  - KIX → TPE, 2027-02-22 (captured 2026-11-23, 70 offers)
  - NRT → BOM, 2027-02-22 (captured 2026-11-04, 116 offers; holds the AI8001 / NH829 pair at 11:15)
- Without `DEMO_SNAPSHOT`, a snapshot appears only as a fallback, when the live search raised an
  exception or returned no offers (a Duffel error, or only ZZ offers). A fresh cache hit still wins.
  A hanging Duffel reaches the fallback only after the timeout (about 45 s); use `DEMO_SNAPSHOT=1`
  for the demo.
- Forced mode needs no database for the offers. The verified-check badges, real prices and trend
  pages still read their own sources.
- Updating a snapshot: replace the file with a newer full normalized list for the same search and a new
  `captured_at`; `snapshot_service.validate_snapshot` rejects a malformed file (the search then runs live).
  Tests: `tests/test_snapshot_service.py`, `frontend/src/utils/snapshotNotice.test.mjs`.

## Environment
- Duffel is in **TEST MODE**: prices are synthetic; ZZ offers appear in raw responses.
  Do not present prices as real-market data.
- ResultsPage and TrendPage show a non-dismissible `TestDataNotice`; gated by
  `SHOW_TEST_DATA_NOTICE` in `frontend/src/constants/testDataNotice.js` (set false only when real prices are wired in and verified).
  ResultsPage: 「テスト用のデータを表示しています。実際の価格ではありません。ご予約の前に、航空会社の公式サイトで価格をご確認ください。」
  TrendPage: 「価格トレンドは、テスト環境で取得した価格データに基づく参考値です。実際の運賃の推移ではありません。」
- Secrets: `DUFFEL_ACCESS_TOKEN` via `api/_lib/config.py` / `.env.local`. Never print or commit tokens.

## Testing discipline
- `search_cache` may contain rows written BEFORE normalizer fixes. When testing any
  normalization/display change, use a **never-searched date** to force a fresh Duffel
  fetch; cached dates replay old data and give false results.
- Cached searches do not write price history; only fresh fetches do (JPY offers only).
- `price_history` has NO `cabin_class` or passenger column. Since the batch writer only records
  economy + one adult, other searches no longer add rows, but rows written before that guard may be
  2-adult or non-economy. If you must test other searches, note the route + departure dates so cleanup
  SQL can be written (output it for review; never execute — see Guardrails).
- `database/schemas/*.sql` may be stale: `search_cache.passengers` is declared `INTEGER` but
  the code writes strings like `'adult'` / `'adult,adult'`. Check the live Neon schema before
  writing SQL against it.

## i18n and display text
- `useT()` (`frontend/src/i18n/context.js`) in components; `translate(lang, key, params)`
  (`i18n/translate.js`) in pure helpers. Missing text falls back to ja, then to the key.
- Flat dotted keys in `i18n/locales/{ja,en,pt}.js`. `locales.test.mjs` requires identical key sets and
  no empty values, so add a key to all three.
- Language: `?lang=`, then `localStorage` (`coshare.lang`), then **ja**. The browser's language is never
  read. Switching rewrites `?lang=` only if it is already there. `<html lang>` is `ja` / `en` / `pt-BR`.
  Component tests without a provider render ja.
- **Japanese line-break rules (`word-break`, `line-break`) are always scoped `:where(:lang(ja))`.**
  `results.testNotice` marks allowed breaks with `|` (`BreakableText`).
- **NBSP:** `summary.separator` and `home.summarySeparator` start with U+00A0 so the dot never starts a
  line. Text for the clipboard (`searchMemo().copyText`) uses plain spaces only.
- **Names are translated for display only.** `airlineDisplayName(code, dataName, lang)`: the Japanese
  name by IATA code in ja, else the data's name. Comparisons (own-site, pairs, verified checks) use
  the data's names. Airports: see Architecture. In pt the city is "Taipei".
- **Dates** go through `utils/localeDates.js` (built from the `YYYY-MM-DD` string, no `Intl`, no time
  zone shift). The verification page and the ja trends axis print ISO dates. Yen (`formatYen`) and
  24-hour times are the same in every language.
- **pt: no period after `{date}` / `{checkedOn}`** (the month already ends in one: "fev.").
- Data strings (sellers, source method, notes) go through `utils/dataText.js`; the generic seller
  `最安の予約サイト` is never displayed.

## Testing and tooling
- Backend: `python3 -m unittest discover -s tests` from the repo root (no pytest).
- Frontend, from `frontend/` (there is no `npm test` script): `node --test 'src/**/*.test.mjs'`.
- `frontend/src/testing/ssrServer.mjs` is the shared SSR helper: component tests create their Vite
  server with `createSsrServer()`. It sets `configLoader: 'native'` to avoid a sporadic hang in which
  `createServer()` never returns. **Do not remove that option** or call `createServer` directly. The
  `dev` / `build` / `preview` scripts pass `--configLoader native` for the same reason
  (`scripts.test.mjs` checks).
- `importCase.test.mjs` fails when an import's letter case differs from the file name (macOS ignores
  it; Vercel's build does not).
- **Tests render static HTML through Vite SSR (no DOM).** Check clicks, layout, wrapping and focus in
  headless Chrome.
- **ESLint rules cover only `.js` / `.jsx`** (`frontend/eslint.config.js`). The `.mjs` files (every
  test and the SSR helper) get no rules, so a clean `npx eslint .` says nothing about them.

## Deployment (Vercel)
- `vercel.json`: install `cd frontend && npm install`, build `cd frontend && npm run build`, output
  `frontend/dist`.
- API = the Python files in `api/<area>/` (`index.py` → `/api/<area>`, `x.py` → `/api/<area>/x`). Flask
  routes are not deployed, so a new route needs a handler too. Every `.py` outside `api/_lib/` must
  define `handler`, and the Hobby plan allows 12 functions (9 now).
- `vercel.json` rewrites every non-`/api/` path without a file to `/index.html` (client-side routes).
- Environment variables (names): `DUFFEL_ACCESS_TOKEN` (search, suggestions), `DATABASE_URL` (search,
  trends, verified checks, destinations), `GOOGLE_PLACES_API_KEY` (destinations only), optional
  `DEMO_SNAPSHOT`.
- **Data files live in `api/_lib/`** beside their loaders, so they ship with the functions.

## verified_checks (manual ground-truth price checks)
- Table (Neon, created by hand; never write to it from code except `seed_verified_checks.py`, which
  the owner runs): `id, route, check_date, flight_date, carrier_checked, sandbox_source,
  sandbox_price_jpy, real_price_jpy, real_source_url, verdict, notes, created_at`.
  `carrier_checked` is the airline NAME (the card's display carrier), not an IATA code.
- Values: `sandbox_source` = `duffel` | `flightlabs`; `verdict` = `match` | `mismatch` |
  `not_comparable`. `match` means `abs(sandbox - real) / real <= 5%`
  (`MATCH_TOLERANCE` in `api/_lib/verified_checks.py`, mirrored by `MATCH_TOLERANCE_PERCENT` in
  `frontend/src/utils/verifiedChecks.js`; change both). It does NOT mean identical.
  `not_comparable` = the itinerary could not be matched on the official site (prices may be null/0).
- Data in via `api/_lib/verified_checks_data.json` + `python3 seed_verified_checks.py [--dry-run]`;
  `validate_check` in `api/_lib/verified_checks.py` is the single validator. No real check data
  is committed except what the owner adds to that JSON.
- Read path: `GET /api/verified-checks?route=KIX-TPE&flightDate=YYYY-MM-DD` (both optional, camelCase)
  → `{"data": [...]}` with the table's column names. Served by `local_server.py` and by the Vercel
  handler `api/verified-checks/index.py` (added December 2026; PRD 4.3 had skipped it). Both call
  `verified_checks_response` in `api/_lib/verified_checks.py`, so validation, errors and the note
  translations are one code path.
- **Note translations**: `notes` is the English note. Optional `notes_ja` / `notes_pt` live **only in
  `api/_lib/verified_checks_data.json`** (the table has no such columns; adding them is DDL). The file
  sits beside its loader like `real_prices.json` and `airline_trust.json`, so it ships with the Vercel
  functions the same way (no `vercel.json` setting). If it cannot be read, the endpoint still answers 200
  with the English notes. `/api/verified-checks`
  adds them to a row at read time (`attach_note_translations`, matched on route + flight_date +
  carrier_checked + sandbox_source + check_date) and only while the row's `notes` equals the file's
  `notes`. The page shows the current language's note, English when it is missing
  (`noteForLanguage`). Keep every number, time, date, flight number, fare code and URL identical to the
  English note; `tests/test_verified_check_notes.py` checks this. The file is re-read per request.
- Verification page `/verification` (linked from the navbar) lists every check, mismatches included.
- Card badge (`VerifiedBadge`, on CodeShareCard rows and FlightCard): shown only when
  route + `flight_date == searched departure date` + carrier name (trimmed, case-insensitive,
  exact; never flight number) match, **the card's price equals the check's `sandbox_price_jpy`
  exactly**, `sandbox_source === CARD_SANDBOX_SOURCE`
  (`frontend/src/utils/verifiedChecks.js`, `'duffel'`; **change it when another price source is
  wired into the cards**) and the latest matching check has verdict `match`.
  Badges are date-specific records ("{check_date}に公式サイトと照合"), not a claim about the
  current price. Checks are fetched once per results search in `ResultsPage.jsx`.

## Destination catalog (hand-curated)
- Data: `api/_lib/destination_catalog.json` (`{"destinations": [...]}`, a list, one entry per
  `iata`). Loader/validator: `api/_lib/destination_catalog.py` (`load_catalog`, `validate_entry`,
  `validate_catalog`; stdlib only). Tests: `tests/test_destination_catalog.py`.
- Entry fields: `iata`, `city` / `country` (Japanese), `bestMonths` (1-12), `budgetLevel` (1-3,
  1 low), `tags` (only: food, city, culture, nature, beach, shopping, nightlife, relax),
  `highlights` (3-5 of title/note/sourceUrl), `hotelAreas` (2-3 of name/note/sourceUrl),
  `mapQuery` (non-empty), optional `caution`, `lastChecked` (ISO date).
- **The owner writes and maintains every real entry.** An agent must not invent entries or facts.
  Every highlight and hotel area needs a source link (`https://`). The file holds one
  `"example": true` placeholder, which the loader skips.
- Planned source for the destination and trip pages, read through a future API endpoint (the
  frontend must not import the file). **Nothing reads it yet.** It is separate from
  `destination_cache` / `recommendation_service.py`, which are unchanged.

## Airline trust data (hand-collected)
- Data: `api/_lib/airline_trust.json` (per airline IATA code: `name_en`, `alliance`, optional
  `iosa` and `airlineratings`). Loader: `api/_lib/airline_trust.py` (`load_airline_trust()`,
  `get_airline_trust(code)`, case-insensitive; stdlib only). Tests: `tests/test_airline_trust.py`.
- Read by: `GET /api/airline-trust` (`local_server.py` and `api/airline-trust/index.py`; returns
  the whole document, `{}` when there is no data) → the frontend hook `useAirlineTrust` →
  `buildTrustView` (`frontend/src/utils/airlineTrust.js`; the lines to show) →
  `AirlineTrustBlock` (`frontend/src/components/common/AirlineTrustBlock.jsx`).
- **Trust facts belong to the OPERATING carrier, never the marketing carrier.** Look them up by
  `'Operating IATA'` on offer cards and `operating_code` on real prices; never fall back to a
  marketing code.
- **Connecting offers and unknown carriers get no block.** Offer cards show it only when
  `'Segment Count'` is 1 (rows without the key get none either, as they may be connections). A
  carrier with no entry, or an entry with nothing to show, renders nothing.
- **Restart Flask after editing `airline_trust.json`**: the loader caches the file per process.
- The facts are hand-collected from the pages listed in the file's `sources`, as of `checked_on`.
  The owner maintains them; an agent must not add or "update" facts from memory or guesses.
- A missing or invalid file logs a warning and means no data (`{}`). An invalid `alliance`,
  `iosa` or `airlineratings` value is dropped with a warning; the entry's other fields stay.
- `iosa.checked_on` is optional and **validated but not displayed**: `YYYY-MM-DD`, not later than the
  server's date, else the whole `iosa` object is dropped. The page shows only the top-level
  `checked_on`. Vercel's date is UTC, so a Japan date entered before 09:00 JST reads as future.
- A past `expires` shows that the recorded date has passed and renewal is not confirmed. Never word
  it as "expired".
- `"alliance": null` means "on none of the three alliance member lists" on `checked_on`. It must
  **never be shown as a warning**. A missing `alliance` key (dropped as invalid) means unknown.
- Missing `iosa` / `airlineratings` keys mean not collected (unknown).
- `iosa.status: "not_found"` means a registry search found no match, not that the airline is
  unsafe. It must **never be shown as a negative mark**.
- Passenger ratings are intentionally excluded; do not add them.

## Definition of Done — run before reporting success
1. Both servers restart cleanly; no tracebacks on boot.
2. Fresh-date search KIX→TPE in コードシェア mode renders CodeShareCards with real airline names:
   no "Duffel Airways", no "Hahn Air" (両方 mode does not filter HR yet).
3. On ResultsPage, 条件を変える → edit the form → 検索 fires a new request
   (URL query string updates) and re-renders.
4. TrendPage loads; chart ends ≈10 months out; stat cards populated.
5. A fare row's 公式サイトで探す opens the correct airline site in a new tab (spot-check one).
6. Backend and frontend tests pass; `npx eslint .` clean in `frontend/`; browser console free of
   errors on the pages you touched.
7. Quick API smoke test:
   `curl -s "http://127.0.0.1:8000/api/flights/search?origin=KIX&destination=TPE&departureDate=<fresh date>&passengers=adult&cabinClass=economy" | head -c 300`
   → expect `{"data": [...]`.

## Guardrails
- Never execute DB DELETE/UPDATE/DDL. Output the SQL for manual review in the Neon
  console instead (this repo's convention; deletes are reviewed by a human).
- Never commit dump files (`duffel_raw_dump.json`) or tokens.
- Do not add features beyond the task you were given; milestone work is listed in PRD.md.
- When a fix depends on a Duffel response field, verify against a real raw response
  (temporary dump), not from memory of the API shape.

## Known issues (not yet fixed)
- **HR is filtered only on `/api/codeshare/detect`** (`filter_codeshare_offers`, on
  `Owner Airline IATA`). `/api/flights/search` returns HR offers unfiltered.
- **The Vercel changes are not verified on a deployment** (December 2026: tests and a local imitation
  only). After deploying, check a search, `/trends`, airport suggestions and a reload of `/results`.
- **`/api/destinations` is public and unused.** No page calls it and Flask has no such route, but the
  handler is deployed and calls Google Places (billable) for any uncached `destination` value.
- **No timeout on database connections** (`db.get_db`). A hanging Neon connection runs into the 60 s
  function limit, which returns Vercel's own 504 page.
- **Outgoing timeouts are per connect and per read, not a total.** A reply that trickles in can run
  longer.
- **A flight sold only by one airline at several fares disappears (両方 mode).** Its offers form a
  group of 2+, and `CodeShareCard` returns `null` when the cheapest and priciest share an airline. In
  the KIX-TPE snapshot this hides both STARLUX flights (JX821, JX823).
- **Trends chart clips in ja**: the right margin is 16 (en/pt 40), cutting a label at the right edge
  (seen: ゴールデンウィーク and the last date).
- **Monospace** remains on the trends page, the home passenger counters and airport codes, and the
  verification table (DESIGN.md).
- **The KIX-TPE 2026-12-03 record** in `real_prices.json` is for a past date; its official prices
  have no check date or source. It is still served for that date, and tests pin it.
- **`/trends` opened directly** has no searched route (it comes from router state, which a reload
  keeps) and shows the no-data message. **`/destinations`** is a heading only.
- **No `og:url` or `og:image`** in `frontend/index.html`: the public URL is not recorded and there is
  no brand image.
- **Vite proxy target.** `frontend/vite.config.js` proxies `/api` to `http://localhost:8000`,
  which works for the browser in dev. The 127.0.0.1 rule applies to scripts and `curl`.
- **`is Codeshare` is unchanged on purpose, and it is not a reliable "is a codeshare" flag.** The
  normalizer sets it when marketing != operating carrier **or** when `offer.owner` (the ticketing
  entity, not stored in the cached row) != the operating carrier. Two consequences. An own-code
  offer ticketed by HR (e.g. owner `HR`, marketing = operating = `CI`/`KE`/`7C`) is `True`, so it
  always passed the filter. An own-code offer ticketed by the airline itself (`BR131`, `NH829`,
  owner = marketing = operating) is `False`. Before the group keep rule, that made codeshare mode
  drop the operating carrier's own offer and leave only a lone ANA / Air India card, while CI/JAL
  pairs survived by accident of who ticketed the CI fare. The keep rule above fixes that in the
  filter; the flag itself still behaves as described. `groupOffers` also reads it (single nonstop
  offers are dropped in codeshare mode unless it is true). Do not change the rule without
  checking `/api/codeshare/detect` first.
- **Connecting itineraries are never paired.** Codeshare price gaps are detected for nonstop
  offers only (`'Segment Count'` 1 or absent); codeshare mode hides connecting offers entirely
  and 両方 mode lists them as single FlightCards behind 「乗り継ぎ便も見る」. Offers cached before `'Segment Count'` existed
  still group by the old last-leg key, so a connection cached that way can still be paired
  falsely until its `search_cache` row expires (24h). A proper itinerary key (all legs) would
  be needed to pair connections; not done.
- **The コードシェア便 badge reads `'is Marketing Codeshare'`**, not `'is Codeshare'`, so solo
  flights ticketed through an intermediary no longer get a false badge. Rows cached before the
  key existed show no badge.

## Open questions (TODO — verify, then delete this section)
- Versions observed locally (not pinned in the repo: no `.nvmrc`, no `engines`): Node v24.14.0,
  npm 11.9.0, Python 3.11.3. Confirm what Vercel runs, then pin.
- Is the Vercel deploy live? The repo has `vercel.json` and a linked `.vercel/project.json`, but no
  prod URL or env-var setup is documented.
- `test_db.py` is not a test: it prints the table names in Neon's `public` schema (read-only). It has
  no assertions, and `python3 test_db.py` from the repo root currently fails with
  `ModuleNotFoundError: No module named 'config'` (`api/_lib/db.py` imports `config` as a top-level
  module; `api/_lib` is not on the path).