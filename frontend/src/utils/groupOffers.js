import { getPriceExtremes, hasRealGap } from "./codeshareGap.js";

// "Same flight, different seller" is only well defined for nonstop offers. On a connection
// 'Departure Time' / 'Operating IATA' describe the LAST leg, so two unrelated itineraries
// can share that key. Offers without 'Segment Count' (older search_cache rows) are treated
// as nonstop and group as before.
function isConnecting(offer) {
    return offer["Segment Count"] > 1;
}

// Prices are only shown, compared and paired in yen. An offer in another currency (the backend
// leaves those unconverted) or without a currency is left out.
export function isJpyOffer(offer) {
    return offer["Currency"] === "JPY";
}

// Returns the groups to render, in display order. A group of 2+ offers is a codeshare group
// (CodeShareCard); a group of 1 is a FlightCard.
//   codeshare mode: connecting offers are dropped, and a single nonstop offer is kept only
//                   if 'is Codeshare' is true.
//   both mode:      each connecting offer is its own single-offer group.
// Order: codeshare groups with a real gap (largest gap first; equal gaps keep the order the
// groups first appeared in), tied codeshare groups, then single offers.
export function groupOffers(allOffers, mode) {
    const offers = allOffers.filter(isJpyOffer);
    const connecting = offers.filter(isConnecting);
    const grouped = offers.filter((offer) => !isConnecting(offer)).reduce((groups, offer) => {
        // Airports are part of the key: two airports of one city can share a departure time and
        // operating carrier. Offers cached before the airport keys existed have both as
        // undefined, so they still group on time + carrier alone.
        const key = `${offer["Departure Airport"]}_${offer["Arrival Airport"]}_${offer["Departure Time"]}_${offer["Operating IATA"]}`;
        if (!groups[key]) groups[key] = [];
        groups[key].push(offer);
        return groups;
    }, {});
    const codeshareGroups = Object.values(grouped).filter((group) => group.length > 1);
    const regularGroups = Object.values(grouped).filter((group) => group.length === 1);
    // Display order only: Array.prototype.sort is stable, so equal gaps keep their arrival order.
    const gappedCodeshareGroups = codeshareGroups
        .filter((group) => hasRealGap(group))
        .sort((a, b) => getPriceExtremes(b).priceGap - getPriceExtremes(a).priceGap);
    const zeroGapCodeshareGroups = codeshareGroups.filter((group) => !hasRealGap(group));
    const connectingGroups = mode === "codeshare" ? [] : connecting.map((offer) => [offer]);
    return [...gappedCodeshareGroups, ...zeroGapCodeshareGroups, ...regularGroups, ...connectingGroups]
        .filter((group) => !(mode === "codeshare" && group.length === 1 && !group[0]["is Codeshare"]));
}
