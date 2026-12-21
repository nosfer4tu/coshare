<!-- SEED: re-run $impeccable document once there's code to capture the actual tokens and components. -->

---
name: CoShare.jp
description: Codeshare flight price-gap detector for Japan-based travelers
---

# Design System: CoShare.jp

## 1. Overview

**Creative North Star: "The Fare Ledger"**

CoShare.jp reads like a precise, trustworthy ledger of fares, not a travel-marketing brochure. The surface stays quiet — restrained neutrals doing most of the work — so that a single teal/cyan accent can carry all the weight of "this is the number that matters." Precision comes from one typeface with tabular figures: prices, dates, and flight numbers keep equal-width digits so they line up and read at a glance, while the same face handles headlines and section titles with quiet confidence. Motion is responsive, not decorative — the interface reacts clearly when a search runs or a price updates, but never performs for its own sake.

The system explicitly rejects the generic SaaS/AI template look (cream backgrounds, gradient text, eyebrow labels, identical card grids) and the cluttered legacy travel-site look typified by Expedia/Kayak circa 2015 (banner-ad density, popup upsells, overwhelming comparison tables). References worth holding in mind: Google Flights' price-first results list, Linear's restrained modern precision, and Japanese transit apps' ability to present dense, legible data in Japanese without feeling cramped.

**Key Characteristics:**
- Restrained neutral base; one teal/cyan accent reserved for price emphasis and codeshare-gap callouts
- One typeface; anything numeric (prices, dates, flight numbers) uses tabular figures, not a monospace font
- Responsive motion only: feedback on load/search/update, no scroll choreography
- Japanese-first legibility: type and spacing chosen to handle CJK text as the primary language, not a cramped afterthought

## 2. Colors

Tinted neutrals carry the surface; a single teal accent is reserved for what matters: the price, the gap, the call to action. The tokens are in `frontend/src/index.css`.

### Primary
- **Fare Teal** `#0D9488` (`--color-teal`): the one accent. Cheapest price and gap headline, the 安い tag border, the gap outline in the GapBar and logo mark, the ".jp" of the wordmark, the current-page and current-mode underlines, focus outlines, and the filled 検索 button and active mode pill. Reserved to ≤10% of any screen.
- **Teal light** `#CCFBF1` (`--color-teal-light`).

### Neutral
- **Ink** `#111827` (`--color-ink`): headings, prices, primary text, outline-button borders.
- **Body** `#6B7280` (`--color-body`): secondary text.
- **Paper** `#F9FAFB` (`--color-paper`): page background and inputs.
- **Surface** `#FFFFFF` (`--color-surface`): cards, navbar.
- **Border** `#E5E7EB` (`--color-border`): hairlines, card borders.

Not tokens: the trends page's month cards hard-code a teal-light and a red pair (`#FEF2F2`, `#EF4444`), and the verification page's mismatch label uses reds. These are leftovers, not a second accent to copy.

### Named Rules
**The One Signal Rule.** Fare Teal appears only where the user needs to act or notice a price signal, never as decoration. If you're reaching for the accent to make a section "feel branded," don't; let neutrals and typography carry identity instead.

## 3. Typography

**Display and Body Font:** Inter (`--font-display` in `frontend/src/index.css`, falling back to `system-ui`). Numbers use the same font with `font-variant-numeric: tabular-nums`. There is no monospace requirement.

**Character:** One quiet face for words and numbers. Tabular figures give the numbers their precision.

### Hierarchy
- **Page headline:** home hero 34px/600 (26px at 560px and below); About title 28px/600 (24px).
- **Section heading:** 16 to 20px, 600.
- **Cards:** four sizes only: 28px (times, gap headline), 20px (price), 16px (names, sentences), 13px (small lines, tags).
- **Body:** 16px. Cap at 65–75ch.
- **Numeral:** body font, tabular figures, for every price, date and flight number.

### Named Rules
**The Tabular Numerals Rule.** Every price and date renders in the body font with `font-variant-numeric: tabular-nums`, so columns of numbers align without extra layout work. No new monospace.

The results page has no monospace text. Monospace is still in use in these places (do not copy it into new work):
- **Trends page:** the chart's axis labels, its tooltip label, and the two month cards.
- **Home page:** the passenger counter values and the airport-suggestion codes.
- **Verification page:** the route, date and price cells of the table.

`--font-mono` and the `.mono` class remain for these.

## 4. Elevation

Owner's decision (December 2026): cards carry one soft shadow on their **bottom and right edges only**. Everywhere else depth comes from the Surface/Paper step and thin borders; other shadows (the airport dropdown) appear only in response to interaction.

The shadow is one token, `--card-shadow` in `frontend/src/index.css`: `4px 4px 10px -2px` at 12% Ink (via `color-mix`). The offset is down-right and the spread is negative, so the top and left edges stay clean. Four classes read it: `.pair-summary`, `.flight-card`, `.search-summary` and `.price-gap-example`; change it in that one place.
Crisp alternative, not in use: `--card-shadow: 3px 3px 0 var(--color-border);`.

### Named Rules
**The One Card Shadow Rule.** `--card-shadow` belongs to fare cards (the pair, the single flight, the home/About example) and the search summary bar, and nothing else. No other static surface gets a shadow, and none of these gets a second one.

## 5. Components

### Shape and buttons
- **Card:** Surface background, 1px Border, **12px radius**. Also 12px: the test-data note, the search form, status messages.
- **8px:** buttons, inputs, selects.
- **6px:** tags (安い, コードシェア便, 乗り継ぎ), code badges, the verified badge.
- **Full pill:** the results page's mode tabs, and the verdict labels on the verification page.
- **2px, not yet moved to this style:** the price-gap explainer toggle, the real-price panel's two dropdown rows and LCC badge, the loading skeleton, and some focus rings.
- **Primary button:** filled Fare Teal, white text. 検索 only (the active mode tab shares the fill).
- **Secondary button (outline):** no fill, 1px **Ink** border, 8px radius, 600 weight, at least 44px high; hover inverts to Ink with Paper text; focus is a 2px teal outline, offset 2px. Fare buttons, コピー, the home 「この例を見る →」, さらに見る and the connecting-flights button.
- **Summary-bar toggle:** the quieter variant: 1px **Border**-colour outline, white, 5% Ink tint on hover.
- **Text link:** underlined text (home mode row, passenger toggle, About link).

### Navbar
`Navbar.jsx`, on every page except `/destinations` (a placeholder).
- White bar with a 1px bottom border, 800px content box.
- **Logo:** a small mark plus "CoShare.jp" with ".jp" in teal. The mark is a miniature GapBar: a grey block above the same block followed by a dashed teal outline.
- **Links:** このサイトについて (`/about`) and データ検証 (`/verification`); the language select at the right. The current page is underlined in teal. No links to trends or destinations.
- **At 560px and below:** two rows (brand and language, then links at 44px high).

### Home
`HomePage.jsx`, top to bottom: hero, mode row, search form.
- **Hero:** left-aligned. With an example, text left and example card right from 900px, stacked below that: headline 「同じ飛行機なのに、{gap} 違う。」, one sentence, the check date, and 「この例を見る →」 (opens that search).
- **Hero states:** while the request runs, empty blocks hold the height (at most 1.5s). Failure, no usable pair or time-out shows the headline 「同じ飛行機でも、便名で価格が変わる。」 alone; an example that arrives late still replaces it.
- **The example is real data:** the largest gap among KIX→TPE 2027-02-22 pairs where both fares have an official-site price. Never a seller price, never a number written in the code. The date line is left out unless both fares have a check date.
- **Mode row above the form:** 「調べ方: コードシェア・価格トレンド・両方」. The current mode is bold with a teal underline; the others are text links. Default コードシェア.
- **Form:** origin, destination, date and 検索 on one row (stacked at 600px and below); passengers and cabin fold into one line with 「人数・クラスを変える」.

### About page
`/about`: one left-aligned column (640px) lined up with the logo; no cards except the example. Sections: このサイトでわかること, 例 (the same example card, left out when there is none), 使い方, 価格について (with the link to データ検証), then a small grey disclaimer.

### GapBar
Two fares of one flight as bars on one scale. The pricier fare is the full width; the solid grey block is the cheaper fare's share, drawn in both rows; the **dashed teal outline is the difference**, labelled 「差額 ¥…」 (inside when it is at least 40% of the bar, else under it). Nothing is drawn without a positive gap. A very small gap is widened to 8px so it stays visible. Narrow containers (480px) put the bar on its own full-width line.

### Results header (search summary bar and test-data note)
Implemented in `SearchSummaryBar.jsx` / `.css` and the `card` variant of `TestDataNotice`.
- **Summary bar:** a card like the result cards (white, 1px Border, 12px radius, `--card-shadow`), **collapsed by default**. Line 1 is the route in bold and is the page's `h1` (「大阪(KIX) → 台北(TPE)」). Line 2 is small and grey: date with year, passengers, cabin class (「2027年2月22日(月) ・ 大人1名 ・ エコノミー」); 子供N名 appears only when there are children. The search mode is not shown.
- **It shows the submitted search** (the URL parameters), never the fields being edited.
- **Toggle:** 「条件を変える」 with a chevron, 「とじる」 when open; 8px radius, at least 44px high, label never wraps; `aria-expanded` and `aria-controls`. It opens the mode tabs and then the search form inside the same card, under a hairline; the form has no border of its own there. Submitting closes it.
- **Narrow screens:** at 640px and below line 2 takes the full width under the route and button; at 600px the route is 16px; at 480px the date gets its own line with no separator; at 359px the padding tightens to 12px.
- **Test-data note:** below the bar, one rounded (12px), softly filled box with no border. When the results are a saved snapshot, 「保存したデータ(11月23日取得)」 is a small second line inside the same box.
- **No full-width rules** in the results header. (The trend page still uses the ruled form of the notice.)
- The loading, error and empty screens have no summary bar.

### Reference prices panel wording
In `RealPricesPanel.jsx` (Japanese shown; en and pt have the same keys).
- **Heading:** 「公式サイトの価格」 only when every seller in the panel's pairs and 最安 rows is the airline's own site (the full price table is not looked at). Otherwise 「Skyscannerで見つけた価格」.
- **Cheapest rows:** 「格安航空の最安」 and 「大手航空会社の最安」. The caption 「Skyscanner上の最安」 above them is left out in the own-sites case.

### Dates
On the results page:
- **On the results page the year appears only** in the search summary bar, the search memo (「2027年2月22日」) and the IOSA expiry (「…2027年3月1日まで」). The home hero sentence and the trends chart also show it.
- **Pair cards** show 「2月22日(月)」. **Single-flight cards** show 「2月22日 09:30」, without a weekday.
- **Check and capture dates** have no year: 「12月1日確認」, 「12月1日に公式サイトと照合」, 「11月23日取得」.

The verification page is separate and prints full `YYYY-MM-DD` dates.

### Result cards (fare pair and single flight)
Owner's decision (December 2026). Implemented in `PairSummary.css` (the pair card, shared by the Duffel pair and the real-price pair) and `FlightCard.css`.
- **Card:** Surface (white) background, 1px Border, **12px radius**, `--card-shadow`. The cards sit directly on the Paper page background, 16px apart. There is no grey tray or panel behind them. Inner padding is 20px (16px at 600px and below).
- **Rows:** below the top section, the search memo, the trust summary and くわしく見る are full-width rows separated by 1px hairlines. The dropdown rows are 48px high with a chevron and are closed by default.
- **Code badges, not logos:** each fare row starts with a square bordered badge holding the airline's own two-letter code from the data. No airline logos or images.
- **Fare buttons:** the two official-site buttons are equal in weight (same outline style, same 170px width at wide screens, full width at 600px and below). Neither seller is promoted. The visible text is "公式サイトで探す ↗"; the airline name is in the `aria-label`. An airline with no verified URL shows 「公式サイトで検索してください」 and no button.
- **Scan row:** large departure and arrival times in tabular figures, a thin line carrying the date and 直行, airports under the times, and the gap headline at the right (under the row at 600px and below). No duration is shown unless the data has one.

## 6. Do's and Don'ts

### Do:
- **Do** keep the surface restrained: tinted neutrals doing the work, Fare Teal reserved for price signals and CTAs only (≤10% of any screen).
- **Do** use tabular numerals (body font) for every price, date, and fare code so results scan and align cleanly.
- **Do** treat Japanese as the primary language in type and spacing decisions, not as a translated afterthought.
- **Do** limit motion to responsive feedback (search loading, result appearance, price updates) — clear, not choreographed.
- **Do** make the cheapest option and any codeshare price gap immediately scannable, per PRODUCT.md's "price is the hero" principle.

### Don't:
- **Don't** use a generic SaaS/AI template look: no cream/sand backgrounds, no gradient text, no tiny uppercase eyebrow labels above every section, no identical repeating card grids, no glassmorphism-as-decoration.
- **Don't** replicate the cluttered legacy travel-site look — no banner-ad density, no popup upsells, no overwhelming comparison tables, no competing CTAs. Specifically: nothing that reads like Expedia or Kayak circa 2015.
- **Don't** round cards beyond 12px; save full-pill radii for filters and mode selectors.
- **Don't** put a shadow on any static surface other than the fare cards and the search summary bar, and never on the top or left edges: the card shadow is `--card-shadow`, bottom-right only.
- **Don't** put a grey panel or tray behind the result cards.
- **Don't** use airline logos or images; the two-letter code badge stands in for them.
