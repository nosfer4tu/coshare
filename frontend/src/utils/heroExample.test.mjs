import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exampleParams, pickGapExample, resultsUrl, splitAfterComma } from './heroExample.js';
import { DEMO_SEARCH } from '../constants/demoExample.js';

const search = { origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22' };

// Entries and pairs in the shape GET /api/real-prices returns.
const entry = (airline, code, number, price, site, extra = {}) => ({
    kind: 'full_service', airline, marketing_code: code, flight_number: number, dep: '12:55', arr: '15:05', stops: 0,
    price_jpy: price, seller: 'Kiwi.com', airline_site_price_jpy: site, ...extra,
});
const sideOf = ({ airline, flight_number, price_jpy, seller, airline_site_price_jpy, airline_site_checked_on }) => ({
    airline, flight_number, price_jpy, seller, airline_site_price_jpy,
    ...(airline_site_checked_on ? { airline_site_checked_on } : {}),
});
const pairOf = (a, b) => {
    const [low, high] = [a, b].sort((x, y) => x.price_jpy - y.price_jpy);
    return { cheaper: sideOf(low), pricier: sideOf(high), gap_jpy: high.price_jpy - low.price_jpy };
};
const found = (entries, pairs) => ({ status: 'found', data: { found: true, flight_date: '2027-02-22', entries, summary: { codeshare_pairs: pairs } } });

const br131 = entry('EVA Air', 'BR', 'BR131', 40688, 51100, { airline_site_checked_on: '2026-12-01' });
const nh5811 = entry('ANA', 'NH', 'NH5811', 196807, 206510, { operating_code: 'BR', airline_site_checked_on: '2026-12-01', same_flight_as: 'BR131' });
const ci157 = entry('China Airlines', 'CI', 'CI157', 39509, 39510);
const jl5103 = entry('Japan Airlines', 'JL', 'JL5103', 101590, 103230, { operating_code: 'CI', same_flight_as: 'CI157' });
// A pair with the biggest seller gap of all but no official price on one side: never an example.
const x1 = entry('Cheap Air', 'XA', 'XA1', 20000, null);
const x2 = entry('Dear Air', 'XB', 'XB2', 500000, 510000, { operating_code: 'XA', same_flight_as: 'XA1' });
// Close seller prices, a huge official gap: it wins on the official basis although its seller gap is the smallest.
const d1 = entry('Cathay Pacific', 'CX', 'CX1', 50000, 60000);
const d2 = entry('Japan Airlines', 'JL', 'JL9', 51000, 360000, { operating_code: 'CX', same_flight_as: 'CX1' });

const entries = [br131, nh5811, ci157, jl5103, x1, x2, d1, d2];
const pairs = {
    br: pairOf(br131, nh5811), ci: pairOf(ci157, jl5103), unofficial: pairOf(x1, x2), close: pairOf(d1, d2),
};
const pick = (list) => pickGapExample(found(entries, list), search);

test('picks the pair with the largest gap on the official basis', () => {
    const example = pick([pairs.ci, pairs.br]);
    assert.equal(example.cheaper.flightNumber, 'BR131');
    assert.equal(example.pricier.flightNumber, 'NH5811');
    assert.equal(example.gap, 206510 - 51100);
    assert.equal(example.cheaper.price, 51100);
    assert.equal(example.pricier.price, 206510);
    assert.equal(example.operatorName, 'EVA Air');
    assert.equal(example.operatorCode, 'BR');
    assert.equal(example.pricier.airline, 'ANA');
    assert.deepEqual([example.origin, example.destination, example.date], ['KIX', 'TPE', '2027-02-22']);
});

test('the official gap decides, not the seller gap the server sorts by', () => {
    const example = pick([pairs.br, pairs.close, pairs.ci]);
    assert.equal(example.cheaper.flightNumber, 'CX1');
    assert.equal(example.gap, 360000 - 60000);
});

test('a pair priced by a seller is never used, whatever its gap', () => {
    assert.equal(pick([pairs.unofficial]), null);
    assert.equal(pick([pairs.unofficial, pairs.ci]).cheaper.flightNumber, 'CI157');
    assert.ok(pairs.unofficial.gap_jpy > pairs.br.gap_jpy, 'the unofficial pair has the biggest seller gap');
});

test('nothing to show: no pairs, a failed or loading request, an unknown route', () => {
    assert.equal(pick([]), null);
    assert.equal(pickGapExample({ status: 'loading' }, search), null);
    assert.equal(pickGapExample({ status: 'noData' }, search), null);
    assert.equal(pickGapExample({ status: 'notFound' }, search), null);
    assert.equal(pickGapExample({ status: 'hidden' }, search), null);
    assert.equal(pickGapExample(undefined, search), null);
    assert.equal(pickGapExample({ status: 'found', data: { found: true, entries, summary: {} } }, search), null);
});

test('a pair with no known operating carrier is skipped', () => {
    const lone = entry('A', 'AA', 'AA1', 1000, 1100);
    const other = entry('B', 'BB', 'BB2', 9000, 9100, { same_flight_as: 'AA1' });
    assert.equal(pickGapExample(found([lone, other], [pairOf(lone, other)]), search), null);
});

test('equal gaps keep the first pair', () => {
    const a1 = entry('A Air', 'AA', 'AA1', 1000, 2000);
    const a2 = entry('B Air', 'BB', 'BB2', 3000, 5000, { operating_code: 'AA' });
    const b1 = entry('C Air', 'CC', 'CC1', 1000, 2000);
    const b2 = entry('D Air', 'DD', 'DD2', 3000, 5000, { operating_code: 'CC' });
    const example = pickGapExample(found([a1, a2, b1, b2], [pairOf(b1, b2), pairOf(a1, a2)]), search);
    assert.equal(example.cheaper.flightNumber, 'CC1');
});

test('the check date is the later of the two, and only when both sides have one', () => {
    const dated = (a, b) => pickGapExample(found([
        { ...br131, airline_site_checked_on: a }, { ...nh5811, airline_site_checked_on: b },
    ], [pairOf({ ...br131, airline_site_checked_on: a }, { ...nh5811, airline_site_checked_on: b })]), search).checkedOn;
    assert.equal(dated('2026-12-01', '2026-12-05'), '2026-12-05');
    assert.equal(dated('2026-12-09', '2026-12-05'), '2026-12-09');
    assert.equal(dated('2026-12-01', undefined), null);
    assert.equal(dated(undefined, undefined), null);
});

test('real data: the example is the largest official-basis gap of the KIX-TPE 2027-02-22 pairs', () => {
    const data = JSON.parse(readFileSync(new URL('../../../api/_lib/real_prices.json', import.meta.url), 'utf-8'));
    const route = data.routes.find((r) => r.origin === 'KIX' && r.destination === 'TPE' && r.flight_date === '2027-02-22');
    const byNumber = new Map(route.entries.map((e) => [e.flight_number, e]));
    // The pairs as the server builds them: one per same_flight_as link.
    const found_ = route.entries.filter((e) => byNumber.has(e.same_flight_as)).map((e) => pairOf(e, byNumber.get(e.same_flight_as)));
    const official = found_.filter(({ cheaper, pricier }) => cheaper.airline_site_price_jpy != null && pricier.airline_site_price_jpy != null);
    const expected = Math.max(...official.map(({ cheaper, pricier }) => Math.abs(pricier.airline_site_price_jpy - cheaper.airline_site_price_jpy)));
    const example = pickGapExample({ status: 'found', data: { found: true, flight_date: route.flight_date, entries: route.entries, summary: { codeshare_pairs: found_ } } }, search);
    assert.ok(example, 'the demo route has an example');
    assert.equal(example.gap, expected);
    assert.ok(example.cheaper.price < example.pricier.price);
});

test('exampleParams in ja, en and pt', () => {
    const example = pick([pairs.br]);
    const ja = exampleParams({ ...example, checkedOn: '2026-12-01' }, 'ja');
    assert.deepEqual(ja, {
        gap: '¥155,410', route: '大阪 → 台北', date: '2027年2月22日(月)', operator: 'エバー航空',
        flightA: 'BR131', priceA: '¥51,100', airlineB: 'ANA', flightB: 'NH5811', priceB: '¥206,510', checkedOn: '12月1日',
    });
    const en = exampleParams({ ...example, checkedOn: '2026-12-01' }, 'en');
    assert.equal(en.route, 'Osaka → Taipei');
    assert.equal(en.date, 'Mon, Feb 22, 2027');
    assert.equal(en.operator, 'EVA Air');
    assert.equal(en.checkedOn, 'Dec 1');
    const pt = exampleParams({ ...example, checkedOn: '2026-12-01' }, 'pt');
    assert.equal(pt.route, 'Osaka → Taipei');
    assert.equal(pt.date, 'seg., 22 de fev. de 2027');
    assert.equal(pt.checkedOn, '1 de dez.');
    assert.equal(pt.operator, 'EVA Air');
    assert.equal(exampleParams({ ...example, checkedOn: null }, 'ja').checkedOn, null);
});

test('splitAfterComma and resultsUrl', () => {
    assert.deepEqual(splitAfterComma('同じ飛行機なのに、¥155,410 違う。'), ['同じ飛行機なのに、', '¥155,410 違う。']);
    assert.deepEqual(splitAfterComma('Same plane, yet apart.'), ['Same plane, yet apart.']);
    assert.equal(resultsUrl(DEMO_SEARCH),
        '/results?origin=KIX&destination=TPE&departureDate=2027-02-22&passengers=adult&cabinClass=economy&mode=codeshare');
    assert.equal(resultsUrl({ ...DEMO_SEARCH, passengers: ['adult', 'adult', 'child'] }).includes('passengers=adult%2Cadult%2Cchild'), true);
});
