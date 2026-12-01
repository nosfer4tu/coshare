// Renders the gap bar, and the two places that use it, to static HTML through Vite's SSR loader
// (no DOM, no extra dependency).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let server;
let renderBar;
let renderPanel;
let renderCard;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
    const bar = await server.ssrLoadModule('/src/components/common/GapBar.jsx');
    const panel = await server.ssrLoadModule('/src/components/results/RealPricesPanel.jsx');
    const card = await server.ssrLoadModule('/src/components/results/CodeShareCard.jsx');
    renderBar = (props) => renderToStaticMarkup(createElement(bar.default, props));
    renderPanel = (props) => renderToStaticMarkup(createElement(panel.default, props));
    renderCard = (props) => renderToStaticMarkup(createElement(card.default, props));
});

after(async () => {
    await server.close();
});

const ciJl = { cheaperLabel: 'CI157', cheaperPrice: 39509, pricierLabel: 'JL5103', pricierPrice: 101590 };
const count = (html, pattern) => (html.match(pattern) ?? []).length;

test('two rows on one scale, with labels, prices and the labelled gap', () => {
    const html = renderBar(ciJl);
    assert.equal(count(html, /class="gap-bar__track[ "]/g), 2);
    assert.equal(count(html, /width:38\.9%/g), 2); // the cheaper bar and the neutral part below it
    assert.match(html, />CI157</);
    assert.match(html, />JL5103</);
    assert.match(html, />(￥|¥)39,509</);
    assert.match(html, />(￥|¥)101,590</);
    assert.match(html, />差額 (￥|¥)62,081</);
});

test('accessible as one image with a full text alternative', () => {
    const html = renderBar(ciJl);
    assert.match(html, /role="img"/);
    assert.match(html, /aria-label="CI157 (￥|¥)39,509、JL5103 (￥|¥)101,590、差額 (￥|¥)62,081"/);
});

test('a wide gap segment holds its label; a narrow one puts it after the bar', () => {
    const wide = renderBar(ciJl);
    assert.match(wide, /gap-bar__gap-label--inside/);
    assert.doesNotMatch(wide, /gap-bar__gap-label--after/);
    const narrow = renderBar({ ...ciJl, cheaperPrice: 95000 });
    assert.match(narrow, /gap-bar__gap-label--after/);
    assert.doesNotMatch(narrow, /gap-bar__gap-label--inside/);
    assert.equal(count(narrow, />差額 (￥|¥)6,590</g), 1);
});

test('a gap that rounds to 0% still draws its segment and says the exact amount', () => {
    const html = renderBar({ ...ciJl, cheaperPrice: 99999, pricierPrice: 100000 });
    assert.match(html, /gap-bar__seg--gap/);
    assert.match(html, />差額 (￥|¥)1</);
});

test('no gap or no usable price: renders nothing', () => {
    assert.equal(renderBar({ ...ciJl, cheaperPrice: 101590 }), '');
    assert.equal(renderBar({ ...ciJl, cheaperPrice: undefined }), '');
    assert.equal(renderBar({ ...ciJl, pricierPrice: 0 }), '');
});

const side = (airline, flight_number, price_jpy) => ({ airline, flight_number, price_jpy, seller: 'Kiwi.com' });
const panelState = (pairs) => ({
    state: {
        status: 'found',
        data: {
            found: true, flight_date: '2027-02-22', captured_on: '2026-11-23', source: 'Skyscanner', entries: [],
            summary: { cheapest_lcc: null, cheapest_full_service: null, codeshare_pairs: pairs },
        },
    },
    search: { origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22' },
});

test('real-price panel: one bar under each pair, in the given order', () => {
    const html = renderPanel(panelState([
        { cheaper: side('EVA Air', 'BR131', 40688), pricier: side('ANA', 'NH5811', 196807), gap_jpy: 156119 },
        { cheaper: side('China Airlines', 'CI157', 39509), pricier: side('Japan Airlines', 'JL5103', 101590), gap_jpy: 62081 },
    ]));
    assert.equal(count(html, /role="img"/g), 2);
    const first = html.indexOf('aria-label="BR131');
    const second = html.indexOf('aria-label="CI157');
    assert.ok(first > -1 && second > first);
});

test('real-price panel: a pair without a gap gets no bar; a missing flight number falls back to the airline', () => {
    const tied = renderPanel(panelState([
        { cheaper: side('EVA Air', 'BR131', 40688), pricier: side('ANA', 'NH5811', 40688), gap_jpy: 0 },
    ]));
    assert.doesNotMatch(tied, /role="img"/);
    const noNumber = renderPanel(panelState([
        { cheaper: side('EVA Air', undefined, 40000), pricier: side('ANA', 'NH5811', 50000), gap_jpy: 10000 },
    ]));
    assert.match(noNumber, /aria-label="EVA Air (￥|¥)40,000、/);
});

const offer = (id, iata, airline, number, price) => ({
    "Offer ID": id, "Owner Airline": airline, "Owner Airline IATA": iata, "Marketing IATA": iata,
    "Marketing Carrier": airline, "Marketing Flight Number": number, "Operating IATA": "CI",
    "Operating Carrier": "China Airlines", "Total Amount": price, "Currency": "JPY", "Segment Count": 1,
    "Departure Time": "2027-02-22T12:45:00", "First Departure Time": "2027-02-22T12:45:00",
    "Arrival Time": "2027-02-22T15:00:00",
});

test('codeshare card with a gap: the bar uses each seller\'s cheapest fare, like the card', () => {
    const html = renderCard({ offers: [
        offer('ci-high', 'CI', 'China Airlines', '0157', 60000),
        offer('ci', 'CI', 'China Airlines', '0157', 39509),
        offer('jl', 'JL', 'Japan Airlines', '5103', 101590),
    ] });
    assert.equal(count(html, /role="img"/g), 1);
    assert.match(html, /aria-label="CI157 (￥|¥)39,509、JL5103 (￥|¥)101,590、差額 (￥|¥)62,081"/);
    assert.match(html, /class="pair-summary__headline"><span class="mono">(￥|¥)62,081<\/span> 安い</); // the headline says the gap
});

test('codeshare card with tied prices: no bar', () => {
    const html = renderCard({ offers: [
        offer('ci', 'CI', 'China Airlines', '0157', 39509),
        offer('jl', 'JL', 'Japan Airlines', '5103', 39509),
    ] });
    assert.match(html, /コードシェア間の価格差はありません/);
    assert.doesNotMatch(html, /role="img"|gap-bar/);
});
