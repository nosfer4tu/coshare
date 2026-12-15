// Pure helpers for the verified_checks feature (manual ground-truth price checks).
// Check records use the table's snake_case column names, as returned by GET /api/verified-checks.

// The sandbox_source value that means "the price source behind the result cards".
// Cards are Duffel test-mode prices today. MUST be changed when another source is wired
// into the cards, otherwise badges would vouch for prices the check never looked at.
export const CARD_SANDBOX_SOURCE = 'duffel';

export const VERDICT_MATCH = 'match';

// Mirrors MATCH_TOLERANCE (0.05) in api/_lib/verified_checks.py; change both together.
export const MATCH_TOLERANCE_PERCENT = 5;

const normalizeCarrier = (name) => String(name ?? '').trim().toLowerCase();

// True when a check is about this card: same route, flight_date equal to the searched
// departure date, and the same carrier name (trimmed, case-insensitive, exact).
// Never matches on flight number: FlightLabs flight numbers are unreliable.
export function matchesCard(check, { route, flightDate, carrierName }) {
    const carrier = normalizeCarrier(carrierName);
    if (!check || !route || !flightDate || !carrier) return false;
    return check.route === route
        && check.flight_date === flightDate
        && normalizeCarrier(check.carrier_checked) === carrier;
}

// The yen amount a card prints for an offer's 'Total Amount'. The cards format it as JPY
// (zero fraction digits, halves round up), which for prices is Math.round.
const displayedYen = (amount) => Math.round(Number(amount));

// A check only vouches for the price it looked at: the card's displayed price must equal
// the check's sandbox_price_jpy exactly. A missing price on either side never matches.
const pricesEqual = (displayedPrice, sandboxPrice) => {
    if (displayedPrice == null) return false;
    const shown = displayedYen(displayedPrice);
    return Number.isInteger(shown) && Number.isInteger(sandboxPrice) && shown === sandboxPrice;
};

// The check that may be shown as a badge on a card row, or null.
// Among checks for this card from the card's own price source, only the most recent
// check_date counts, and it must have verdict 'match'. If that latest check is a mismatch
// (or not_comparable), no badge is shown even when an older check matched.
// card.displayedPrice is the row's price as the card shows it; the badge needs a check
// with that exact sandbox_price_jpy, so a fresh fetch at another price loses the badge.
export function findBadgeCheck(checks, card) {
    const candidates = (checks ?? []).filter(
        (check) => matchesCard(check, card) && check.sandbox_source === CARD_SANDBOX_SOURCE
    );
    if (candidates.length === 0) return null;
    const latestDate = candidates.reduce((max, c) => (c.check_date > max ? c.check_date : max), '');
    const latest = candidates.filter((c) => c.check_date === latestDate);
    if (!latest.every((c) => c.verdict === VERDICT_MATCH)) return null;
    return latest.find((c) => pricesEqual(card.displayedPrice, c.sandbox_price_jpy)) ?? null;
}

// The note a check shows in a language: the translation (notes_ja / notes_pt) when the check has a
// non-blank one, else the English note. English never looks for a translation. null when there is no
// note at all. Checks that only know `notes` keep working.
export function noteForLanguage(check, lang) {
    const translated = lang === 'ja' || lang === 'pt' ? check?.[`notes_${lang}`] : null;
    if (typeof translated === 'string' && translated.trim()) return translated;
    return check?.notes ?? null;
}

const isPresentPrice =(value) => typeof value === 'number' && Number.isFinite(value) && value !== 0;

// round((sandbox - real) / real * 100): positive when the tool price is higher.
// null when either price is missing (null/undefined/0) so the page shows 「—」.
export function priceDifferencePercent(sandboxPrice, realPrice) {
    if (!isPresentPrice(sandboxPrice) || !isPresentPrice(realPrice)) return null;
    return Math.round(((sandboxPrice - realPrice) / realPrice) * 100);
}
