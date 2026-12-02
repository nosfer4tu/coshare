import { formatMonthDayTime } from './formatDate.js';

// Expandable details are shown for direct offers only. "Segment Count" is absent on
// search_cache rows written before it existed, so those offers (and connecting ones)
// simply get no toggle.
export function hasDetails(offer) {
    return offer["Segment Count"] === 1;
}

// Duffel flight numbers are bare, zero-padded strings ("0829"). Shown as the carrier code and the
// number with no space and no padding ("NH829", "AI8001"), then the carrier name when given.
// Returns null when the number is absent so the row is omitted.
export function formatFlightNumber(iata, number, name) {
    if (!number) return null;
    const bare = String(number).replace(/^0+(?=\d)/, '');
    const designator = iata ? `${iata}${bare}` : bare;
    return name ? `${designator}（${name}）` : designator;
}

// "KIX 2月22日 11:15"; either half may be missing.
export function formatPoint(airport, isoTime) {
    return [airport, formatMonthDayTime(isoTime)].filter(Boolean).join(' ') || null;
}

// The departure to SHOW. "Departure Time" holds the last leg's departure on a connection, so
// it is only the fallback (older search_cache rows have no "First Departure Time"). Never use
// this for grouping/pairing or verified-check matching; those keep "Departure Time".
export function displayDeparture(offer) {
    return offer["First Departure Time"] ?? offer["Departure Time"];
}

// "乗り継ぎ1回" for a 2-segment offer; null for direct offers and for older cache rows
// without "Segment Count". When set, the last leg's operator does not describe the trip.
export function connectionLabel(offer) {
    const count = offer["Segment Count"];
    return count > 1 ? `乗り継ぎ${count - 1}回` : null;
}

// The airline text for a connecting offer: the display carrier (first leg) by name only.
// "Operating Carrier" / "Marketing Carrier" are last-leg keys on a connection, so no operator
// clause is built from them. Null when the offer is not a connection.
export function connectionAirline(offer) {
    return connectionLabel(offer) ? offer["Owner Airline"] : null;
}

// The コードシェア便 badge reads "is Marketing Codeshare", a last-leg key, so it is only
// meaningful for direct offers (and older cache rows without "Segment Count").
export function showCodeshareBadge(offer) {
    return !connectionLabel(offer) && Boolean(offer["is Marketing Codeshare"]);
}
