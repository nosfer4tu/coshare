// Where the airline trust block appears: Duffel cards and the real-price panel. Rendered to static
// HTML through Vite's SSR loader; the real hand-collected files are used as read-only inputs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const trust = JSON.parse(readFileSync(new URL('../../../../api/_lib/airline_trust.json', import.meta.url), 'utf-8'));

let server;
let renderCard;
let renderFlight;
let renderPanel;
let renderStatusScreen;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
    const card = await server.ssrLoadModule('/src/components/results/CodeShareCard.jsx');
    const flight = await server.ssrLoadModule('/src/components/results/FlightCard.jsx');
    const panel = await server.ssrLoadModule('/src/components/results/RealPricesPanel.jsx');
    const screen = await server.ssrLoadModule('/src/components/results/ResultsStatusScreen.jsx');
    // Native import: the same instance Vite's SSR loader externalizes for the components.
    const { MemoryRouter } = await import('react-router-dom');
    renderCard = (props) => renderToStaticMarkup(createElement(card.default, props));
    renderFlight = (props) => renderToStaticMarkup(createElement(flight.default, props));
    renderPanel = (props) => renderToStaticMarkup(createElement(panel.default, props));
    renderStatusScreen = (realPrices) => renderToStaticMarkup(
        createElement(MemoryRouter, null, createElement(screen.default, { realPrices })));
});

after(async () => {
    await server.close();
});

const count = (html, pattern) => (html.match(pattern) ?? []).length;
const blocks = (html) => count(html, /class="trust-block"/g);
const names = (html) => [...html.matchAll(/class="trust-block__name">([^<]*)</g)].map((m) => m[1]);

const offer = (id, marketing, airline, price, overrides = {}) => ({
    "Offer ID": id, "Owner Airline": airline, "Owner Airline IATA": marketing, "Marketing IATA": marketing,
    "Marketing Carrier": airline, "Operating IATA": "CI", "Operating Carrier": "China Airlines",
    "Total Amount": price, "Currency": "JPY", "Segment Count": 1,
    "Departure Time": "2027-02-22T12:45:00", "First Departure Time": "2027-02-22T12:45:00",
    "Arrival Time": "2027-02-22T15:00:00", ...overrides,
});
const ci = offer('ci', 'CI', 'China Airlines', 39509);
const jl = offer('jl', 'JL', 'Japan Airlines', 101590);

test('same-flight group: one block for the operating carrier, below the fare boxes, without the old same-aircraft line', () => {
    const html = renderCard({ offers: [ci, jl, offer('jl2', 'JL', 'Japan Airlines', 120000)], trust });
    assert.equal(blocks(html), 1);
    assert.deepEqual(names(html), ['China Airlines']);
    assert.equal(count(html, /どちらも同じ飛行機です/g), 0);
    assert.equal(count(html, /どちらもChina Airlinesの便です/g), 1);
    const fares = html.indexOf('class="pair-summary__fares"');
    const block = html.indexOf('class="trust-block"');
    assert.ok(fares > -1 && fares < block);
    assert.ok(block < html.indexOf('class="pair-summary__more"'));
    // The operator's facts, never the other seller's (JL is oneworld, CI is SkyTeam).
    assert.match(html, /スカイチーム/);
    assert.doesNotMatch(html, /ワンワールド|japan-airlines/);
});

test('group card without trust data or with an unknown operator: no block, card unchanged', () => {
    const plain = renderCard({ offers: [ci, jl] });
    assert.equal(blocks(plain), 0);
    assert.doesNotMatch(plain, /どちらも同じ飛行機/);
    const unknown = [ci, jl].map((o) => ({ ...o, "Operating IATA": "XX" }));
    assert.equal(renderCard({ offers: unknown, trust }), renderCard({ offers: unknown }));
});

test('single nonstop offer: one block for its operating carrier, without the same-aircraft line', () => {
    const html = renderFlight({
        offer: offer('nh', 'NH', 'ANA', 50000, { "Operating IATA": "BR", "Operating Carrier": "EVA Air" }), trust,
    });
    assert.equal(blocks(html), 1);
    assert.deepEqual(names(html), ['EVA Air']);
    assert.doesNotMatch(html, /どちらも同じ飛行機|all-nippon-airways/);
});

test('connecting offer: no block', () => {
    const html = renderFlight({ offer: offer('c', 'CI', 'China Airlines', 30000, { "Segment Count": 2 }), trust });
    assert.match(html, /乗り継ぎ1回/);
    assert.equal(blocks(html), 0);
});

const entry = (airline, flight_number, price_jpy, extra = {}) => ({
    kind: 'full_service', airline, flight_number, dep: '12:45', arr: '15:00', stops: 0, price_jpy,
    seller: 'Kiwi.com', marketing_code: flight_number.slice(0, 2), ...extra,
});
const br131 = entry('EVA Air', 'BR131', 40688);
const nh5811 = entry('ANA', 'NH5811', 196807, { operating_code: 'BR', same_flight_as: 'BR131' });
const ci157 = entry('China Airlines', 'CI157', 39509);
const jl5103 = entry('Japan Airlines', 'JL5103', 101590, { operating_code: 'CI', same_flight_as: 'CI157' });
const mm23 = entry('Peach', 'MM23', 21250, { kind: 'lcc' });
const asPair = (cheaper, pricier) => ({ cheaper, pricier, gap_jpy: pricier.price_jpy - cheaper.price_jpy });

const found = ({ entries, lcc = null, full = null, pairs = [] }) => ({
    state: {
        status: 'found',
        data: {
            found: true, flight_date: '2027-02-22', captured_on: '2026-11-23', source: 'Skyscanner', entries,
            summary: { cheapest_lcc: lcc, cheapest_full_service: full, codeshare_pairs: pairs },
        },
    },
    search: { origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22' },
});

test('panel: one block per pair, for the operating carrier', () => {
    const html = renderPanel({
        ...found({ entries: [ci157, br131, jl5103, nh5811], pairs: [asPair(br131, nh5811), asPair(ci157, jl5103)] }),
        trust,
    });
    assert.equal(blocks(html), 2);
    assert.deepEqual(names(html), ['EVA Air', 'China Airlines']);
    assert.doesNotMatch(html, /all-nippon-airways|japan-airlines/);
});

test('panel: a cheapest line whose flight is in a pair is not given a second block', () => {
    const html = renderPanel({
        ...found({ entries: [ci157, jl5103], full: ci157, pairs: [asPair(ci157, jl5103)] }), trust,
    });
    assert.equal(blocks(html), 1);
    assert.ok(html.indexOf('class="trust-block"') > html.indexOf('real-prices__pair-list'));
});

test('panel: a cheapest line with its own operating_code outside any pair gets a block', () => {
    const lcc = { ...mm23, operating_code: 'MM' };
    const html = renderPanel({ ...found({ entries: [lcc], lcc }), trust });
    assert.equal(blocks(html), 1);
    assert.deepEqual(names(html), ['Peach']);
});

test('panel: cheapest lines with only a marketing code get no block', () => {
    const html = renderPanel({ ...found({ entries: [mm23, ci157], lcc: mm23, full: ci157 }), trust });
    assert.equal(blocks(html), 0);
});

test('panel: no trust data, no block', () => {
    const props = found({ entries: [br131, nh5811], pairs: [asPair(br131, nh5811)] });
    assert.equal(blocks(renderPanel(props)), 0);
    assert.equal(blocks(renderPanel({ ...props, trust: {} })), 0);
});

test('empty and error screens pass the trust data to the panel', () => {
    const props = found({ entries: [br131, nh5811], pairs: [asPair(br131, nh5811)] });
    assert.equal(blocks(renderStatusScreen({ ...props, trust })), 1);
});
