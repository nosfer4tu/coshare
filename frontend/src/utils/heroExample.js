// The price-gap example of the top page and the About page: one real pair, chosen from the
// hand-collected real prices. Pure, no React. Nothing here holds a price.
import { pairOperatingCode } from './airlineTrust.js';
import { realPairView } from './pairSummary.js';
import { formatYen } from './realPrices.js';
import { formatLongDate, formatMonthDayIn } from './localeDates.js';
import { airportName } from '../constants/airportNames.js';
import { airlineDisplayName } from '../constants/airlineNames.js';

const isFare = (fare) => Boolean(fare.flightNumber) && Number.isFinite(fare.price) && fare.price > 0;

// The later of two YYYY-MM-DD dates; null when either is missing.
function laterDate(a, b) {
    if (!a || !b) return null;
    return a >= b ? a : b;
}

// The pair with the largest gap on the OFFICIAL price basis (both fares have a stored official-site
// price), from the state useRealPrices returns. A pair priced by a seller is never used, whatever its
// gap. Also needs both flight numbers and a known operating carrier. Null when nothing qualifies,
// and while loading or after a failure. Ties keep the first pair.
//   { origin, destination, date, operatorCode, operatorName, cheaper, pricier, gap, checkedOn }
// where cheaper and pricier are { airline, airlineCode, flightNumber, price } and checkedOn is the later
// of the two airline_site_checked_on dates (null unless both pair sides have one).
export function pickGapExample(state, search) {
    if (state?.status !== 'found') return null;
    const { data } = state;
    const pairs = Array.isArray(data?.summary?.codeshare_pairs) ? data.summary.codeshare_pairs : [];

    let best = null;
    for (const pair of pairs) {
        const view = realPairView({
            pair,
            entries: data.entries,
            search,
            date: data.flight_date,
            operatingCode: pairOperatingCode(pair, data.entries),
        });
        const usable = view.basis === 'official' && view.operatorName && view.gap > 0 && view.fares.every(isFare);
        if (!usable || (best && view.gap <= best.gap)) continue;
        const [cheaper, pricier] = view.fares;
        best = {
            origin: search?.origin ?? null,
            destination: search?.destination ?? null,
            date: data.flight_date ?? null,
            operatorCode: view.operatorCode,
            operatorName: view.operatorName,
            cheaper: { airline: cheaper.airline, airlineCode: cheaper.airlineCode, flightNumber: cheaper.flightNumber, price: cheaper.price },
            pricier: { airline: pricier.airline, airlineCode: pricier.airlineCode, flightNumber: pricier.flightNumber, price: pricier.price },
            gap: view.gap,
            checkedOn: laterDate(pair.cheaper.airline_site_checked_on, pair.pricier.airline_site_checked_on),
        };
    }
    return best;
}

// How long the top page waits for the real-prices request before it shows the fallback headline.
export const HERO_PENDING_MS = 1500;

// What the hero shows. status is the useRealPrices state's status; example is pickGapExample's result;
// timedOut is true once HERO_PENDING_MS has passed.
//   'example'  an example is available (also when it arrives after the time-out)
//   'pending'  the request is still running and has not timed out: an empty reserved block
//   'fallback' the request failed, answered without a usable pair, or took too long
export function heroPhase(status, example, timedOut) {
    if (example) return 'example';
    if (status === 'loading' && !timedOut) return 'pending';
    return 'fallback';
}

// The values the hero and example texts take, in one language. Prices go through formatYen; the
// airlines are Japanese names in ja and the data's English name otherwise. checkedOn is null when
// the example has no check date.
export function exampleParams(example, lang) {
    return {
        gap: formatYen(example.gap),
        route: `${airportName(example.origin, lang)} → ${airportName(example.destination, lang)}`,
        date: formatLongDate(example.date, lang),
        operator: airlineDisplayName(example.operatorCode, example.operatorName, lang),
        flightA: example.cheaper.flightNumber,
        priceA: formatYen(example.cheaper.price),
        airlineB: airlineDisplayName(example.pricier.airlineCode, example.pricier.airline, lang),
        flightB: example.pricier.flightNumber,
        priceB: formatYen(example.pricier.price),
        checkedOn: example.checkedOn ? formatMonthDayIn(example.checkedOn, lang) : null,
    };
}

// The text cut after each "、", so the headline may break there (the caller puts a <wbr> between).
export function splitAfterComma(text) {
    return text.split(/(?<=、)/);
}

// "/results?origin=KIX&…": the address the results page's own search writes (same keys, same order).
export function resultsUrl({ origin, destination, departureDate, passengers, cabinClass, mode }) {
    const params = new URLSearchParams({
        origin,
        destination,
        departureDate,
        passengers: passengers.join(','),
        cabinClass,
        mode,
    });
    return `/results?${params}`;
}
