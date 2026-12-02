<!-- SEED: re-run $impeccable document once there's code to capture the actual tokens and components. -->

---
name: CoShare.jp
description: Codeshare flight price-gap detector for Japan-based travelers
---

# Design System: CoShare.jp

## 1. Overview

**Creative North Star: "The Fare Ledger"**

CoShare.jp reads like a precise, trustworthy ledger of fares, not a travel-marketing brochure. The surface stays quiet — restrained neutrals doing most of the work — so that a single teal/cyan accent can carry all the weight of "this is the number that matters." Precision comes from a display + mono type pairing: mono numerals give prices, dates, and fare codes the fixed-width legibility of a boarding pass or a terminal display, while the display face handles headlines and section titles with quiet confidence. Motion is responsive, not decorative — the interface reacts clearly when a search runs or a price updates, but never performs for its own sake.

The system explicitly rejects the generic SaaS/AI template look (cream backgrounds, gradient text, eyebrow labels, identical card grids) and the cluttered legacy travel-site look typified by Expedia/Kayak circa 2015 (banner-ad density, popup upsells, overwhelming comparison tables). References worth holding in mind: Google Flights' price-first results list, Linear's restrained modern precision, and Japanese transit apps' ability to present dense, legible data in Japanese without feeling cramped.

**Key Characteristics:**
- Restrained neutral base; one teal/cyan accent reserved for price emphasis and codeshare-gap callouts
- Display + mono pairing — mono for anything numeric (prices, dates, fare codes)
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

**Display Font:** `[to be chosen at implementation — a clean geometric or grotesque display face with full Japanese (CJK) coverage or a paired CJK font]`
**Body Font:** `[to be chosen at implementation — the display family's regular/text weights, or a matching sans]`
**Mono Font:** `[to be chosen at implementation — a legible monospace for numerals: prices, dates, fare codes]`

**Character:** Display carries quiet confidence at low weight; mono gives every number the fixed-width precision of a boarding pass. The pairing should read as "instrument panel," not "brochure."

### Hierarchy
- **Display** (light–medium weight, large clamp): Page-level headings only (e.g. hero search prompt).
- **Headline** (medium weight): Section titles (search results, trend chart, destination guide).
- **Title** (medium weight, mono for any numeric title): Card/result headers — route, date.
- **Body** (regular weight): Descriptive copy, fare rules, supporting text. Cap at 65–75ch.
- **Label** (medium weight, small size): Form labels, filters, badges.
- **Numeral** (mono, tabular figures): All prices, dates, flight numbers, fare codes — anywhere digits need to align and read at a glance.

### Named Rules
**The Tabular Numerals Rule.** Every price and date renders in mono with `font-variant-numeric: tabular-nums` so columns of numbers align without extra layout work — non-negotiable for a fare-comparison table.

## 4. Elevation

Owner's decision (December 2026, replaces the earlier flat-at-rest rule): result cards carry one soft shadow on their **bottom and right edges only**. Everywhere else depth still comes from the Surface/Paper step and thin borders, and other shadows (a dropdown, a focused input, a hovered row) appear only in response to interaction.

The shadow is one token, `--card-shadow` in `frontend/src/index.css`: `4px 4px 10px -2px` at 12% Ink (via `color-mix`). The offset is down-right and the spread is negative, so the top and left edges stay clean. Both card types read the token (`.pair-summary`, `.flight-card`); change it in that one place.
Crisp alternative, not in use: `--card-shadow: 3px 3px 0 var(--color-border);`.

### Named Rules
**The One Card Shadow Rule.** The bottom-right `--card-shadow` belongs to result cards (the fare pair and the single flight) and nothing else. No other static surface gets an ambient shadow, and a card never gets a second one.

## 5. Components

### Result cards (fare pair and single flight)
Owner's decision (December 2026). Implemented in `PairSummary.css` (the pair card, shared by the Duffel pair and the real-price pair) and `FlightCard.css`.
- **Card:** Surface (white) background, 1px Border, **12px radius**, `--card-shadow`. The cards sit directly on the Paper page background, 16px apart. There is no grey tray or panel behind them. Inner padding is 20px (16px at 600px and below).
- **Rows:** below the top section, the search memo, the trust summary and くわしく見る are full-width rows separated by 1px hairlines. The two dropdowns are 48px high with a chevron and are closed by default.
- **Radii:** cards 12px; buttons and the copy button 8px; tags (安い, コードシェア便, 乗り継ぎ) and code badges 6px. Full pills stay reserved for filters and mode selectors.
- **Code badges, not logos:** each fare row starts with a square bordered badge holding the airline's own two-letter code from the data. No airline logos or images.
- **Fare buttons:** the two official-site buttons are equal in weight (same outline style, same 170px width at wide screens, full width at 600px and below). Neither seller is promoted. The visible text is "公式サイトで探す ↗"; the airline name is in the `aria-label`.
- **Scan row:** large departure and arrival times in mono, a thin line carrying the date and 直行, airports under the times, and the gap headline at the right (under the row at 600px and below). No duration is shown unless the data has one.
- **Not yet moved to this style:** the price-gap explainer toggle, the real-price table and its badges, the loading skeleton and the link focus rings still use the earlier 2px-radius, square look.

## 6. Do's and Don'ts

### Do:
- **Do** keep the surface restrained: tinted neutrals doing the work, Fare Teal reserved for price signals and CTAs only (≤10% of any screen).
- **Do** use mono/tabular numerals for every price, date, and fare code so results scan and align cleanly.
- **Do** treat Japanese as the primary language in type and spacing decisions, not as a translated afterthought.
- **Do** limit motion to responsive feedback (search loading, result appearance, price updates) — clear, not choreographed.
- **Do** make the cheapest option and any codeshare price gap immediately scannable, per PRODUCT.md's "price is the hero" principle.

### Don't:
- **Don't** use a generic SaaS/AI template look: no cream/sand backgrounds, no gradient text, no tiny uppercase eyebrow labels above every section, no identical repeating card grids, no glassmorphism-as-decoration.
- **Don't** replicate the cluttered legacy travel-site look — no banner-ad density, no popup upsells, no overwhelming comparison tables, no competing CTAs. Specifically: nothing that reads like Expedia or Kayak circa 2015.
- **Don't** round cards or inputs beyond 12–16px (result cards are 12px); save full-pill radii for filters and mode selectors.
- **Don't** put a shadow on any static surface other than the result cards, and never on the top or left edges: the card shadow is `--card-shadow`, bottom-right only.
- **Don't** put a grey panel or tray behind the result cards.
- **Don't** use airline logos or images; the two-letter code badge stands in for them.
