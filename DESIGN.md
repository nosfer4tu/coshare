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

Tinted neutrals carry the surface; a single teal/cyan accent is reserved for what matters — the price, the gap, the call to action.

### Primary
- **Fare Teal** `[to be resolved during implementation — teal/cyan hue family]`: The one accent color in the system. Used for the cheapest-price highlight, codeshare price-gap badges, primary CTA (search button), active states, and links. Reserved to ≤10% of any given screen — see The One Signal Rule below.

### Neutral
- **Ink** `[to be resolved — near-black for headings/high-emphasis text]`: Headings, prices, primary text.
- **Body** `[to be resolved — mid-gray, must clear 4.5:1 against Paper]`: Body copy, secondary labels.
- **Paper** `[to be resolved — true off-white or very light neutral, not a warm cream/sand]`: Base background.
- **Surface** `[to be resolved — one step off Paper]`: Cards, input fields, result rows.
- **Border** `[to be resolved — light neutral, low contrast]`: Dividers, input outlines, table rules.

### Named Rules
**The One Signal Rule.** Fare Teal appears only where the user needs to act or notice a price signal — never as generic decoration. If you're reaching for the accent to make a section "feel branded," don't; let neutrals and typography carry identity instead.

## 3. Typography

**Display and Body Font:** Inter (`--font-display` in `frontend/src/index.css`, falling back to `system-ui`). Numbers use the same font with `font-variant-numeric: tabular-nums`. There is no monospace requirement.

**Character:** One quiet face for words and numbers. Tabular figures give the numbers their precision.

### Hierarchy
- **Display** (light–medium weight, large clamp): Page-level headings only (e.g. hero search prompt).
- **Headline** (medium weight): Section titles (search results, trend chart, destination guide).
- **Title** (medium weight): Card/result headers — route, date.
- **Body** (regular weight): Descriptive copy, fare rules, supporting text. Cap at 65–75ch.
- **Label** (medium weight, small size): Form labels, filters, badges.
- **Numeral** (body font, tabular figures): All prices, dates, flight numbers, fare codes — anywhere digits need to align and read at a glance.

### Named Rules
**The Tabular Numerals Rule.** Every price and date renders in the body font with `font-variant-numeric: tabular-nums`, so columns of numbers align without extra layout work. The results page has no monospace text.

Still monospace, left over from the earlier rule (do not copy it into new work): the home page's passenger counters and airport-suggestion codes, the verification page table and the trend page's month cards. `--font-mono` and the `.mono` class remain for them.

## 4. Elevation

Owner's decision (December 2026, replaces the earlier flat-at-rest rule): result cards and the results page's search summary bar carry one soft shadow on their **bottom and right edges only**. Everywhere else depth still comes from the Surface/Paper step and thin borders, and other shadows (a dropdown, a focused input, a hovered row) appear only in response to interaction.

The shadow is one token, `--card-shadow` in `frontend/src/index.css`: `4px 4px 10px -2px` at 12% Ink (via `color-mix`). The offset is down-right and the spread is negative, so the top and left edges stay clean. Both card types and the summary bar read the token (`.pair-summary`, `.flight-card`, `.search-summary`); change it in that one place.
Crisp alternative, not in use: `--card-shadow: 3px 3px 0 var(--color-border);`.

### Named Rules
**The One Card Shadow Rule.** The bottom-right `--card-shadow` belongs to result cards (the fare pair and the single flight) and the search summary bar, and nothing else. No other static surface gets an ambient shadow, and none of these gets a second one.

## 5. Components

### Results header (search summary bar and test-data note)
Implemented in `SearchSummaryBar.jsx` / `.css` and the `card` variant of `TestDataNotice`.
- **Summary bar:** a card like the result cards (white, 1px Border, 12px radius, `--card-shadow`), **collapsed by default**. Line 1 is the route in bold and is the page's `h1` (「大阪(KIX) → 台北(TPE)」). Line 2 is small and grey: date with year, passengers, cabin class (「2027年2月22日(月) ・ 大人1名 ・ エコノミー」); 子供N名 appears only when there are children. The search mode is not shown.
- **It shows the submitted search** (the URL parameters), never the fields being edited.
- **Toggle:** 「条件を変える」 with a chevron, 「とじる」 when open; 8px radius, at least 44px high, label never wraps; `aria-expanded` and `aria-controls`. It opens the mode tabs and then the search form inside the same card, under a hairline; the form has no border of its own there. Submitting closes it.
- **At 600px and below:** the route is 16px (20px above), the button stays at the right and line 2 may wrap.
- **Test-data note:** below the bar, one rounded (12px), softly filled box with no border. When the results are a saved snapshot, 「保存したデータ(11月23日取得)」 is a small second line inside the same box.
- **No full-width rules** in the results header. (The trend page still uses the ruled form of the notice.)
- The loading, error and empty screens have no summary bar.

### Reference prices panel wording
Plain Japanese, in `RealPricesPanel.jsx`.
- **Heading:** 「公式サイトの価格」 only when every seller in the panel's pairs and 最安 rows is the airline's own site (the full price table is not looked at). Otherwise 「Skyscannerで見つけた価格」.
- **Cheapest rows:** 「格安航空の最安」 and 「大手航空会社の最安」. The caption 「Skyscanner上の最安」 above them is left out in the own-sites case.

### Dates
On the results page:
- **The year appears only** in the search summary bar (the results header), the search memo (「2027年2月22日」) and the IOSA expiry (「…2027年3月1日まで」).
- **Pair cards** show 「2月22日(月)」. **Single-flight cards** show 「2月22日 09:30」, without a weekday.
- **Check and capture dates** have no year: 「12月1日確認」, 「12月1日に公式サイトと照合」, 「11月23日取得」.

The verification page is separate and prints full `YYYY-MM-DD` dates.

### Result cards (fare pair and single flight)
Owner's decision (December 2026). Implemented in `PairSummary.css` (the pair card, shared by the Duffel pair and the real-price pair) and `FlightCard.css`.
- **Card:** Surface (white) background, 1px Border, **12px radius**, `--card-shadow`. The cards sit directly on the Paper page background, 16px apart. There is no grey tray or panel behind them. Inner padding is 20px (16px at 600px and below).
- **Rows:** below the top section, the search memo, the trust summary and くわしく見る are full-width rows separated by 1px hairlines. The two dropdowns are 48px high with a chevron and are closed by default.
- **Radii:** cards 12px; buttons and the copy button 8px; tags (安い, コードシェア便, 乗り継ぎ) and code badges 6px. Full pills stay reserved for filters and mode selectors.
- **Code badges, not logos:** each fare row starts with a square bordered badge holding the airline's own two-letter code from the data. No airline logos or images.
- **Fare buttons:** the two official-site buttons are equal in weight (same outline style, same 170px width at wide screens, full width at 600px and below). Neither seller is promoted. The visible text is "公式サイトで探す ↗"; the airline name is in the `aria-label`.
- **Scan row:** large departure and arrival times in tabular figures, a thin line carrying the date and 直行, airports under the times, and the gap headline at the right (under the row at 600px and below). No duration is shown unless the data has one.
- **Not yet moved to this style:** the price-gap explainer toggle, the real-price table and its badges, the loading skeleton and the link focus rings still use the earlier 2px-radius, square look.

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
- **Don't** round cards or inputs beyond 12–16px (result cards are 12px); save full-pill radii for filters and mode selectors.
- **Don't** put a shadow on any static surface other than the result cards and the search summary bar, and never on the top or left edges: the card shadow is `--card-shadow`, bottom-right only.
- **Don't** put a grey panel or tray behind the result cards.
- **Don't** use airline logos or images; the two-letter code badge stands in for them.
