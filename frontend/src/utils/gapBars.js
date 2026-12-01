// Pure helpers for the price-gap bar graph (GapBar). No React, no DOM.

const round1 = (value) => Math.round(value * 10) / 10;

function isPrice(value) {
    return Number.isFinite(value) && value > 0;
}

// Both bars share one scale: the pricier fare is 100%. Returns null when there is nothing to draw
// (a price is missing or not positive, or there is no gap). Numeric strings are accepted because
// Duffel sends JPY amounts as strings.
export function computeGapBars(cheaperPrice, pricierPrice) {
    const cheaper = Number(cheaperPrice);
    const pricier = Number(pricierPrice);
    if (!isPrice(cheaper) || !isPrice(pricier) || cheaper >= pricier) return null;
    const cheaperPct = round1((cheaper / pricier) * 100);
    return { cheaperPct, gapPct: round1(100 - cheaperPct), gap: pricier - cheaper };
}

// "BR177" for a Duffel offer: the display carrier's code and flight number (both from the first
// segment), without Duffel's leading zeros. Null on older cache rows, which lack the number.
export function offerFlightNumber(offer) {
    const code = offer["Owner Airline IATA"];
    const number = offer["Marketing Flight Number"];
    if (!code || !number) return null;
    return `${code}${String(number).replace(/^0+(?=\d)/, '')}`;
}

// The offer's flight number, or the airline name when there is none.
export function offerFareLabel(offer) {
    return offerFlightNumber(offer) ?? offer["Owner Airline"];
}
