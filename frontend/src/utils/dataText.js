// Display text that comes from the data files (GET /api/real-prices), shown in the viewer's language.
// The data keeps its own strings, and code that compares against them (the own-site check, the generic
// seller) keeps comparing the raw strings. Only what is drawn on the screen goes through here, and
// anything unknown is drawn as it is.
//
// Japanese is the data's own language: every function returns the raw string for 'ja'.

import { airlineDisplayName } from '../constants/airlineNames.js';
import { translate } from '../i18n/translate.js';

// The seller the scraper reports when it has no better name ("the cheapest booking site"). It names
// no one, so it is not shown at all, in any language.
export const GENERIC_SELLER = '最安の予約サイト';

export function isGenericSeller(seller) {
    return String(seller ?? '').trim() === GENERIC_SELLER;
}

// True when the seller is plainly the airline itself: exactly its name, alone or followed by
// 公式サイト. Anything looser (a travel arm, an abbreviation) counts as another seller. `airline` is
// the data's name for the airline, not the display name.
export function isAirlineOwnSite(seller, airline) {
    const normalise = (value) => String(value ?? '').trim().toLowerCase();
    const name = normalise(airline);
    const shop = normalise(seller);
    return name !== '' && (shop === name || shop === `${name}公式サイト`);
}

// Third-party sellers whose data string is Japanese script. Their names are brands, so the other
// languages show the brand's own Latin spelling. Every other seller (Kiwi.com, HIS, Expedia, ...) is
// shown as the data has it.
const SELLER_BRANDS = {
    'エアトリ': 'Airtrip',
    'スカイチケット': 'skyticket',
};

// The seller as drawn after a price, or null when nothing should be drawn (the generic seller).
//   - generic seller: null in every language
//   - ja: the data string, as it always was
//   - the airline's own site: "<airline> official site" / "Site oficial da <airline>"
//   - a known Japanese-script brand: its Latin spelling
//   - anything else: the data string
// `airline` is the data's airline name and `code` its IATA code (for the display name).
export function sellerLabel(seller, { airline, code, lang = 'ja' } = {}) {
    if (seller == null || isGenericSeller(seller)) return null;
    if (lang === 'ja') return seller;
    if (isAirlineOwnSite(seller, airline)) {
        return translate(lang, 'fare.ownSite', { airline: airlineDisplayName(code, airline, lang) });
    }
    return Object.hasOwn(SELLER_BRANDS, seller) ? SELLER_BRANDS[seller] : seller;
}

// The "how it was collected" text of a route's `source`, keyed on the exact data string.
const SOURCE_METHODS = {
    'スクレイパーAPI・一部手動確認': {
        en: 'scraper API, partly checked by hand',
        pt: 'API de scraper, com parte conferida manualmente',
    },
    '手動確認': {
        en: 'checked by hand',
        pt: 'conferido manualmente',
    },
};

// A string that is not in the table (a new method, a typo) is shown as written.
export function sourceMethodLabel(method, lang = 'ja') {
    if (lang === 'ja' || method == null || !Object.hasOwn(SOURCE_METHODS, method)) return method;
    return SOURCE_METHODS[method][lang] ?? method;
}

// An entry's note in the viewer's language. `note` is the Japanese original; `note_en` and `note_pt`
// are optional siblings. A missing translation falls back to the Japanese note.
export function noteForLanguage(entry, lang = 'ja') {
    const translated = lang === 'en' ? entry?.note_en : lang === 'pt' ? entry?.note_pt : null;
    return typeof translated === 'string' && translated.trim() !== '' ? translated : entry?.note ?? null;
}
