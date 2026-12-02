// Amounts are compared as numbers, and only offers priced in JPY are shown or paired.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getPriceExtremes, hasRealGap } from './codeshareGap.js';
import { groupOffers, isJpyOffer } from './groupOffers.js';

let server;
let renderFlight;
let renderCard;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
    const load = async (path) => {
        const mod = await server.ssrLoadModule(path);
        return (props) => renderToStaticMarkup(createElement(mod.default, props));
    };
    renderFlight = await load('/src/components/results/FlightCard.jsx');
    renderCard = await load('/src/components/results/CodeShareCard.jsx');
});

after(async () => {
    await server.close();
});

const offer = (id, airline, iata, amount, overrides = {}) => ({
    "Offer ID": id, "Owner Airline": airline, "Owner Airline IATA": iata, "Marketing IATA": iata,
    "Marketing Carrier": airline, "Operating IATA": "BR", "Operating Carrier": "EVA Air",
    "Total Amount": amount, "Currency": "JPY", "Segment Count": 1, "is Codeshare": true,
    "Departure Airport": "KIX", "Arrival Airport": "TPE",
    "Departure Time": "2027-02-22T12:55:00", "First Departure Time": "2027-02-22T12:55:00",
    "Arrival Time": "2027-02-22T15:05:00", ...overrides,
});

test('amounts compare as numbers: "9000" is cheaper than "10000"', () => {
    const { cheapestOffer, mostExpensiveOffer, priceGap } = getPriceExtremes([
        offer('a', 'EVA Air', 'BR', '10000'), offer('b', 'EVA Air', 'BR', '9000'), offer('c', 'ANA', 'NH', '95000'),
    ]);
    assert.equal(cheapestOffer["Offer ID"], 'b'); // the cheaper of one seller's two fares
    assert.equal(mostExpensiveOffer["Offer ID"], 'c');
    assert.equal(priceGap, 86000);
    assert.equal(typeof priceGap, 'number');
});

test('amounts compare as numbers across sellers and mixed types', () => {
    const { cheapestOffer, priceGap } = getPriceExtremes([
        offer('a', 'EVA Air', 'BR', '10000'), offer('b', 'ANA', 'NH', 9000),
    ]);
    assert.equal(cheapestOffer["Offer ID"], 'b');
    assert.equal(priceGap, 1000);
    assert.equal(hasRealGap([offer('a', 'EVA Air', 'BR', '10000.00'), offer('b', 'ANA', 'NH', 10000)]), false);
});

test('only JPY offers count: a missing or other currency is not JPY', () => {
    assert.equal(isJpyOffer(offer('a', 'EVA Air', 'BR', 100)), true);
    for (const currency of ['EUR', 'GBP', 'USD', '', null, undefined]) {
        assert.equal(isJpyOffer(offer('a', 'EVA Air', 'BR', 100, { "Currency": currency })), false, String(currency));
    }
});

test('an offer in another currency is hidden and takes no part in pairing', () => {
    const jpy = offer('a', 'EVA Air', 'BR', 40000);
    const nh = offer('b', 'ANA', 'NH', 190000);
    const eur = offer('c', 'Starlux Airlines', 'JX', 90, { "Currency": 'EUR' });
    for (const mode of ['codeshare', 'both']) {
        const shown = groupOffers([jpy, eur, nh], mode).flat().map((o) => o["Offer ID"]);
        assert.deepEqual(shown.sort(), ['a', 'b'], mode);
    }
    // The pair is the two JPY offers; the EUR offer neither joins it nor changes its gap.
    const [pair, ...rest] = groupOffers([jpy, eur, nh], 'codeshare');
    assert.equal(rest.length, 0);
    assert.deepEqual(pair.map((o) => o["Offer ID"]).sort(), ['a', 'b']);
    assert.equal(getPriceExtremes(pair).priceGap, 150000);
});

test('a group left with one offer after the filter is not a pair', () => {
    const jpy = offer('a', 'EVA Air', 'BR', 40000);
    const eur = offer('c', 'ANA', 'NH', 90, { "Currency": 'EUR' });
    assert.deepEqual(groupOffers([jpy, eur], 'both').map((g) => g.length), [1]);
    assert.deepEqual(groupOffers([eur], 'both'), []);
});

test('single-flight card: a numeric string is formatted like a number', () => {
    for (const amount of ['39509', '39509.00', 39509]) {
        const html = renderFlight({ offer: offer('a', 'China Airlines', 'CI', amount) });
        assert.match(html, /<p class="flight-card__price">¥39,509<\/p>/, String(amount));
    }
    assert.match(renderFlight({ offer: offer('a', 'China Airlines', 'CI', '1234567') }), />¥1,234,567</);
});

test('pair card: numeric strings give the right headline gap and fare boxes', () => {
    const html = renderCard({ offers: [offer('a', 'EVA Air', 'BR', '10000'), offer('b', 'ANA', 'NH', '9500000')] });
    assert.match(html, /<span class="mono">¥9,490,000<\/span> 安い/);
    assert.match(html, />¥10,000</);
    assert.match(html, />¥9,500,000</);
});
