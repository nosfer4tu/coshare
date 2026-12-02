// One yen sign on screen: the half-width ¥ (U+00A5), never the full-width ￥ (U+FFE5) that ja-JP
// currency formatting produces. The numbers and the grouping stay what they were.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { formatYen, halfWidthYen } from '../../utils/realPrices.js';

const FULL_WIDTH = '￥';
const HALF_WIDTH = '¥';
const srcDir = new URL('../../', import.meta.url).pathname;

let server;
let renderFlight;
let renderCard;
let renderPanel;
let renderBar;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
    const load = async (path) => {
        const mod = await server.ssrLoadModule(path);
        return (props) => renderToStaticMarkup(createElement(mod.default, props));
    };
    renderFlight = await load('/src/components/results/FlightCard.jsx');
    renderCard = await load('/src/components/results/CodeShareCard.jsx');
    renderPanel = await load('/src/components/results/RealPricesPanel.jsx');
    renderBar = await load('/src/components/common/GapBar.jsx');
});

after(async () => {
    await server.close();
});

test('formatYen: half-width sign, the same digits, grouping and rounding as before', () => {
    const before = (value) => Number(value).toLocaleString('ja-JP', { style: 'currency', currency: 'JPY' });
    for (const value of [0, 100, 39509, '39509', 1234567, -1200, 39509.5]) {
        const shown = formatYen(value);
        assert.ok(!shown.includes(FULL_WIDTH), shown);
        assert.equal(shown, before(value).replace(FULL_WIDTH, HALF_WIDTH), String(value));
    }
    assert.equal(formatYen(39509), '¥39,509');
    assert.equal(formatYen(-1200), '-¥1,200');
    assert.equal(formatYen(39509.5), '¥39,510');
});

test('halfWidthYen: changes the sign only', () => {
    assert.equal(halfWidthYen('￥1,200'), '¥1,200');
    assert.equal(halfWidthYen('¥1,200'), '¥1,200');
    assert.equal(halfWidthYen('1200'), '1200');
});

const offer = (iata, airline, price, overrides = {}) => ({
    "Offer ID": iata, "Owner Airline": airline, "Owner Airline IATA": iata, "Marketing IATA": iata,
    "Marketing Carrier": airline, "Operating IATA": "CI", "Operating Carrier": "China Airlines",
    "Total Amount": price, "Segment Count": 1, ...overrides,
});

test('single-flight card: the price has the half-width sign and the same grouping', () => {
    const html = renderFlight({ offer: offer('CI', 'China Airlines', 39509) });
    assert.match(html, /<p class="flight-card__price">¥39,509<\/p>/);
    assert.ok(!html.includes(FULL_WIDTH));
});

test('pair card, bar graph and panel (rows, table, pairs): no full-width sign anywhere', () => {
    const card = renderCard({ offers: [offer('CI', 'China Airlines', 39509), offer('JL', 'Japan Airlines', 101590)] });
    const bar = renderBar({ cheaperLabel: 'A', cheaperPrice: 39509, pricierLabel: 'B', pricierPrice: 101590 });
    const entry = (airline, flight_number, price_jpy, extra = {}) => ({
        kind: 'full_service', airline, flight_number, marketing_code: flight_number.slice(0, 2), dep: '12:45',
        arr: '15:00', stops: 0, price_jpy, seller: 'Kiwi.com', airline_site_price_jpy: price_jpy + 1, ...extra,
    });
    const low = entry('China Airlines', 'CI157', 39509);
    const high = entry('Japan Airlines', 'JL5103', 101590, { operating_code: 'CI', same_flight_as: 'CI157' });
    const panel = renderPanel({
        state: {
            status: 'found',
            data: {
                found: true, flight_date: '2027-02-22', captured_on: '2026-11-23', source: 'Skyscanner',
                entries: [low, high],
                summary: {
                    cheapest_lcc: null, cheapest_full_service: low,
                    codeshare_pairs: [{ cheaper: low, pricier: high, gap_jpy: 62081 }],
                },
            },
        },
        search: { origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22' },
    });
    for (const html of [card, bar, panel]) {
        assert.ok(!html.includes(FULL_WIDTH), html.slice(0, 200));
        assert.match(html, /¥39,5/);
    }
    assert.match(panel, /class="mono real-prices__price">¥39,509</);
    assert.match(panel, /class="mono real-prices__num">¥39,510</);
});

// Everything that prints a yen amount goes through formatYen or halfWidthYen.
const sources = (dir) => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(jsx?|mjs)$/.test(name) && !name.endsWith('.test.mjs') ? [path] : [];
});

test('source: no file formats yen with its own currency call, and none types the full-width sign', () => {
    const own = [];
    for (const file of sources(srcDir)) {
        const text = readFileSync(file, 'utf-8');
        assert.ok(!text.includes(FULL_WIDTH), `${file} types the full-width sign`);
        if (/style:\s*["']currency["']/.test(text)) own.push(file.slice(srcDir.length));
    }
    // formatYen itself, and the one card price that must keep its exact old output.
    assert.deepEqual(own.sort(), ['components/results/FlightCard.jsx', 'utils/realPrices.js']);
    assert.match(readFileSync(join(srcDir, 'components/results/FlightCard.jsx'), 'utf-8'), /halfWidthYen\(/);
});
