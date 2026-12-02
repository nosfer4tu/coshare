// The check date of an official-site price: shown only where that price is shown, and only when the
// entry has one. The last test uses the real hand-collected data as a read-only input.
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

const plain = (html) => html.replace(/<[^>]*>/g, '').replaceAll('￥', '¥');
const boxes = (html) => html.split('<li class="pair-summary__fare">').slice(1).map((part) => plain(part.split('</li>')[0]));
const headline = (html) => plain(/<p class="pair-summary__headline[^"]*">(.*?)<\/p>/.exec(html)[1]);

const side = (airline, flight_number, price_jpy, seller, site = null, checkedOn = undefined) => ({
    airline, flight_number, price_jpy, seller, airline_site_price_jpy: site,
    ...(checkedOn === undefined ? {} : { airline_site_checked_on: checkedOn }),
});
const render = (cheaper, pricier, entries = []) => renderPanel({
    state: {
        status: 'found',
        data: {
            found: true, flight_date: '2027-02-22', captured_on: '2026-11-23', source: 'Skyscanner', entries,
            summary: { codeshare_pairs: [{ cheaper, pricier, gap_jpy: pricier.price_jpy - cheaper.price_jpy }] },
        },
    },
    search: { origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22' },
});

test('official basis: each main price names its own check date', () => {
    const [cheaper, pricier] = boxes(render(
        side('A', 'AA1', 100, 'HIS', 110, '2026-12-01'),
        side('B', 'BB1', 200, 'HIS', 210, '2026-11-30'),
    ));
    assert.match(cheaper, /公式サイトの価格\(12月1日確認\)Skyscanner上の最安: ¥100\(HIS\)¥110/);
    assert.match(pricier, /公式サイトの価格\(11月30日確認\)Skyscanner上の最安: ¥200\(HIS\)¥210/);
});

test('official basis: no date where the entry has none, even beside a fare that has one', () => {
    const [cheaper, pricier] = boxes(render(
        side('A', 'AA1', 100, 'HIS', 110, '2026-12-01'),
        side('B', 'BB1', 200, 'HIS', 210),
    ));
    assert.match(cheaper, /公式サイトの価格\(12月1日確認\)/);
    assert.match(pricier, /公式サイトの価格Skyscanner上の最安: ¥200\(HIS\)¥210/);
    assert.doesNotMatch(pricier, /\d月\d+日確認/);
});

test('seller basis: the small official-price line carries the date', () => {
    const html = render(side('A', 'AA1', 100, 'HIS'), side('B', 'BB1', 300, 'HIS', 310, '2026-12-01'));
    const [cheaper, pricier] = boxes(html);
    assert.match(pricier, /公式サイトの価格\(12月1日確認\): ¥310/);
    assert.match(pricier, /HISでの価格公式サイトの価格\(12月1日確認\): ¥310¥300/);
    assert.doesNotMatch(cheaper, /\d月\d+日確認/);
});

test('seller basis: the small line without a check date reads as before', () => {
    const html = render(side('A', 'AA1', 100, 'HIS'), side('B', 'BB1', 300, 'HIS', 310));
    assert.match(boxes(html)[1], /公式サイトの価格: ¥310/);
    assert.doesNotMatch(html, /\d月\d+日確認/);
});

test('a seller price never takes the official price\'s check date', () => {
    // Own-site seller on the seller basis: the shown price is the seller price, and the equal
    // official price gets no line of its own.
    const html = render(side('ANA', 'NH1', 100, 'ANA公式サイト', 100, '2026-12-01'), side('B', 'BB1', 300, 'HIS'));
    assert.doesNotMatch(html, /\d月\d+日確認/);
});

test('the route-level header dates the Skyscanner prices by captured_on, not by a per-price date', () => {
    const html = render(side('A', 'AA1', 100, 'HIS', 110, '2026-12-01'), side('B', 'BB1', 200, 'HIS', 210));
    assert.match(html, /Skyscannerの価格は<span class="mono">2026-11-23<\/span>の確認です。現在の価格とは異なる場合があります。/);
});

test('stored data: BR131/NH5811 is on the official basis with a gap of 155,410, both dated', () => {
    const route = data.routes.find((r) => r.origin === 'KIX' && r.flight_date === '2027-02-22');
    const [br, nh] = ['BR131', 'NH5811'].map((n) => route.entries.find((entry) => entry.flight_number === n));
    const html = render(br, nh, route.entries);
    assert.equal(headline(html), '¥155,410 安い');
    const [cheaper, pricier] = boxes(html);
    assert.match(cheaper, /BR131安い公式サイトの価格\(12月1日確認\)Skyscanner上の最安: ¥40,688\(Flightnetwork\)¥51,100/);
    assert.match(pricier, /NH5811公式サイトの価格\(12月1日確認\)Skyscanner上の最安: ¥196,807\(Kiwi\.com\)¥206,510/);
    assert.match(plain(html), /差額 ¥155,410/);
    assert.doesNotMatch(html, /表示価格はSkyscannerで見つかった/);
});

test('くわしく見る: the check date is named as the Skyscanner price date, on either basis', () => {
    const official = render(side('A', 'AA1', 100, 'HIS', 110), side('B', 'BB1', 200, 'HIS', 210));
    const seller = render(side('A', 'AA1', 100, 'HIS'), side('B', 'BB1', 200, 'HIS'));
    for (const html of [official, seller]) {
        const more = html.split('<details class="pair-summary__more"')[1].split('</details>')[0];
        assert.match(more, /class="pair-summary__note">Skyscannerの価格の確認日 <span class="mono">2026-11-23<\/span><\/p>/);
        assert.doesNotMatch(more, /手動で確認した/);
    }
    // No date wording is added for official prices that have none.
    assert.doesNotMatch(official, /\d月\d+日確認/);
});

test('panel header: dates the Skyscanner prices; the 出典 line is unchanged', () => {
    const html = render(side('A', 'AA1', 100, 'HIS'), side('B', 'BB1', 200, 'HIS'));
    assert.match(html, /<p class="real-prices__intro">Skyscannerの価格は<span class="mono">2026-11-23<\/span>の確認です。現在の価格とは異なる場合があります。<\/p>/);
    assert.match(html, /<p class="real-prices__source">出典: Skyscanner・直行便のみ<\/p>/);
    assert.doesNotMatch(html, /手動で確認した/);
});

const SELLER_DATE = /Skyscannerの価格の確認日/;

test('くわしく見る: no Skyscanner date when both sellers are the airlines\' own sites, on either basis', () => {
    const official = render(side('ANA', 'NH1', 100, 'ANA公式サイト', 100), side('EVA Air', 'BR1', 300, 'EVA Air', 300));
    const seller = render(side('ANA', 'NH1', 100, 'ANA公式サイト'), side('EVA Air', 'BR1', 300, 'EVA Air'));
    for (const html of [official, seller]) {
        assert.match(html, /<summary class="pair-summary__more-summary">くわしく見る</);
        assert.doesNotMatch(html, SELLER_DATE);
    }
});

test('くわしく見る: the date stays when only one seller is the airline\'s own site', () => {
    const html = render(side('ANA', 'NH1', 100, 'ANA公式サイト'), side('B', 'BB1', 300, 'HIS'));
    assert.match(html, SELLER_DATE);
});

test('stored data: NRT-BOM hides the Skyscanner date; every KIX-TPE 2027-02-22 pair keeps it', () => {
    for (const route of data.routes.filter((r) => r.flight_date === '2027-02-22')) {
        for (const second of route.entries.filter((entry) => entry.same_flight_as)) {
            const first = route.entries.find((entry) => entry.flight_number === second.same_flight_as);
            const html = render(first, second, route.entries);
            assert.equal(SELLER_DATE.test(html), route.origin === 'KIX', second.flight_number);
        }
    }
});
