// The flight detail view and the booking demo as URL search params. Pure, no React.
//   flight=<key>        the card whose detail view is open
//   step=booking-demo   the demo confirmation screen for that flight
//   fare=<flight code>  the fare chosen for it
import { getPriceExtremes } from './codeshareGap.js';
import { duffelFare, duffelFlight, realPairView } from './pairSummary.js';
import { displayDeparture } from './flightDetails.js';
import { pairOperatingCode } from './airlineTrust.js';
import { formatMonthDayIn } from './localeDates.js';

export const FLIGHT_PARAM = 'flight';
export const STEP_PARAM = 'step';
export const FARE_PARAM = 'fare';
export const BOOKING_STEP = 'booking-demo';

function changed(searchParams, change) {
    const next = new URLSearchParams(searchParams);
    change(next);
    return next;
}

export const openFlight = (searchParams, key) => changed(searchParams, (next) => {
    next.set(FLIGHT_PARAM, key);
    next.delete(STEP_PARAM);
    next.delete(FARE_PARAM);
});

export const startBooking = (searchParams, key, fare) => changed(searchParams, (next) => {
    next.set(FLIGHT_PARAM, key);
    next.set(STEP_PARAM, BOOKING_STEP);
    next.set(FARE_PARAM, fare);
});

export const leaveBooking = (searchParams) => changed(searchParams, (next) => {
    next.delete(STEP_PARAM);
    next.delete(FARE_PARAM);
});

export const closeFlight = (searchParams) => changed(searchParams, (next) => {
    next.delete(FLIGHT_PARAM);
    next.delete(STEP_PARAM);
    next.delete(FARE_PARAM);
});

// The search alone, as a string: the offers are fetched again only when this changes.
export const searchKeyOf = (searchParams) => closeFlight(searchParams).toString();

// Keys are built from flight facts, never "Offer ID": Duffel gives new IDs on every fresh fetch.
const digits = (isoTime) => String(isoTime ?? '').replace(/\D/g, '').slice(0, 12);

// The same four facts groupOffers pairs on.
export function pairFlightKey(offers) {
    const [offer] = offers;
    return ['d', offer["Departure Airport"], offer["Arrival Airport"], digits(offer["Departure Time"]), offer["Operating IATA"]].join('-');
}

// The facts singleFlights.js tells single cards apart by. An older cache row lacking one of them
// falls back to its Offer ID.
export function singleFlightKey(offer) {
    const airline = offer["Owner Airline IATA"] ?? offer["Owner Airline"];
    const departure = digits(displayDeparture(offer));
    const arrival = digits(offer["Arrival Time"]);
    if (!airline || !departure || !arrival) return `s-${offer["Offer ID"]}`;
    return ['s', airline, departure, arrival, offer["Segment Count"] ?? 1].join('-');
}

export function realPairFlightKey({ cheaper, pricier }) {
    return ['r', cheaper.flight_number ?? cheaper.airline, pricier.flight_number ?? pricier.airline].join('-');
}

// What names one fare of a flight in the URL: its flight code, else the airline's.
export const fareId = (fare) => fare.flightNumber ?? fare.airlineCode ?? fare.airline;

// The fare the URL names, or null (no such flight, no fare named, or an unknown one).
export function bookedFare(selected, searchParams) {
    const id = searchParams.get(FARE_PARAM);
    return selected?.fares.find((fare) => fareId(fare) === id) ?? null;
}

// The flight a key names, looked up in the results (`groups` from groupOffers) or the real-price
// pairs (`realData`, the /api/real-prices body), with the fares its card shows:
//   { source: 'duffel' | 'real', flight, operator: { name, code } | null, fares, checkedOn? }
// Null when the key is not in them (another day's link, or the prices are still loading).
export function findSelectedFlight(key, { groups, realData, search, trust, lang = 'ja' }) {
    if (!key) return null;
    for (const group of groups) {
        const isPair = group.length > 1;
        if ((isPair ? pairFlightKey(group) : singleFlightKey(group[0])) !== key) continue;
        const { cheapestOffer, mostExpensiveOffer } = getPriceExtremes(group);
        const shown = isPair ? [cheapestOffer, mostExpensiveOffer] : group;
        const [offer] = shown;
        const connecting = offer["Segment Count"] > 1;
        const flight = duffelFlight(offer, lang);
        return {
            source: 'duffel',
            // 'Arrival Airport' is the first leg's: a connection ends at the searched destination.
            flight: connecting ? { ...flight, destination: search?.destination ?? null } : flight,
            // The operating keys describe the last leg only, so a connection names no operator.
            operator: !connecting && offer["Operating Carrier"]
                ? { name: offer["Operating Carrier"], code: offer["Operating IATA"] }
                : null,
            fares: shown.map(duffelFare),
        };
    }
    const pair = realData?.summary?.codeshare_pairs?.find((each) => realPairFlightKey(each) === key);
    if (!pair) return null;
    const view = realPairView({
        pair,
        entries: realData.entries,
        search,
        date: realData.flight_date,
        operatingCode: pairOperatingCode(pair, realData.entries),
        trust,
        lang,
    });
    return {
        source: 'real',
        flight: view.flight,
        operator: view.operatorName ? { name: view.operatorName, code: view.operatorCode } : null,
        fares: view.fares,
        basis: view.basis,
        checkedOn: formatMonthDayIn(realData.captured_on, lang) ?? realData.captured_on,
    };
}
