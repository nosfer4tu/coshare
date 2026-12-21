// Pure helpers for PairSummary, the shared view of one flight sold as two fares. No React, no DOM.
// They adapt both sources (Duffel offers and the hand-collected real prices) to one shape and
// omit whatever is unknown.
import airlineBookingUrls from '../constants/airlineBookingUrls.js';
import airportNames, { airportNamesByLanguage } from '../constants/airportNames.js';
import { formatFullDateIn, formatMonthDayIn, formatMonthDayWeekday } from './localeDates.js';
import { translate } from '../i18n/translate.js';
import { connectionLabel, displayDeparture } from './flightDetails.js';
import { offerFlightNumber } from './gapBars.js';
import { findTrustEntry } from './airlineTrust.js';
import { isAirlineOwnSite, sellerLabel } from './dataText.js';

// The own-site check lives with the other data-string helpers (dataText.js); it is exported from here as before.
export { isAirlineOwnSite };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
// Duffel times are local airport times such as "2027-02-22T12:45:00".
const LOCAL_DATE_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/;
const DAY_MS = 24 * 60 * 60 * 1000;

// A YYYY-MM-DD string as a Date built from its own parts, so no time zone can shift the day.
// Null for anything else, including dates that do not exist.
function localDate(isoDate) {
    const match = ISO_DATE.exec(isoDate ?? '');
    if (!match) return null;
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(year, month - 1, day);
    return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

// "2月22日"
export function formatMonthDay(isoDate) {
    const date = localDate(isoDate);
    return date ? `${date.getMonth() + 1}月${date.getDate()}日` : null;
}

// ja "2月22日(月)"  en "Mon, Feb 22"  pt "seg., 22 de fev."
export function formatDateWithWeekday(isoDate, lang = 'ja') {
    return formatMonthDayWeekday(isoDate, lang);
}

// ja "大阪(KIX)"  en and pt "Osaka (KIX)". A code without a name in that language is shown alone.
export function airportLabel(code, lang = 'ja') {
    if (lang === 'ja') return Object.hasOwn(airportNames, code) ? `${airportNames[code]}(${code})` : code;
    const names = airportNamesByLanguage[lang];
    return names && Object.hasOwn(names, code) ? `${names[code]} (${code})` : code;
}

// "(翌日)" / "(+1 day)" / "(+1 dia)" when the arrival is the next day, the date after that, '' on the same day.
export function arrivalMarker({ date, arrivalDate }, lang = 'ja') {
    const from = localDate(date);
    const to = localDate(arrivalDate);
    if (!from || !to) return '';
    const days = Math.round((to - from) / DAY_MS);
    if (days === 0) return '';
    return days === 1 ? translate(lang, 'flight.nextDay') : `(${formatMonthDayIn(arrivalDate, lang)})`;
}

// The display separator: a non-breaking space before the dot keeps "・" at the end of a line
// instead of the start of the next one. Only for text shown on screen, never for copied text.
// This is the ja value of the summary.separator key; en and pt use the same space and a "·".
export const SEPARATOR = '\u00A0・ ';

// "2月22日(月) ・ 大阪(KIX) → 台北(TPE) ・ 12:45 → 15:00 ・ 直行" (U+00A0 before each "・")
export function contextLine(flight, lang = 'ja') {
    const { origin, destination, departure, arrival, stops } = flight;
    const route = origin && destination ? `${airportLabel(origin, lang)} → ${airportLabel(destination, lang)}` : null;
    let times = null;
    if (departure && arrival) times = `${departure} → ${arrival}${arrivalMarker(flight, lang)}`;
    else if (departure) times = translate(lang, 'memo.departs', { time: departure });
    else if (arrival) times = `${arrival}着${arrivalMarker(flight, lang)}`;
    return [formatDateWithWeekday(flight.date, lang), route, times, stops]
        .filter(Boolean).join(translate(lang, 'summary.separator')) || null;
}

// What to type into an official site: { text } to show and { copyText } for the clipboard.
// copyText uses plain spaces only (U+0020), never the display text's non-breaking space.
// Airports stay as codes. Null when nothing is known.
// The shown text follows the language (date, the word for departure); the copied text is the ISO date,
// airport codes, time and flight numbers only, so it reads the same in every language.
export function searchMemo({ date, origin, destination, departure }, flightNumbers, lang = 'ja') {
    const route = origin && destination ? `${origin}→${destination}` : null;
    const numbers = flightNumbers.filter(Boolean).join(' / ') || null;
    const fullDate = formatFullDateIn(date, lang);
    const shown = [fullDate, route, departure ? translate(lang, 'memo.departs', { time: departure }) : null, numbers].filter(Boolean);
    if (shown.length === 0) return null;
    return {
        text: translate(lang, 'memo.text', { info: shown.join(translate(lang, 'summary.separator')) }),
        copyText: [fullDate ? date : null, route, departure, numbers].filter(Boolean).join(' '),
    };
}

export function clipboardAvailable(nav = globalThis.navigator) {
    return typeof nav?.clipboard?.writeText === 'function';
}

// True when the text reached the clipboard. Never throws.
export async function copyToClipboard(text, nav = globalThis.navigator) {
    try {
        await nav.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}

export const COPIED_LABEL_MS = 2000;

// The copy button's confirmation. copy(text) copies, then calls show(true) and, COPIED_LABEL_MS
// later, show(false); copying again restarts the wait. A failed copy shows nothing and returns
// false. cancel() drops a pending reset. Never throws.
export function createCopyConfirmation({
    show, nav = globalThis.navigator, setTimer = setTimeout, clearTimer = clearTimeout,
}) {
    let timer = null;
    return {
        async copy(text) {
            if (!(await copyToClipboard(text, nav))) return false;
            clearTimer(timer);
            show(true);
            timer = setTimer(() => {
                timer = null;
                show(false);
            }, COPIED_LABEL_MS);
            return true;
        },
        cancel() {
            clearTimer(timer);
            timer = null;
        },
    };
}

// The airline's official site from the hand-verified map, or null.
export function officialSiteUrl(code) {
    return code && Object.hasOwn(airlineBookingUrls, code) ? airlineBookingUrls[code] : null;
}

// The shared flight facts of a Duffel pair, read from one of its offers.
export function duffelFlight(offer, lang = 'ja') {
    const departs = LOCAL_DATE_TIME.exec(displayDeparture(offer) ?? '');
    const arrives = LOCAL_DATE_TIME.exec(offer["Arrival Time"] ?? '');
    return {
        date: departs?.[1] ?? null,
        origin: offer["Departure Airport"] ?? null,
        destination: offer["Arrival Airport"] ?? null,
        departure: departs?.[2] ?? null,
        arrival: arrives?.[2] ?? null,
        arrivalDate: arrives?.[1] ?? null,
        // Rows without 'Segment Count' may be connections, so they are not called nonstop.
        stops: connectionLabel(offer, lang) ?? (offer["Segment Count"] === 1 ? translate(lang, 'flight.nonstop') : null),
    };
}

// One Duffel offer as a fare box.
export function duffelFare(offer) {
    return {
        airline: offer["Owner Airline"],
        airlineCode: offer["Owner Airline IATA"] ?? null,
        flightNumber: offerFlightNumber(offer),
        price: offer["Total Amount"],
        officialUrl: officialSiteUrl(offer["Owner Airline IATA"]),
    };
}

// The one price basis of a real-price pair; the headline, fare boxes and GapBar all read it from
// here. 'official' when both sides have a stored official-site price, else 'seller'; never mixed.
// Returns { basis, fares, gap, showSellerNote, ownSiteSellersOnly }, fares being
// [cheaper, pricier] on that basis.
//   priceSource: the line under the price; null when the seller is the generic one, which is never named.
//   siteLabel: how the stored official-site price is named, with its check date when it has one.
//   sellerPrice: official basis only, the seller's price where it differs.
//   sitePrice: seller basis only, the stored official-site price where it differs.
//   showSellerNote: true unless both shown prices are official-site prices.
//   ownSiteSellersOnly: both stored sellers are the airlines' own sites, whatever the basis.
export function pairPricing(sides, lang = 'ja') {
    const basis = sides.every((side) => side.airline_site_price_jpy != null) ? 'official' : 'seller';
    const priced = sides.map((side) => {
        const site = side.airline_site_price_jpy ?? null;
        const price = basis === 'official' ? site : side.price_jpy;
        const isOfficial = basis === 'official' || isAirlineOwnSite(side.seller, side.airline);
        const differs = (other) => (other !== null && other !== price ? other : null);
        // The date belongs to the stored official-site price only, never to a seller's price.
        const checked = formatMonthDayIn(side.airline_site_checked_on, lang);
        const siteLabel = checked
            ? translate(lang, 'fare.siteLabelChecked', { date: checked })
            : translate(lang, 'fare.siteLabel');
        // The generic seller is not named: with no seller to show, the line is left out.
        const shownSeller = sellerLabel(side.seller, { airline: side.airline, code: side.airlineCode, lang });
        let priceSource = shownSeller === null ? null : translate(lang, 'fare.sellerPrice', { seller: shownSeller });
        if (basis === 'official') priceSource = siteLabel;
        else if (isOfficial) priceSource = translate(lang, 'fare.siteLabel');
        return {
            isOfficial,
            fare: {
                airline: side.airline,
                airlineCode: side.airlineCode ?? null,
                flightNumber: side.flight_number ?? null,
                officialUrl: side.officialUrl ?? null,
                price,
                priceSource,
                siteLabel,
                seller: side.seller,
                sellerPrice: basis === 'official' ? differs(side.price_jpy) : null,
                sitePrice: basis === 'seller' ? differs(site) : null,
            },
        };
    });
    // Stable: equal prices keep the order they came in.
    const fares = priced.map(({ fare }) => fare).sort((a, b) => a.price - b.price);
    return {
        basis,
        fares,
        gap: fares[1].price - fares[0].price,
        showSellerNote: !priced.every(({ isOfficial }) => isOfficial),
        ownSiteSellersOnly: sides.every((side) => isAirlineOwnSite(side.seller, side.airline)),
    };
}

// True when every seller price the panel shows in its pairs and 最安 rows comes from the airline's
// own site: each pair view's two sellers, and each row's. The full price table is not looked at.
// False when there is neither a pair nor a row.
export function allOwnSiteSellers(pairViews, cheapestEntries) {
    const rows = cheapestEntries.filter(Boolean);
    return pairViews.length + rows.length > 0
        && pairViews.every((view) => view.ownSiteSellersOnly)
        && rows.every((entry) => isAirlineOwnSite(entry.seller, entry.airline));
}

// One real-price pair ({ cheaper, pricier }, ranked by seller price) with the facts its sides do
// not carry, looked up in `entries` by flight number: pairPricing's result plus
// { flight, operatorName, operatorCode }. `operatingCode` is the pair's operating carrier (pairOperatingCode);
// the operator is never taken from a marketing guess.
export function realPairView({ pair, entries, search, date, operatingCode, trust, lang = 'ja' }) {
    const sides = [pair.cheaper, pair.pricier];
    const records = sides.map((side) => (
        side.flight_number
            ? (entries ?? []).find((entry) => entry.flight_number === side.flight_number)
            : undefined
    ));
    const [first, second] = records;
    const known = first ?? second;
    const departureDate = date ?? search?.departureDate ?? null;
    const operatorSide = operatingCode
        ? records.findIndex((record) => record?.marketing_code === operatingCode)
        : -1;
    return {
        flight: {
            date: departureDate,
            origin: search?.origin ?? null,
            destination: search?.destination ?? null,
            departure: known?.dep ?? null,
            arrival: known?.arr ?? null,
            // The data records only whether the arrival is on the next day.
            arrivalDate: known?.arr_next_day ? nextDay(departureDate) : departureDate,
            stops: records.every((record) => record?.stops === 0) ? translate(lang, 'flight.nonstop') : null,
        },
        ...pairPricing(sides.map((side, index) => ({
            ...side,
            airlineCode: records[index]?.marketing_code,
            officialUrl: officialSiteUrl(records[index]?.marketing_code),
        })), lang),
        operatorCode: operatingCode ?? null,
        operatorName: sides[operatorSide]?.airline
            ?? (operatingCode ? findTrustEntry(trust, operatingCode)?.name_en ?? null : null),
    };
}

function nextDay(isoDate) {
    const date = localDate(isoDate);
    if (!date) return null;
    date.setDate(date.getDate() + 1);
    const pad = (value) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
