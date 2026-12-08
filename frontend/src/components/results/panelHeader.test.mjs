// The real-price panel's header line. It names Skyscanner and a date unless every seller price shown
// in the pairs and the 最安 rows is the airline's own site. Rendered to static HTML through Vite's SSR
// loader; the last test uses the real hand-collected data as a read-only input.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSsrServer } from '../../testing/ssrServer.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const data = JSON.parse(readFileSync(new URL('../../../../api/_lib/real_prices.json', import.meta.url), 'utf-8'));

let server;
let renderPanel;

before(async () => {
    server = await createSsrServer();
    const mod = await server.ssrLoadModule('/src/components/results/RealPricesPanel.jsx');
    renderPanel = (props) => renderToStaticMarkup(createElement(mod.default, props));
});

after(async () => {
    await server.close();
});

const DATED = 'Skyscannerの価格は<span>11月23日</span>の確認です。現在の価格とは異なる場合があります。';
const UNDATED = '価格は取得した時点のものです。現在の価格とは異なる場合があります。';
const intro = (html) => /<p class="real-prices__intro">(.*?)<\/p>/.exec(html)[1];

const entry = (airline, flight_number, seller, price_jpy = 100, kind = 'full_service') => (
    { kind, airline, flight_number, seller, price_jpy, dep: '12:45', arr: '15:00', stops: 0 }
);
const own = entry('ANA', 'NH1', 'ANA公式サイト');
const own2 = entry('EVA Air', 'BR1', 'EVA Air', 300);
const other = entry('Peach', 'MM1', 'TeaFlight', 50, 'lcc');

const render = ({ lcc = null, full = null, pairs = [], entries = [], summary } = {}) => renderPanel({
    state: {
        status: 'found',
        data: {
            found: true, flight_date: '2027-02-22', captured_on: '2026-11-23', source: 'Skyscanner', entries,
            summary: summary === undefined
                ? {
                    cheapest_lcc: lcc, cheapest_full_service: full,
                    codeshare_pairs: pairs.map(([cheaper, pricier]) => ({ cheaper, pricier, gap_jpy: 0 })),
                }
                : summary,
        },
    },
    search: { origin: 'NRT', destination: 'BOM', departureDate: '2027-02-22' },
});

test('every shown seller is the airline itself: no date and no Skyscanner in the header', () => {
    const html = render({ full: own, pairs: [[own, own2]] });
    assert.equal(intro(html), UNDATED);
    assert.match(html, /<p class="real-prices__source">出典: Skyscannerで見つけた公式サイトの価格\(直行便のみ\)<\/p>/);
});

test('heading: 公式サイトの価格 when every shown seller is the airline itself, else Skyscanner', () => {
    const heading = (html) => /<h2[^>]*>(.*?)<\/h2>/.exec(html)[1];
    assert.equal(heading(render({ full: own, pairs: [[own, own2]] })), '公式サイトの価格');
    assert.equal(heading(render({ lcc: other, full: own, pairs: [[own, own2]] })), 'Skyscannerで見つけた価格');
});

test('own sites with only 最安 rows, or only pairs: the undated header', () => {
    assert.equal(intro(render({ full: own })), UNDATED);
    assert.equal(intro(render({ pairs: [[own, own2]] })), UNDATED);
});

test('a 最安 row from another seller: the dated header, although every pair is own-site', () => {
    assert.equal(intro(render({ lcc: other, full: own, pairs: [[own, own2]] })), DATED);
});

test('one pair side from another seller: the dated header, although every 最安 row is own-site', () => {
    const mixed = entry('Japan Airlines', 'JL1', 'TeaFlight', 400);
    assert.equal(intro(render({ full: own, pairs: [[own, own2], [own, mixed]] })), DATED);
});

test('nothing to judge (no pairs and no 最安 rows): the dated header', () => {
    assert.equal(intro(render()), DATED);
    assert.equal(intro(render({ summary: null })), DATED);
});

test('stored data: only NRT-BOM gets the undated header', () => {
    const headers = data.routes.map((route) => {
        const cheapest = (kind) => route.entries
            .filter((e) => e.kind === kind).sort((a, b) => a.price_jpy - b.price_jpy)[0] ?? null;
        const pairs = route.entries.filter((e) => e.same_flight_as)
            .map((second) => [route.entries.find((e) => e.flight_number === second.same_flight_as), second]);
        const html = render({
            lcc: cheapest('lcc'), full: cheapest('full_service'), pairs, entries: route.entries,
        });
        return [`${route.origin}-${route.destination} ${route.flight_date}`, intro(html) === UNDATED];
    });
    assert.deepEqual(headers, [
        ['KIX-TPE 2026-12-03', false], ['KIX-TPE 2027-02-22', false], ['NRT-BOM 2027-02-22', true],
    ]);
});
