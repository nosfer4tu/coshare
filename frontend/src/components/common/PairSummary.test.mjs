// The shared two-level pair view, rendered through its two users (the Duffel pair card and the
// real-price panel) to static HTML with Vite's SSR loader. No DOM, no extra dependency.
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
let renderBar;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
    const load = async (path) => {
        const mod = await server.ssrLoadModule(path);
        return (props) => renderToStaticMarkup(createElement(mod.default, props));
    };
    renderCard = await load('/src/components/results/CodeShareCard.jsx');
    renderFlight = await load('/src/components/results/FlightCard.jsx');
    renderPanel = await load('/src/components/results/RealPricesPanel.jsx');
    renderBar = await load('/src/components/common/GapBar.jsx');
});

after(async () => {
    await server.close();
});

const count = (html, pattern) => (html.match(pattern) ?? []).length;
const texts = (html, className) => (
    [...html.matchAll(new RegExp(`class="[^"]*\\b${className}\\b[^"]*">([^<]*)<`, 'g'))].map((m) => m[1])
);
const boxes = (html) => html.split('<li class="pair-summary__fare">').slice(1).map((part) => part.split('</li>')[0]);
const level1 = (html) => html.slice(0, html.indexOf('<details class="pair-summary__more"'));
const level2 = (html) => html.slice(html.indexOf('<details class="pair-summary__more"'));

const offer = (id, iata, airline, number, price, overrides = {}) => ({
    "Offer ID": id, "Owner Airline": airline, "Owner Airline IATA": iata, "Marketing IATA": iata,
    "Marketing Carrier": airline, "Marketing Flight Number": number, "Operating IATA": "CI",
    "Operating Carrier": "China Airlines", "Operating Flight Number": "0157", "Total Amount": price, "Currency": "JPY", "Segment Count": 1,
    "Departure Airport": "KIX", "Arrival Airport": "TPE",
    "Departure Time": "2027-02-22T12:45:00", "First Departure Time": "2027-02-22T12:45:00",
    "Arrival Time": "2027-02-22T15:00:00", ...overrides,
});
const ci = offer('ci', 'CI', 'China Airlines', '0157', 39509);
const jl = offer('jl', 'JL', 'Japan Airlines', '5103', 101590);

const side = (airline, flight_number, price_jpy, seller, site = null) => (
    { airline, flight_number, price_jpy, seller, airline_site_price_jpy: site }
);
const entry = (airline, flight_number, price_jpy, extra = {}) => ({
    kind: 'full_service', airline, flight_number, marketing_code: flight_number.slice(0, 2),
    dep: '12:45', arr: '15:00', stops: 0, price_jpy, seller: 'Kiwi.com', ...extra,
});
const panel = (pairs, entries) => ({
    state: {
        status: 'found',
        data: {
            found: true, flight_date: '2027-02-22', captured_on: '2026-11-23', source: 'Skyscanner', entries,
            summary: { cheapest_lcc: null, cheapest_full_service: null, codeshare_pairs: pairs },
        },
    },
    search: { origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22' },
});
const ciJlEntries = [
    entry('China Airlines', 'CI157', 39509),
    entry('Japan Airlines', 'JL5103', 101590, { operating_code: 'CI', same_flight_as: 'CI157' }),
];
const ciJlPair = (cheaperSite = 39510, pricierSite = null) => ({
    cheaper: side('China Airlines', 'CI157', 39509, 'Kiwi.com', cheaperSite),
    pricier: side('Japan Airlines', 'JL5103', 101590, 'TeaFlight', pricierSite),
    gap_jpy: 62081,
});
const ciJlPanel = (...args) => renderPanel({ ...panel([ciJlPair(...args)], ciJlEntries), trust });

// Both users of the shared view, for the rules that must hold in each.
const both = () => [['card', renderCard({ offers: [ci, jl], trust })], ['panel', ciJlPanel()]];

test('headline: the gap in yen followed by 安い, then the two sub-lines in order', () => {
    for (const [name, html] of both()) {
        assert.match(html, /class="pair-summary__headline"><span class="mono">(￥|¥)62,081<\/span> 安い<\/p>/, name);
        assert.deepEqual(texts(html, 'pair-summary__sub'), [
            '同じ飛行機に、安く乗れる売り場があります。', 'どちらもチャイナエアラインの便です',
        ], name);
    }
});

test('headline: a string amount from Duffel is formatted like a number', () => {
    const html = renderCard({ offers: [offer('ci', 'CI', 'China Airlines', '0157', '39509'), jl] });
    assert.match(html, /<span class="mono">(￥|¥)62,081<\/span> 安い/);
    assert.match(html, />(￥|¥)39,509</);
});

test('level 1 order: scan row, headline, fare boxes, memo, trust block, then level 2', () => {
    for (const [name, html] of both()) {
        const order = ['pair-summary__scan', 'pair-summary__headline', 'pair-summary__fares', 'pair-summary__memo',
            'trust-block', 'pair-summary__more'].map((cls) => html.indexOf(`class="${cls}`));
        assert.ok(order.every((i) => i > -1), `${name}: ${order}`);
        assert.deepEqual(order, [...order].sort((a, b) => a - b), name);
        assert.ok(html.includes('2月22日(月)\u00A0・ 直行'), `${name}: date and stops line`);
        assert.match(html, /class="mono pair-summary__time">12:45</, `${name}: departure time`);
        assert.match(html, /class="mono pair-summary__time">15:00</, `${name}: arrival time`);
        assert.match(html, /class="pair-summary__airport">大阪\(KIX\)</, `${name}: origin`);
        assert.match(html, /class="pair-summary__airport">台北\(TPE\)</, `${name}: destination`);
    }
});

test('fare boxes: cheaper first, each with name, number and price; the 安い tag on the cheaper one only', () => {
    // The card sorts by price, whatever order the offers arrive in.
    for (const [name, html] of [['card', renderCard({ offers: [jl, ci] })], ['panel', ciJlPanel()]]) {
        const [cheaper, pricier, ...rest] = boxes(html);
        assert.equal(rest.length, 0, name);
        assert.match(cheaper, />チャイナエアライン CI157</, name);
        assert.match(cheaper, />(￥|¥)39,509</, name);
        assert.match(pricier, />JAL JL5103</, name);
        assert.match(pricier, />(￥|¥)101,590</, name);
        assert.equal(count(cheaper, /class="pair-summary__tag">安い</g), 1, name);
        assert.doesNotMatch(pricier, /pair-summary__tag|安い/, name);
        assert.equal(count(html, /class="pair-summary__tag"/g), 1, name);
    }
});

test('fare boxes: the seller is shown only for real prices', () => {
    const real = ciJlPanel();
    assert.deepEqual(texts(real, 'pair-summary__seller'), ['Kiwi.comでの価格', 'TeaFlightでの価格']);
    const sellerLine = /での価格|公式サイトの価格|で販売<\/p>|pair-summary__seller/;
    assert.match(real, sellerLine); // the pattern does find a seller line where there is one
    const duffel = renderCard({ offers: [ci, jl] });
    assert.equal(boxes(duffel).length, 2);
    assert.doesNotMatch(duffel, sellerLine);
});

test('no 安い方 or 高い方 in the pair card or the panel', () => {
    const tie = renderCard({ offers: [ci, { ...jl, "Total Amount": 39509 }] });
    for (const html of [...both().map(([, html]) => html), tie]) {
        assert.doesNotMatch(html, /安い方|高い方/);
    }
});

test('buttons: one per box to that airline\'s official site, with one shared style', () => {
    for (const [name, html] of both()) {
        const [cheaper, pricier] = boxes(html);
        assert.match(cheaper, /class="pair-summary__button" href="https:\/\/www\.china-airlines\.com\/jp\/jp"[^>]*aria-label="チャイナエアライン公式サイトで探す">公式サイトで探す ↗</, name);
        assert.match(pricier, /class="pair-summary__button" href="https:\/\/www\.jal\.co\.jp"[^>]*aria-label="JAL公式サイトで探す">公式サイトで探す ↗</, name);
        assert.equal(count(html, /class="pair-summary__button"/g), 2, name);
        assert.doesNotMatch(html, /codeshare-card__booking/, name);
    }
});

test('buttons: Air India links to its official site', () => {
    const html = renderCard({ offers: [offer('ai', 'AI', 'Air India', '8001', 216870), jl] });
    assert.match(html, /href="https:\/\/www\.airindia\.com\/"[^>]*aria-label="エア・インディア公式サイトで探す">公式サイトで探す ↗</);
});

test('no official URL: no button, a muted line instead', () => {
    const jx = offer('jx', 'JX', 'Starlux Airlines', '821', 30000);
    const [cheaper, pricier] = boxes(renderCard({ offers: [jx, jl] }));
    assert.doesNotMatch(cheaper, /<a /);
    assert.doesNotMatch(cheaper.replace(/<[^>]*>/g, ''), /公式サイトで探す/);
    assert.match(cheaper, /class="pair-summary__no-site">公式サイトで検索してください</);
    assert.match(pricier, /<a class="pair-summary__button"[^>]*>公式サイトで探す ↗<\/a>/);
    assert.doesNotMatch(pricier, /公式サイトで検索してください/);
});

test('no official URL in the panel: an entry without a marketing code gets no button', () => {
    const entries = ciJlEntries.map((e) => ({ ...e, marketing_code: undefined }));
    const html = renderPanel(panel([ciJlPair()], entries));
    assert.doesNotMatch(html, /pair-summary__button/);
    assert.equal(count(html, /公式サイトで検索してください/g), 2);
});

test('official-site price: shown in the name cell, before the price and button, only for the fare that has one', () => {
    const [cheaper, pricier] = boxes(ciJlPanel(39510, null));
    assert.match(cheaper, /公式サイトの価格: <span class="mono">(￥|¥)39,510<\/span>/);
    assert.ok(cheaper.indexOf('pair-summary__button') > cheaper.indexOf('公式サイトの価格'));
    assert.doesNotMatch(pricier, /公式サイトの価格/);
    assert.doesNotMatch(ciJlPanel(null, null), /公式サイトの価格/);
    assert.doesNotMatch(renderCard({ offers: [ci, jl] }), /公式サイトの価格/);
});

test('Skyscanner: the card has its own link for the route and date, with the caveat in the title', () => {
    const html = level1(renderCard({ offers: [ci, jl] }));
    assert.equal(count(html, /skyscanner\.jp/g), 1);
    assert.match(html, /href="https:\/\/www\.skyscanner\.jp\/transport\/flights\/kix\/tpe\/270222\/\?adultsv2=1&amp;cabinclass=economy"/);
    assert.match(html, /title="同じ路線・日付の検索結果を開きます\(この便だけの検索ではありません\)"[^>]*>Skyscannerで販売サイトを比べる ↗</);
    assert.doesNotMatch(html, /安い売り場を探す/);
});

test('Skyscanner: a card whose offers lack airports has no link', () => {
    const old = [ci, jl].map((o) => ({ ...o, "Departure Airport": undefined, "Arrival Airport": undefined }));
    assert.doesNotMatch(renderCard({ offers: old }), /skyscanner/);
});

test('Skyscanner: the panel has one link below all pairs and none inside a pair', () => {
    const second = {
        cheaper: side('EVA Air', 'BR131', 40688, 'HIS'), pricier: side('ANA', 'NH5811', 196807, 'Kiwi.com'),
        gap_jpy: 156119,
    };
    const html = renderPanel(panel([ciJlPair(), second], ciJlEntries));
    assert.equal(count(html, />Skyscannerで販売サイトを比べる ↗<\/a>/g), 1);
    assert.equal(count(html, /販売サイトを比べる/g), 1);
    assert.equal(count(html, /skyscanner\.jp/g), 1);
    // Everything from the pair list up to the panel's own link slot is the pairs.
    const pairs = html.slice(html.indexOf('real-prices__pair-list'), html.indexOf('class="real-prices__search"'));
    assert.equal(count(pairs, /class="real-prices__pair"/g), 2);
    assert.doesNotMatch(pairs, /skyscanner\.jp|販売サイトを比べる/);
    assert.doesNotMatch(html, /安い売り場を探す/);
});

const MEMO = '公式サイトで探すときの情報: 2月22日\u00A0・ KIX→TPE\u00A0・ 12:45発\u00A0・ CI157 / JL5103';

test('search memo: the same text in both places', () => {
    for (const [name, html] of both()) {
        assert.deepEqual(texts(html, 'pair-summary__memo-text'), [MEMO], name);
    }
});

function withNavigator(value, run) {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value, configurable: true });
    try {
        run();
    } finally {
        if (original) Object.defineProperty(globalThis, 'navigator', original);
        else delete globalThis.navigator;
    }
}

test('copy button: hidden when the clipboard is missing, shown when it exists', () => {
    for (const missing of [undefined, {}, { clipboard: {} }]) {
        withNavigator(missing, () => {
            for (const [name, html] of both()) {
                assert.doesNotMatch(html, /コピー|pair-summary__copy/, name);
                assert.ok(html.includes(MEMO), `${name}: the memo itself stays`);
            }
        });
    }
    withNavigator({ clipboard: { writeText: async () => {} } }, () => {
        for (const [name, html] of both()) {
            assert.match(html, /<button type="button" class="pair-summary__copy">コピー<\/button>/, name);
        }
    });
});

test('the old same-aircraft line and the old duplicated rows are gone', () => {
    for (const [name, html] of both()) {
        assert.doesNotMatch(html, /どちらも同じ飛行機です|trust-block__same/, name);
        assert.doesNotMatch(html, /お得|価格差<\/span>|どこで購入する|独自に発券|real-prices__gap|real-prices__pair-side/, name);
        // The gap is stated once outside the bar graph, in the headline.
        const outsideBar = html.replace(/<div class="gap-bar".*?(?=<p class="pair-summary__note")/s, '');
        assert.equal(count(outsideBar, /(￥|¥)62,081/g), 1, name);
    }
});

test('level 2: closed by default, with the bar, the コードシェア note and the fare caution', () => {
    for (const [name, html] of both()) {
        assert.match(html, /<details class="pair-summary__more"><summary class="pair-summary__more-summary">くわしく見る<\/summary>/, name);
        assert.doesNotMatch(html, /<details[^>]*\sopen/, name);
        const more = level2(html);
        assert.match(more, /class="gap-bar" role="img"/, name);
        assert.ok(more.includes(
            'この便はチャイナエアラインが運航しています。チャイナエアラインとJALがそれぞれ別の便名で販売しています(コードシェア便)。'), name);
        assert.ok(more.includes('運賃の種類(手荷物・変更条件)は異なる場合があります。'), name);
        assert.doesNotMatch(level1(html), /gap-bar|コードシェア便|運賃の種類/, name);
    }
});

test('level 2: the check date for real prices only; flight details on the card only', () => {
    const real = level2(ciJlPanel());
    const sellerDate = /Skyscannerの価格の確認日/;
    assert.match(real, sellerDate); // the pattern does find the line where there is one
    assert.match(real, /Skyscannerの価格の確認日 <span class="mono">2026-11-23<\/span>/);
    const duffel = level2(renderCard({ offers: [ci, jl] }));
    assert.doesNotMatch(duffel, sellerDate);
    assert.match(duffel, /※各社の最安運賃どうしの比較です。/);
    for (const label of ['出発', '到着', '運航便名', 'チャイナエアラインの便名', 'JALの便名']) {
        assert.ok(duffel.includes(`<dt>${label}</dt>`), label);
    }
    assert.doesNotMatch(duffel, /flight-details__toggle|hidden=""/);
});

test('tie: same-price headline, no tag, no cheaper line, no zero amount, in both places', () => {
    const card = renderCard({ offers: [ci, { ...jl, "Total Amount": 39509 }], trust });
    const tiedPair = {
        cheaper: side('China Airlines', 'CI157', 39509, 'Kiwi.com'),
        pricier: side('Japan Airlines', 'JL5103', 39509, 'TeaFlight'), gap_jpy: 0,
    };
    for (const [name, html] of [['card', card], ['panel', renderPanel(panel([tiedPair], ciJlEntries))]]) {
        assert.match(html, /class="pair-summary__headline pair-summary__headline--tie">どちらも同じ価格です</, name);
        assert.doesNotMatch(html, /pair-summary__tag|安く乗れる売り場|(￥|¥)0(?![\d,])|gap-bar/, name);
        assert.match(html, /どちらもチャイナエアラインの便です/, name);
        assert.match(level2(html), /コードシェア間の価格差はありません/, name);
        assert.equal(boxes(html).length, 2, name);
    }
});

test('unknown operator: no operator line, note or trust block', () => {
    const entries = ciJlEntries.map((e) => ({ ...e, operating_code: undefined }));
    const html = renderPanel({ ...panel([ciJlPair()], entries), trust });
    assert.doesNotMatch(html, /の便です|が運航しています|trust-block/);
    assert.match(html, /同じ飛行機に、安く乗れる売り場があります。/);
});

test('connecting offer: still a single FlightCard, without any pair markup', () => {
    const html = renderFlight({ offer: offer('c', 'CI', 'China Airlines', '0157', 30000, { "Segment Count": 2 }), trust });
    assert.match(html, /^<div class="flight-card">/);
    assert.match(html, /チャイナエアライン <span class="flight-card__connection">乗り継ぎ1回<\/span>/);
    assert.doesNotMatch(html, /pair-summary|skyscanner|コピー|くわしく見る/);
});

test('cards without a pair: a single offer is unchanged, one seller only renders nothing', () => {
    const html = renderFlight({ offer: ci, trust });
    assert.match(html, /^<div class="flight-card">/);
    assert.match(html, /class="flight-card__price">/);
    assert.match(html, /詳細を見る/);
    assert.doesNotMatch(html, /pair-summary|skyscanner|コピー|くわしく見る/);
    assert.equal(renderCard({ offers: [ci, { ...ci, "Offer ID": 'ci2', "Total Amount": 50000 }], trust }), '');
});

test('gap bar: a label that does not fit follows both prices, on its own line', () => {
    const html = renderBar({ cheaperLabel: 'CI157', cheaperPrice: 95000, pricierLabel: 'JL5103', pricierPrice: 101590 });
    assert.equal(count(html, /class="gap-bar__aside"/g), 1);
    assert.ok(html.indexOf('class="gap-bar__aside"') > html.lastIndexOf('gap-bar__price'));
    const wide = renderBar({ cheaperLabel: 'CI157', cheaperPrice: 39509, pricierLabel: 'JL5103', pricierPrice: 101590 });
    assert.doesNotMatch(wide, /gap-bar__aside/);
});
