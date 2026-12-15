// What the real-price panel shows for each price basis, rendered to static HTML through Vite's SSR
// loader. The last test uses the real hand-collected data as a read-only input.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSsrServer } from '../../testing/ssrServer.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const data = JSON.parse(readFileSync(new URL('../../../../api/_lib/real_prices.json', import.meta.url), 'utf-8'));

let server;
let renderPanel;
let renderCard;

before(async () => {
    server = await createSsrServer();
    const load = async (path) => {
        const mod = await server.ssrLoadModule(path);
        return (props) => renderToStaticMarkup(createElement(mod.default, props));
    };
    renderPanel = await load('/src/components/results/RealPricesPanel.jsx');
    renderCard = await load('/src/components/results/CodeShareCard.jsx');
});

after(async () => {
    await server.close();
});

const NOTE = '表示価格はSkyscannerで見つかった販売サイトの価格です。公式サイトでは価格が異なる場合があります。';
const count = (html, text) => html.split(text).length - 1;
const plain = (html) => html.replace(/<[^>]*>/g, '').replaceAll('￥', '¥');
const boxes = (html) => html.split('<li class="pair-summary__fare">').slice(1).map((part) => plain(part.split('</li>')[0]));
const headline = (html) => plain(/<p class="pair-summary__headline[^"]*">(.*?)<\/p>/.exec(html)[1]);
const barLabel = (html) => /class="gap-bar" role="img" aria-label="([^"]*)"/.exec(html)?.[1].replaceAll('￥', '¥');

const side = (airline, flight_number, price_jpy, seller, site = null) => (
    { airline, flight_number, price_jpy, seller, airline_site_price_jpy: site }
);
const render = (cheaper, pricier) => renderPanel({
    state: {
        status: 'found',
        data: {
            found: true, flight_date: '2027-02-22', captured_on: '2026-11-23', source: 'Skyscanner',
            // Only what the buttons need: each flight's marketing code.
            entries: [cheaper, pricier].map(({ flight_number }) => (
                { flight_number, marketing_code: flight_number.slice(0, 2), dep: '12:45', arr: '15:00', stops: 0 }
            )),
            summary: {
                codeshare_pairs: [{ cheaper, pricier, gap_jpy: pricier.price_jpy - cheaper.price_jpy }],
            },
        },
    },
    search: { origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22' },
});

const officialPair = () => render(
    side('China Airlines', 'CI157', 39509, 'Kiwi.com', 39510),
    side('Japan Airlines', 'JL5103', 101590, 'TeaFlight', 103230),
);
const sellerPair = () => render(
    side('EVA Air', 'BR131', 40688, 'Flightnetwork'),
    side('ANA', 'NH5811', 196807, 'Kiwi.com', 206510),
);

test('official basis: headline, boxes and GapBar all use the official prices', () => {
    const html = officialPair();
    assert.equal(headline(html), '¥63,720 安い');
    const [cheaper, pricier] = boxes(html);
    assert.match(cheaper, /CI157安い公式サイトの価格Skyscanner上の最安: ¥39,509\(Kiwi\.com\)¥39,510/);
    assert.match(pricier, /JL5103公式サイトの価格Skyscanner上の最安: ¥101,590\(TeaFlight\)¥103,230/);
    assert.equal(barLabel(html), 'CI157 ¥39,510、JL5103 ¥103,230、差額 ¥63,720');
});

test('official basis: the Skyscanner line in each name cell, above the price and button; no note', () => {
    const html = officialPair();
    const [cheaper, pricier] = boxes(html);
    assert.match(cheaper, /Skyscanner上の最安: ¥39,509\(Kiwi\.com\)¥39,510[^¥]*公式サイトで探す ↗$/);
    assert.match(pricier, /Skyscanner上の最安: ¥101,590\(TeaFlight\)¥103,230[^¥]*公式サイトで探す ↗$/);
    assert.equal(count(html, NOTE), 0);
    for (const box of [cheaper, pricier]) assert.doesNotMatch(box, /での価格|公式サイトの価格: /);
});

test('official basis: no Skyscanner line where the seller price equals the official price', () => {
    const html = render(
        side('Air India', 'AI8001', 216870, 'Air India公式サイト', 216870),
        side('ANA', 'NH829', 299970, 'ANA公式サイト', 299970),
    );
    assert.equal(headline(html), '¥83,100 安い');
    assert.doesNotMatch(html, /Skyscanner上の最安/);
    assert.equal(count(html, NOTE), 0);
});

test('seller basis: headline, boxes and GapBar all use the seller prices', () => {
    const html = sellerPair();
    assert.equal(headline(html), '¥156,119 安い');
    const [cheaper, pricier] = boxes(html);
    assert.match(cheaper, /BR131安いFlightnetworkでの価格¥40,688/);
    assert.match(pricier, /NH5811Kiwi\.comでの価格公式サイトの価格: ¥206,510¥196,807/);
    assert.equal(barLabel(html), 'BR131 ¥40,688、NH5811 ¥196,807、差額 ¥156,119');
});

test('seller basis: the site price only where stored and different; one note under the boxes', () => {
    const html = sellerPair();
    const [cheaper, pricier] = boxes(html);
    assert.doesNotMatch(cheaper, /公式サイトの価格/);
    assert.match(pricier, /公式サイトの価格: ¥206,510¥196,807/);
    assert.doesNotMatch(html, /Skyscanner上の最安/);
    assert.equal(count(html, NOTE), 1);
    const at = html.indexOf(NOTE);
    assert.ok(at > html.indexOf('</ul>', html.indexOf('class="pair-summary__fares"')));
    assert.ok(at < html.indexOf('class="pair-summary__memo"'));
});

test('seller basis: no note when both shown prices come from the airlines\' own sites', () => {
    const html = render(side('ANA', 'NH1', 100, 'ANA公式サイト'), side('EVA Air', 'BR1', 300, 'EVA Air'));
    assert.equal(count(html, NOTE), 0);
    for (const box of boxes(html)) assert.match(box, /公式サイトの価格¥(100|300)/);
});

test('order flips when official prices rank the other way: the 安い tag follows the shown price', () => {
    const html = render(side('A', 'AA1', 100, 'HIS', 500), side('B', 'BB1', 200, 'HIS', 400));
    const [cheaper, pricier] = boxes(html);
    assert.match(cheaper, /BB1安い公式サイトの価格Skyscanner上の最安: ¥200\(HIS\)¥400/);
    assert.match(pricier, /AA1公式サイトの価格Skyscanner上の最安: ¥100\(HIS\)¥500/);
    assert.equal(headline(html), '¥100 安い');
    assert.equal(barLabel(html), 'BB1 ¥400、AA1 ¥500、差額 ¥100');
});

test('equal official prices: tie wording and no bar, although seller prices differ', () => {
    const html = render(side('A', 'AA1', 100, 'HIS', 500), side('B', 'BB1', 200, 'HIS', 500));
    assert.equal(headline(html), 'どちらも同じ価格です');
    assert.doesNotMatch(html, /pair-summary__tag|gap-bar/);
});

test('panel Skyscanner link: reworded, one per panel', () => {
    const html = officialPair();
    assert.equal(count(html, 'Skyscannerで販売サイトを比べる ↗'), 1);
    assert.equal(count(html, 'skyscanner.jp'), 1);
    assert.doesNotMatch(html, /安い売り場を探す/);
});

test('Duffel card: no seller line, Skyscanner line or note', () => {
    const offer = (iata, airline, price) => ({
        "Offer ID": iata, "Owner Airline": airline, "Owner Airline IATA": iata, "Total Amount": price,
        "Operating IATA": "CI", "Operating Carrier": "China Airlines", "Segment Count": 1,
    });
    const html = renderCard({ offers: [offer('CI', 'China Airlines', 39509), offer('JL', 'Japan Airlines', 101590)] });
    assert.doesNotMatch(html, /での価格|公式サイトの価格|Skyscanner上の最安/);
    assert.equal(count(html, NOTE), 0);
});

test('stored data: every pair\'s headline and GapBar agree, on the expected basis', () => {
    const expected = {
        'BR131-NH5811@2026-12-03': ['seller', 154899],
        'BR177-NH5833@2026-12-03': ['seller', 222588],
        'CI157-JL5103@2027-02-22': ['official', 64970],
        'BR131-NH5811@2027-02-22': ['official', 165550],
        'CI153-JL5105@2027-02-22': ['official', 64970],
        'BR177-NH5833@2027-02-22': ['official', 165550],
        'BR129-NH5827@2027-02-22': ['official', 165550],
        'CI173-JL5107@2027-02-22': ['official', 39770],
        'AI8001-NH829@2027-02-22': ['official', 82950],
    };
    let seen = 0;
    for (const route of data.routes) {
        for (const second of route.entries.filter((entry) => entry.same_flight_as)) {
            const first = route.entries.find((entry) => entry.flight_number === second.same_flight_as);
            const key = `${first.flight_number}-${second.flight_number}@${route.flight_date}`;
            const [basis, gap] = expected[key];
            const [low, high] = [first, second].sort((a, b) => a.price_jpy - b.price_jpy);
            const html = render(low, high);
            const yen = `¥${gap.toLocaleString('ja-JP')}`;
            assert.equal(headline(html), `${yen} 安い`, key);
            assert.ok(barLabel(html).endsWith(`差額 ${yen}`), key);
            assert.equal(count(html, NOTE), basis === 'seller' ? 1 : 0, key);
            seen += 1;
        }
    }
    assert.equal(seen, Object.keys(expected).length);
});
