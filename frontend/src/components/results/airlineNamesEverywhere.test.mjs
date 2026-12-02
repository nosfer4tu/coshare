// No English airline name from the display list is left on screen: pair cards, single-flight cards
// and the real-price panel, rendered from the stored data (read-only) through Vite's SSR loader.
// Seller names are data and are never translated, so they are taken out before looking.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { airlineDisplayName } from '../../constants/airlineNames.js';
import { groupOffers } from '../../utils/groupOffers.js';

const readData = (name) => JSON.parse(readFileSync(new URL(`../../../../api/_lib/${name}`, import.meta.url), 'utf-8'));
const prices = readData('real_prices.json');
const trust = readData('airline_trust.json');
const snapshots = ['KIX-TPE_2027-02-22', 'NRT-BOM_2027-02-22']
    .map((name) => readData(`demo_snapshots/${name}.json`).offers);
const offers = snapshots.flat();

// [code, name in the data] for everywhere the stored data names an airline.
const named = [
    ...prices.routes.flatMap((route) => route.entries.map((e) => [e.marketing_code, e.airline])),
    ...Object.entries(trust.airlines).map(([code, entry]) => [code, entry.name_en]),
    ...offers.flatMap((o) => [
        [o["Owner Airline IATA"], o["Owner Airline"]],
        [o["Marketing IATA"], o["Marketing Carrier"]],
        [o["Operating IATA"], o["Operating Carrier"]],
    ]),
];
// The English names that have a different display name.
const ENGLISH = [...new Set(named
    .filter(([code, name]) => code && name && airlineDisplayName(code, name) !== name)
    .map(([, name]) => name))];

let server;
let renderPanel;
let renderCard;
let renderFlight;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
    const load = async (path) => {
        const mod = await server.ssrLoadModule(path);
        return (props) => renderToStaticMarkup(createElement(mod.default, props));
    };
    renderPanel = await load('/src/components/results/RealPricesPanel.jsx');
    renderCard = await load('/src/components/results/CodeShareCard.jsx');
    renderFlight = await load('/src/components/results/FlightCard.jsx');
});

after(async () => {
    await server.close();
});

// What a reader or screen reader gets: the text and the aria-labels.
const readable = (html) => [
    html.replace(/<[^>]*>/g, ' '),
    ...[...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]),
].join(' ');
const left = (html) => ENGLISH.filter((name) => readable(html).includes(name));

test('display names added for the other airlines; VZ and unknown codes keep the data name', () => {
    const names = {
        AK: 'エアアジア', GK: 'ジェットスター・ジャパン', IT: 'タイガーエア台湾', CA: '中国国際航空', KE: '大韓航空',
        SQ: 'シンガポール航空', VN: 'ベトナム航空', OZ: 'アシアナ航空', TG: 'タイ国際航空', MU: '中国東方航空',
        MH: 'マレーシア航空', TK: 'ターキッシュ エアラインズ',
    };
    for (const [code, name] of Object.entries(names)) assert.equal(airlineDisplayName(code, 'English'), name, code);
    for (const code of ['VZ', 'HX', 'ZZ']) assert.equal(airlineDisplayName(code, 'English'), 'English', code);
});

test('stored data: the English names looked for include the main carriers', () => {
    for (const name of ['China Airlines', 'EVA Air', 'Japan Airlines', 'Peach', 'Jetstar Japan', 'Air India']) {
        assert.ok(ENGLISH.includes(name), name);
    }
});

test('pair cards: no English display-list name, with the details included', () => {
    const pairs = snapshots.flatMap((list) => groupOffers(list, 'codeshare').filter((group) => group.length > 1));
    let rendered = 0;
    for (const group of pairs) {
        const html = renderCard({ offers: group, trust });
        if (!html) continue;
        rendered += 1;
        assert.deepEqual(left(html), [], html);
    }
    assert.ok(rendered > 0);
});

test('single-flight cards: no English display-list name in the heading or the details', () => {
    assert.ok(offers.length > 100);
    for (const offer of offers) {
        const html = renderFlight({ offer, trust });
        assert.deepEqual(left(html), [], html);
    }
});

test('single-flight card: every heading form uses the display names', () => {
    const offer = {
        "Offer ID": 'x', "Owner Airline": 'Japan Airlines', "Owner Airline IATA": 'JL', "Marketing IATA": 'JL',
        "Marketing Carrier": 'Japan Airlines', "Operating IATA": 'CI', "Operating Carrier": 'China Airlines',
        "Total Amount": 100, "Segment Count": 1,
    };
    const heading = (overrides) => /<div class="flight-card__airline"><p>(.*?)<\/p>/.exec(renderFlight({ offer: { ...offer, ...overrides } }))[1];
    assert.equal(heading({}), 'JAL が発券 / チャイナエアライン が運航');
    assert.equal(heading({ "Owner Airline IATA": 'CI' }), '運航: チャイナエアライン / 販売: JAL');
    assert.equal(
        heading({ "Owner Airline IATA": 'CI', "Marketing IATA": 'CI', "Marketing Carrier": 'China Airlines' }),
        'チャイナエアライン',
    );
    assert.match(heading({ "Segment Count": 2 }), /^JAL <span class="flight-card__connection">/);
});

const panel = (route, entries) => {
    const cheapest = (kind) => entries.filter((e) => e.kind === kind).sort((a, b) => a.price_jpy - b.price_jpy)[0] ?? null;
    const pairs = entries.filter((e) => e.same_flight_as).map((second) => {
        const first = entries.find((e) => e.flight_number === second.same_flight_as);
        const [low, high] = [first, second].sort((a, b) => a.price_jpy - b.price_jpy);
        return { cheaper: low, pricier: high, gap_jpy: high.price_jpy - low.price_jpy };
    });
    return renderPanel({
        state: {
            status: 'found',
            data: { ...route, found: true, entries, summary: {
                cheapest_lcc: cheapest('lcc'), cheapest_full_service: cheapest('full_service'), codeshare_pairs: pairs,
            } },
        },
        search: { origin: route.origin, destination: route.destination, departureDate: route.flight_date },
        trust,
    });
};
// Seller names are not translated; "ANA公式サイト" and "Air India公式サイト" are seller names.
const withoutSellers = (html, entries) => entries.reduce((text, e) => text.replaceAll(e.seller, ''), html);

test('panel rows, table and pairs: no English display-list name for any entry that has a code', () => {
    for (const route of prices.routes) {
        // Left out on purpose: KIX-TPE 2026-12-03 has entries (China Airlines 19:00, Jetstar Japan,
        // AirAsia, Tigerair Taiwan) without a marketing_code. The display name goes by code, so they
        // keep the data name; the next test checks that.
        const coded = route.entries.filter((e) => e.marketing_code);
        const html = withoutSellers(panel(route, coded), coded);
        assert.deepEqual(left(html), [], `${route.origin} ${route.flight_date}`);
    }
});

test('panel: an entry without a marketing code keeps the name from the data', () => {
    const uncoded = prices.routes.flatMap((route) => route.entries.filter((e) => !e.marketing_code));
    assert.ok(uncoded.length > 0);
    const html = panel(prices.routes[0], uncoded);
    for (const e of uncoded) assert.ok(readable(html).includes(e.airline), e.airline);
});

test('seller names are shown as the data has them', () => {
    const route = prices.routes.find((r) => r.origin === 'NRT');
    const html = panel(route, route.entries);
    assert.match(html, /class="real-prices__seller">Air India公式サイト</);
});
