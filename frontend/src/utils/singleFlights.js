// What the results list shows of the single-flight cards. Pure, no React. It works on the groups
// groupOffers returns, so pair detection has already used ALL offers; nothing here changes it.
//   - connecting offers ('Segment Count' > 1) are kept apart and hidden until asked for;
//   - single cards that are the same flight sold at different prices collapse to the cheapest;
//   - the shown single cards are capped, the rest behind a "more" button.
import { displayDeparture } from './flightDetails.js';

export const SINGLES_CAP = 10;

const isConnecting = (offer) => offer["Segment Count"] > 1;

// Same airline code (the display carrier), departure, arrival and stop count. An offer that lacks
// one of them has no key of its own to match on, so it is never merged with another.
function dedupeKey(offer) {
    const airline = offer["Owner Airline IATA"] ?? offer["Owner Airline"];
    const departure = displayDeparture(offer);
    const arrival = offer["Arrival Time"];
    if (!airline || !departure || !arrival) return `offer:${offer["Offer ID"]}`;
    return [airline, departure, arrival, offer["Segment Count"] ?? 1].join("|");
}

// The cheapest offer per key (the first one when prices tie), cheapest card first. The sort is
// stable, so equal prices keep the order they arrived in.
export function dedupeSingles(offers) {
    const cheapest = new Map();
    for (const offer of offers) {
        const key = dedupeKey(offer);
        const current = cheapest.get(key);
        if (!current || Number(offer["Total Amount"]) < Number(current["Total Amount"])) cheapest.set(key, offer);
    }
    return [...cheapest.values()].sort((a, b) => Number(a["Total Amount"]) - Number(b["Total Amount"]));
}

// groupOffers' result split into { pairs, nonstop, connecting }: pairs are the groups of 2+ offers,
// untouched and in their order; nonstop and connecting are lists of single offers, de-duplicated.
export function splitGroups(groups) {
    const pairs = groups.filter((group) => group.length > 1);
    const singles = dedupeSingles(groups.filter((group) => group.length === 1).map((group) => group[0]));
    return {
        pairs,
        nonstop: singles.filter((offer) => !isConnecting(offer)),
        connecting: singles.filter(isConnecting),
    };
}

// The single cards to render: the nonstop ones, then the connecting ones once they are asked for,
// cut at `cap` unless showAll. hiddenCount is how many the "more" button would reveal.
export function visibleSingles({ nonstop, connecting, showConnecting, showAll, cap = SINGLES_CAP }) {
    const singles = showConnecting ? [...nonstop, ...connecting] : nonstop;
    if (showAll || singles.length <= cap) return { cards: singles, hiddenCount: 0 };
    return { cards: singles.slice(0, cap), hiddenCount: singles.length - cap };
}
