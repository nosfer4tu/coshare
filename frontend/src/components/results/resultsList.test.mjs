// The results list as rendered markup (Vite's SSR loader, no DOM): connecting flights hidden behind
// a button, the toggle's two labels, de-duplicated single cards and the ten-card cap.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let server;
let renderList;
let groupOffers;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
    const list = await server.ssrLoadModule('/src/components/results/ResultsList.jsx');
    ({ groupOffers } = await server.ssrLoadModule('/src/utils/groupOffers.js'));
    renderList = (offers, props = {}, mode = 'both') => renderToStaticMarkup(
        createElement(list.default, { groups: groupOffers(offers, mode), trust: {}, ...props }),
    );
});

after(async () => {
    await server.close();
});

const count = (html, pattern) => (html.match(pattern) ?? []).length;
const cards = (html) => count(html, /class="flight-card"/g);
const pairCards = (html) => count(html, /class="codeshare-card"/g);

let n = 0;
function offer(overrides = {}) {
    n += 1;
    const minute = String(n % 60).padStart(2, '0');
    return {
        "Offer ID": `o${n}`, "Owner Airline": "Hong Kong Airlines", "Owner Airline IATA": "HX",
        "Marketing Carrier": "Hong Kong Airlines", "Marketing IATA": "HX", "Operating Carrier": "Hong Kong Airlines",
        "Operating IATA": "HX", "Total Amount": 30000 + n, "Currency": "JPY",
        "Departure Airport": "KIX", "Arrival Airport": "TPE",
        "Departure Time": `2027-02-22T09:${minute}:00`, "First Departure Time": `2027-02-22T09:${minute}:00`,
        "Arrival Time": "2027-02-22T20:00:00", "Segment Count": 1, "is Codeshare": false, ...overrides,
    };
}
// Connecting flights that differ in their first departure, so none is a duplicate of another.
let minute = 0;
const connecting = (overrides = {}) => {
    minute += 1;
    return offer({
        "Segment Count": 2, "First Departure Time": `2027-02-22T07:${String(minute).padStart(2, '0')}:00`, ...overrides,
    });
};
const pair = (at) => [
    offer({ "Departure Time": at, "Operating IATA": "BR", "Owner Airline": "EVA Air", "Owner Airline IATA": "BR", "Total Amount": 38000 }),
    offer({ "Departure Time": at, "Operating IATA": "BR", "Owner Airline": "All Nippon Airways", "Owner Airline IATA": "NH", "Total Amount": 200000, "is Codeshare": true }),
];

test('connecting flights are hidden by default; the line under the list offers them with their count', () => {
    const html = renderList([...pair('2027-02-22T10:55:00'), offer({ "Offer ID": "ns" }), connecting(), connecting(), connecting()]);
    assert.equal(pairCards(html), 1);
    assert.equal(cards(html), 1);
    assert.doesNotMatch(html, /乗り継ぎ1回/);
    assert.match(html, />乗り継ぎ便も見る\(3件\)</);
    assert.match(html, /aria-expanded="false"/);
    assert.doesNotMatch(html, /乗り継ぎ便をかくす/);
});

test('the count in the label is the count after de-duplication', () => {
    const same = { "First Departure Time": "2027-02-22T07:00:00", "Arrival Time": "2027-02-22T19:00:00" };
    const html = renderList([
        connecting({ ...same, "Total Amount": 50000 }), connecting({ ...same, "Total Amount": 40000 }), connecting({ ...same, "Total Amount": 45000 }),
        connecting(),
    ]);
    assert.match(html, />乗り継ぎ便も見る\(2件\)</);
});

test('pressed: connecting cards appear and the label becomes 乗り継ぎ便をかくす', () => {
    const offers = [offer(), connecting(), connecting()];
    const html = renderList(offers, { initialShowConnecting: true });
    assert.equal(cards(html), 3);
    assert.equal(count(html, /乗り継ぎ1回/g), 2);
    assert.match(html, />乗り継ぎ便をかくす</);
    assert.match(html, /aria-expanded="true"/);
    assert.doesNotMatch(html, /乗り継ぎ便も見る/);
});

test('nonstop singles and pairs are never hidden by the connecting toggle', () => {
    const offers = [...pair('2027-02-22T10:55:00'), offer(), offer(), connecting()];
    for (const open of [false, true]) {
        const html = renderList(offers, { initialShowConnecting: open });
        assert.equal(pairCards(html), 1, String(open));
        assert.equal(count(html, /class="flight-card"/g), open ? 3 : 2, String(open));
    }
});

test('no connecting offers: no toggle line at all', () => {
    const html = renderList([offer(), offer()]);
    assert.doesNotMatch(html, /乗り継ぎ便|results-page__connecting/);
    assert.equal(cards(html), 2);
});

test('codeshare mode drops connecting offers, so it has no toggle either', () => {
    const html = renderList([...pair('2027-02-22T10:55:00'), connecting({ "is Codeshare": true })], {}, 'codeshare');
    assert.equal(pairCards(html), 1);
    assert.doesNotMatch(html, /乗り継ぎ便/);
});

test('duplicate single cards collapse to the cheapest one', () => {
    // Only connecting offers can be duplicate singles: identical nonstop offers share a pairing key
    // and form a same-owner group, which groupOffers builds and CodeShareCard leaves out.
    const same = { "First Departure Time": "2027-02-22T08:00:00", "Arrival Time": "2027-02-22T10:00:00" };
    const html = renderList([
        connecting({ ...same, "Total Amount": 61111 }), connecting({ ...same, "Total Amount": 55555 }), connecting({ ...same, "Total Amount": 58888 }),
    ], { initialShowConnecting: true });
    assert.equal(cards(html), 1);
    assert.match(html, /55,555/);
    assert.doesNotMatch(html, /61,111|58,888/);
});

test('cap: ten single cards and さらに{n}件を見る; the button is gone once everything is shown', () => {
    const offers = Array.from({ length: 13 }, () => offer());
    const html = renderList(offers);
    assert.equal(cards(html), 10);
    assert.match(html, />さらに3件を見る</);
    const all = renderList(offers, { initialShowAll: true });
    assert.equal(cards(all), 13);
    assert.doesNotMatch(all, /さらに\d+件を見る/);
});

test('cap: ten or fewer singles show no button', () => {
    const html = renderList(Array.from({ length: 10 }, () => offer()));
    assert.equal(cards(html), 10);
    assert.doesNotMatch(html, /さらに/);
});

test('cap: pairs do not count toward the ten', () => {
    const offers = [...pair('2027-02-22T10:55:00'), ...pair('2027-02-22T11:55:00'), ...Array.from({ length: 11 }, () => offer())];
    const html = renderList(offers);
    assert.equal(pairCards(html), 2);
    assert.equal(cards(html), 10);
    assert.match(html, />さらに1件を見る</);
});

test('singles are listed cheapest first', () => {
    const html = renderList([offer({ "Total Amount": 90000 }), offer({ "Total Amount": 20000 }), offer({ "Total Amount": 50000 })]);
    const prices = [...html.matchAll(/class="flight-card__price">[^\d]*([\d,]+)</g)].map((m) => m[1]);
    assert.deepEqual(prices, ['20,000', '50,000', '90,000']);
});
