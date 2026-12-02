// The single-flight card (also used for connecting offers) shows times like the rest of the page,
// and VietJet Air has a Japanese name. Rendered with Vite's SSR loader, as the other card tests are.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { airlineDisplayName } from '../../constants/airlineNames.js';

let server;
let renderFlight;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
    const mod = await server.ssrLoadModule('/src/components/results/FlightCard.jsx');
    renderFlight = (props) => renderToStaticMarkup(createElement(mod.default, props));
});

after(async () => {
    await server.close();
});

const offer = (overrides = {}) => ({
    "Offer ID": 'x', "Owner Airline": 'VietJet Air', "Owner Airline IATA": 'VJ', "Marketing IATA": 'VJ',
    "Marketing Carrier": 'VietJet Air', "Operating IATA": 'VJ', "Operating Carrier": 'VietJet Air',
    "Total Amount": 30000, "Currency": 'JPY', "Segment Count": 1,
    "Departure Time": '2027-02-22T09:30:00', "First Departure Time": '2027-02-22T09:30:00',
    "Arrival Time": '2027-02-22T23:40:00', ...overrides,
});
const timesOf = (html) => [...html.match(/<div class="flight-card__times">(.*?)<\/div>/)[1].matchAll(/<span>([^<]*)<\/span>/g)].map((m) => m[1]);

test('same-day arrival: date and time, an arrow, then the time only', () => {
    assert.deepEqual(timesOf(renderFlight({ offer: offer() })), ['2月22日 09:30', '→', '23:40']);
});

test('next-day arrival keeps its date', () => {
    const html = renderFlight({ offer: offer({ "Arrival Time": '2027-02-23T21:50:00' }) });
    assert.deepEqual(timesOf(html), ['2月22日 09:30', '→', '2月23日 21:50']);
});

test('connecting offer: first departure to last arrival, same format', () => {
    const html = renderFlight({ offer: offer({
        "Segment Count": 2, "Departure Time": '2027-02-22T20:00:00', "First Departure Time": '2027-02-22T09:30:00',
        "Arrival Time": '2027-02-23T21:50:00',
    }) });
    assert.deepEqual(timesOf(html), ['2月22日 09:30', '→', '2月23日 21:50']);
});

test('no old-style date or seconds anywhere on the card', () => {
    const html = renderFlight({ offer: offer() });
    assert.doesNotMatch(html, /2027\/|\d{1,2}:\d{2}:\d{2}/);
});

test('VJ is shown as ベトジェットエア; W2 and unknown codes keep the data name', () => {
    assert.equal(airlineDisplayName('VJ', 'VietJet Air'), 'ベトジェットエア');
    assert.equal(airlineDisplayName('W2', 'FlexFlight'), 'FlexFlight');
    assert.equal(airlineDisplayName('ZZ', 'Duffel Airways'), 'Duffel Airways');
    assert.match(renderFlight({ offer: offer() }), /ベトジェットエア/);
});
