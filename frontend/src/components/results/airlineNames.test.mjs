// Japanese airline display names: what is shown on screen changes, what is compared does not.
// Rendered to static HTML through Vite's SSR loader; the real hand-collected files are used as
// read-only inputs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSsrServer } from '../../testing/ssrServer.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { airlineDisplayName } from '../../constants/airlineNames.js';
import { isAirlineOwnSite, realPairView } from '../../utils/pairSummary.js';

const readData = (name) => JSON.parse(readFileSync(new URL(`../../../../api/_lib/${name}`, import.meta.url), 'utf-8'));
const prices = readData('real_prices.json');
const trust = readData('airline_trust.json');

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

const texts = (html, className) => (
    [...html.matchAll(new RegExp(`class="[^"]*\\b${className}\\b[^"]*">([^<]*)<`, 'g'))].map((m) => m[1])
);

const route = (origin, date) => prices.routes.find((r) => r.origin === origin && r.flight_date === date);
const stored = route('NRT', '2027-02-22');
const entryOf = (data, number) => data.entries.find((entry) => entry.flight_number === number);
const ai = entryOf(stored, 'AI8001');
const nh = entryOf(stored, 'NH829');
const nrtPanel = () => renderPanel({
    state: {
        status: 'found',
        data: { ...stored, found: true, summary: {
            cheapest_lcc: null, cheapest_full_service: ai,
            codeshare_pairs: [{ cheaper: ai, pricier: nh, gap_jpy: nh.price_jpy - ai.price_jpy }],
        } },
    },
    search: { origin: 'NRT', destination: 'BOM', departureDate: '2027-02-22' },
    trust,
});

const offer = (iata, airline, price, overrides = {}) => ({
    "Offer ID": iata, "Owner Airline": airline, "Owner Airline IATA": iata, "Marketing IATA": iata,
    "Marketing Carrier": airline, "Operating IATA": "BR", "Operating Carrier": "EVA Air",
    "Total Amount": price, "Segment Count": 1, ...overrides,
});

test('display name: by airline code, else the name from the data', () => {
    const names = {
        AI: 'エア・インディア', BR: 'エバー航空', CI: 'チャイナエアライン', JL: 'JAL', NH: 'ANA', MM: 'ピーチ',
        CX: 'キャセイパシフィック航空', JX: 'スターラックス航空',
    };
    for (const [code, name] of Object.entries(names)) assert.equal(airlineDisplayName(code, 'English'), name, code);
    // VZ is deliberately left without a Japanese name: it stands for "any other code".
    for (const code of ['VZ', 'constructor', '', null, undefined]) {
        assert.equal(airlineDisplayName(code, 'Thai VietJet'), 'Thai VietJet', String(code));
    }
});

test('NRT-BOM panel: Japanese names in the boxes, operator line, buttons, note and trust summary', () => {
    const html = nrtPanel();
    assert.deepEqual(texts(html, 'pair-summary__fare-name'), ['エア・インディア AI8001', 'ANA NH829']);
    assert.ok(texts(html, 'pair-summary__sub').includes('どちらもANAの便です'));
    assert.match(html, /aria-label="エア・インディア公式サイトで探す">公式サイトで探す ↗</);
    assert.match(html, /aria-label="ANA公式サイトで探す">公式サイトで探す ↗</);
    assert.ok(html.includes('この便はANAが運航しています。エア・インディアとANAがそれぞれ別の便名で販売しています(コードシェア便)。'));
    assert.deepEqual(texts(html, 'trust-block__name'), ['ANA']);
});

test('Duffel card: Japanese names by IATA code, including the operator and its trust line', () => {
    const html = renderCard({ offers: [offer('BR', 'EVA Air', 100), offer('NH', 'All Nippon Airways', 300)], trust });
    assert.deepEqual(texts(html, 'pair-summary__fare-name'), ['エバー航空', 'ANA']);
    assert.ok(texts(html, 'pair-summary__sub').includes('どちらもエバー航空の便です'));
    assert.match(html, /aria-label="エバー航空公式サイトで探す">公式サイトで探す ↗</);
    assert.ok(html.includes('この便はエバー航空が運航しています。エバー航空とANAがそれぞれ別の便名で販売しています(コードシェア便)。'));
    assert.deepEqual(texts(html, 'trust-block__name'), ['エバー航空']);
    // Without flight numbers the bar graph names the airlines, in the same way.
    assert.deepEqual(texts(html, 'gap-bar__label'), ['エバー航空', 'ANA']);
});

test('a code without a Japanese name keeps the name from the data', () => {
    // VZ is deliberately left without a Japanese name.
    const html = renderCard({ offers: [offer('VZ', 'Thai VietJet', 100), offer('NH', 'ANA', 300)] });
    assert.deepEqual(texts(html, 'pair-summary__fare-name'), ['Thai VietJet', 'ANA']);
});

test('comparisons use the data name: own-site sellers still match and the NRT-BOM header stays undated', () => {
    for (const entry of [ai, nh]) {
        assert.equal(isAirlineOwnSite(entry.seller, entry.airline), true, entry.seller);
    }
    const view = realPairView({ pair: { cheaper: ai, pricier: nh }, entries: stored.entries, operatingCode: 'NH' });
    assert.deepEqual(view.fares.map((fare) => fare.airline), ['Air India', 'ANA']);
    assert.equal(view.ownSiteSellersOnly, true);

    const html = nrtPanel();
    assert.match(html, /<p class="real-prices__intro">価格は取得した時点のものです。現在の価格とは異なる場合があります。<\/p>/);
    // Both fares were hand-checked on 2026-12-15 and show the date.
    assert.deepEqual(texts(html, 'pair-summary__seller'), ['公式サイトの価格(12月15日確認)', '公式サイトの価格(12月15日確認)']);
    assert.doesNotMatch(html, /公式サイトでの価格|Skyscannerの価格の確認日/);
});
