// Hiding connecting flights, de-duplicating single cards and capping the list. Pair detection is
// groupOffers' job and is covered in groupOffers.test.mjs; here it only has to stay untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupOffers } from './groupOffers.js';
import { dedupeSingles, splitGroups, visibleSingles, SINGLES_CAP } from './singleFlights.js';

let n = 0;
// A single JPY offer. Distinct departure times and operators keep offers from pairing by default.
function offer(overrides = {}) {
    n += 1;
    return {
        "Offer ID": `o${n}`, "Owner Airline": "Hong Kong Airlines", "Owner Airline IATA": "HX",
        "Operating IATA": "HX", "Marketing IATA": "HX", "Total Amount": 30000, "Currency": "JPY",
        "Departure Airport": "KIX", "Arrival Airport": "TPE",
        "Departure Time": `2027-02-22T${String(6 + (n % 12)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}:00`,
        "Arrival Time": "2027-02-22T20:00:00", "Segment Count": 1, "is Codeshare": false, ...overrides,
    };
}
const connecting = (overrides = {}) => offer({ "Segment Count": 2, "First Departure Time": "2027-02-22T07:00:00", ...overrides });
const ids = (offers) => offers.map((o) => o["Offer ID"]);

test('connecting offers are split off from the nonstop ones, which stay', () => {
    const nonstop = offer({ "Offer ID": "ns" });
    const conn = connecting({ "Offer ID": "cn" });
    const result = splitGroups(groupOffers([nonstop, conn], 'both'));
    assert.deepEqual(ids(result.nonstop), ['ns']);
    assert.deepEqual(ids(result.connecting), ['cn']);
});

test('hidden by default: connecting offers are not among the cards until asked for', () => {
    const parts = splitGroups(groupOffers([offer({ "Offer ID": "ns" }), connecting({ "Offer ID": "cn" })], 'both'));
    assert.deepEqual(ids(visibleSingles({ ...parts, showConnecting: false, showAll: false }).cards), ['ns']);
    assert.deepEqual(ids(visibleSingles({ ...parts, showConnecting: true, showAll: false }).cards), ['ns', 'cn']);
});

test('codeshare mode has no connecting offers to offer', () => {
    const result = splitGroups(groupOffers([connecting({ "is Codeshare": true })], 'codeshare'));
    assert.deepEqual(result.connecting, []);
});

test('dedupe: same airline, departure, arrival and stops keeps only the cheapest', () => {
    const base = { "Departure Time": "T1", "First Departure Time": "2027-02-22T09:00:00", "Arrival Time": "2027-02-22T11:00:00" };
    const kept = dedupeSingles([
        connecting({ ...base, "Offer ID": "dear", "Total Amount": 50000 }),
        connecting({ ...base, "Offer ID": "cheap", "Total Amount": 40000 }),
        connecting({ ...base, "Offer ID": "mid", "Total Amount": 45000 }),
    ]);
    assert.deepEqual(ids(kept), ['cheap']);
});

test('dedupe: a different airline, departure, arrival or stop count is a different flight', () => {
    const base = { "First Departure Time": "2027-02-22T09:00:00", "Arrival Time": "2027-02-22T11:00:00" };
    const flights = [
        connecting({ ...base, "Offer ID": "base" }),
        connecting({ ...base, "Offer ID": "airline", "Owner Airline IATA": "UO" }),
        connecting({ ...base, "Offer ID": "dep", "First Departure Time": "2027-02-22T09:30:00" }),
        connecting({ ...base, "Offer ID": "arr", "Arrival Time": "2027-02-22T11:30:00" }),
        connecting({ ...base, "Offer ID": "stops", "Segment Count": 3 }),
    ];
    assert.deepEqual(ids(dedupeSingles(flights)).sort(), ['airline', 'arr', 'base', 'dep', 'stops']);
});

test('dedupe: the departure that counts is the one displayed (first leg), not the last leg\'s', () => {
    const base = { "Owner Airline IATA": "HX", "Arrival Time": "2027-02-22T20:00:00", "Departure Time": "LAST-LEG" };
    const kept = dedupeSingles([
        connecting({ ...base, "Offer ID": "a", "First Departure Time": "2027-02-22T07:00:00", "Total Amount": 9 }),
        connecting({ ...base, "Offer ID": "b", "First Departure Time": "2027-02-22T08:00:00", "Total Amount": 9 }),
    ]);
    assert.deepEqual(ids(kept), ['a', 'b']);
});

test('dedupe: equal prices keep the first; offers without times are never merged', () => {
    const base = { "First Departure Time": "2027-02-22T09:00:00", "Arrival Time": "2027-02-22T11:00:00", "Total Amount": 100 };
    assert.deepEqual(ids(dedupeSingles([connecting({ ...base, "Offer ID": "first" }), connecting({ ...base, "Offer ID": "second" })])), ['first']);
    const bare = { "First Departure Time": undefined, "Departure Time": undefined, "Arrival Time": undefined };
    assert.deepEqual(ids(dedupeSingles([offer({ ...bare, "Offer ID": "x" }), offer({ ...bare, "Offer ID": "y" })])), ['x', 'y']);
});

test('dedupe: the cheapest card comes first, whatever order the offers arrive in', () => {
    const flights = [
        offer({ "Offer ID": "c", "Total Amount": 30000 }),
        offer({ "Offer ID": "a", "Total Amount": 10000 }),
        offer({ "Offer ID": "b", "Total Amount": 20000 }),
    ];
    assert.deepEqual(ids(dedupeSingles(flights)), ['a', 'b', 'c']);
});

test('dedupe touches single cards only: both members of a pair stay, with their duplicates', () => {
    const pairAt = { "Departure Time": "2027-02-22T10:55:00", "Arrival Time": "2027-02-22T13:10:00", "Operating IATA": "BR" };
    const offers = [
        offer({ ...pairAt, "Offer ID": "p1", "Owner Airline IATA": "BR", "Total Amount": 38000, "is Codeshare": false }),
        offer({ ...pairAt, "Offer ID": "p2", "Owner Airline IATA": "NH", "Total Amount": 200000, "is Codeshare": true }),
        offer({ ...pairAt, "Offer ID": "p3", "Owner Airline IATA": "NH", "Total Amount": 210000, "is Codeshare": true }),
        connecting({ "Offer ID": "d1" }),
    ];
    const before = groupOffers(offers, 'both');
    const result = splitGroups(before);
    // The pair group is the very group groupOffers built from all offers: three members, none dropped.
    assert.equal(result.pairs.length, 1);
    assert.deepEqual(ids(result.pairs[0]), ['p1', 'p2', 'p3']);
    assert.deepEqual(result.pairs, before.filter((group) => group.length > 1));
});

test('cap: ten cards and the rest behind the button; showAll shows everything', () => {
    assert.equal(SINGLES_CAP, 10);
    const nonstop = Array.from({ length: 13 }, (_, i) => offer({ "Offer ID": `s${i}`, "Total Amount": 1000 + i }));
    const shown = visibleSingles({ nonstop, connecting: [], showConnecting: false, showAll: false });
    assert.equal(shown.cards.length, 10);
    assert.equal(shown.hiddenCount, 3);
    assert.deepEqual(ids(shown.cards), nonstop.slice(0, 10).map((o) => o["Offer ID"]));
    const all = visibleSingles({ nonstop, connecting: [], showConnecting: false, showAll: true });
    assert.equal(all.cards.length, 13);
    assert.equal(all.hiddenCount, 0);
});

test('cap: exactly ten and fewer show no button', () => {
    for (const count of [0, 1, 9, 10]) {
        const nonstop = Array.from({ length: count }, () => offer());
        const shown = visibleSingles({ nonstop, connecting: [], showConnecting: false, showAll: false });
        assert.equal(shown.cards.length, count);
        assert.equal(shown.hiddenCount, 0, String(count));
    }
});

test('cap: once connecting flights are shown they count toward the same ten', () => {
    const nonstop = Array.from({ length: 8 }, (_, i) => offer({ "Offer ID": `n${i}` }));
    const conn = Array.from({ length: 5 }, (_, i) => connecting({ "Offer ID": `c${i}` }));
    const hidden = visibleSingles({ nonstop, connecting: conn, showConnecting: false, showAll: false });
    assert.equal(hidden.cards.length, 8);
    assert.equal(hidden.hiddenCount, 0);
    const shown = visibleSingles({ nonstop, connecting: conn, showConnecting: true, showAll: false });
    assert.deepEqual(ids(shown.cards), [...ids(nonstop), 'c0', 'c1']);
    assert.equal(shown.hiddenCount, 3);
});
