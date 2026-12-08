// The small caption above the 格安航空の最安 / 大手航空会社の最安 rows: it says where those prices come from, so
// it follows the same rule as the panel header and is hidden when that header is the undated one.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const data = JSON.parse(readFileSync(new URL('../../../../api/_lib/real_prices.json', import.meta.url), 'utf-8'));

let server;
let renderPanel;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
    const mod = await server.ssrLoadModule('/src/components/results/RealPricesPanel.jsx');
    renderPanel = (props) => renderToStaticMarkup(createElement(mod.default, props));
});

after(async () => {
    await server.close();
});

const CAPTION = '<p class="real-prices__caption">Skyscanner上の最安</p>';
const UNDATED = '価格は取得した時点のものです。';

const entry = (airline, flight_number, seller, price_jpy = 100, kind = 'full_service') => (
    { kind, airline, flight_number, seller, price_jpy, dep: '12:45', arr: '15:00', stops: 0 }
);
const own = entry('ANA', 'NH1', 'ANA公式サイト');
const other = entry('Peach', 'MM1', 'TeaFlight', 50, 'lcc');

const render = ({ lcc = null, full = null, pairs = [] }) => renderPanel({
    state: {
        status: 'found',
        data: {
            found: true, flight_date: '2027-02-22', captured_on: '2026-11-23', source: 'Skyscanner', entries: [],
            summary: {
                cheapest_lcc: lcc, cheapest_full_service: full,
                codeshare_pairs: pairs.map(([cheaper, pricier]) => ({ cheaper, pricier, gap_jpy: 0 })),
            },
        },
    },
    search: { origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22' },
});

test('the caption sits above the rows, which keep their labels', () => {
    const html = render({ lcc: other, full: entry('Japan Airlines', 'JL1', 'Kiwi.com', 300) });
    assert.equal(html.split(CAPTION).length - 1, 1);
    const caption = html.indexOf(CAPTION);
    const list = html.indexOf('<ul class="real-prices__lines">');
    assert.ok(caption > -1 && caption < list);
    assert.match(html, /<span class="real-prices__line-label">格安航空の最安<\/span>/);
    assert.match(html, /<span class="real-prices__line-label">大手航空会社の最安<\/span>/);
    assert.doesNotMatch(html, new RegExp(UNDATED));
});

test('one row is enough for the caption', () => {
    assert.ok(render({ lcc: other }).includes(CAPTION));
    assert.ok(render({ full: entry('Japan Airlines', 'JL1', 'Kiwi.com', 300) }).includes(CAPTION));
});

test('no rows, no caption', () => {
    assert.doesNotMatch(render({ pairs: [[other, other]] }), /real-prices__caption/);
});

test('hidden with the undated own-site header, rows still shown', () => {
    const html = render({ full: own, pairs: [[own, entry('EVA Air', 'BR1', 'EVA Air', 300)]] });
    assert.ok(html.includes(UNDATED));
    assert.doesNotMatch(html, /real-prices__caption|Skyscanner上の最安</);
    assert.match(html, /大手航空会社の最安/);
});

test('shown with the dated header, even when the row itself is the airline\'s own site', () => {
    const html = render({ lcc: other, full: own });
    assert.ok(html.includes(CAPTION));
    assert.doesNotMatch(html, new RegExp(UNDATED));
});

test('stored data: caption on both KIX-TPE records, none on NRT-BOM', () => {
    const shown = data.routes.map((route) => {
        const cheapest = (kind) => route.entries
            .filter((e) => e.kind === kind).sort((a, b) => a.price_jpy - b.price_jpy)[0] ?? null;
        const pairs = route.entries.filter((e) => e.same_flight_as)
            .map((second) => [route.entries.find((e) => e.flight_number === second.same_flight_as), second]);
        const html = render({ lcc: cheapest('lcc'), full: cheapest('full_service'), pairs });
        return [`${route.origin}-${route.destination} ${route.flight_date}`, html.includes(CAPTION)];
    });
    assert.deepEqual(shown, [['KIX-TPE 2026-12-03', true], ['KIX-TPE 2027-02-22', true], ['NRT-BOM 2027-02-22', false]]);
});
