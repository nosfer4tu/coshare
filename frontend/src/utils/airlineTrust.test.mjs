import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTrustView, findTrustEntry, groupOperator, pairOperatingCode } from './airlineTrust.js';

const today = new Date(2026, 11, 1); // 1 December 2026, local time
const url = 'https://www.airlineratings.com/airlines/test-air';
const entry = (overrides = {}) => ({
    name_en: 'Test Air',
    alliance: 'star',
    iosa: { status: 'registered', expires: '2027-01-16' },
    airlineratings: { safety: 6, safety_plus: false, product: 4, url },
    ...overrides,
});

test('registered with a future expiry: registered line with the date', () => {
    const view = buildTrustView(entry(), today);
    assert.deepEqual(view.iosa, {
        kind: 'registered', expires: '2027-01-16', text: '国際安全監査(IOSA)に登録 ・ 2027年1月16日まで',
    });
});

test('registered and expiring today is still registered', () => {
    const view = buildTrustView(entry({ iosa: { status: 'registered', expires: '2026-12-01' } }), today);
    assert.equal(view.iosa.kind, 'registered');
});

test('registered with a past expiry: neutral expired wording', () => {
    const view = buildTrustView(entry({ iosa: { status: 'registered', expires: '2026-11-30' } }), today);
    assert.deepEqual(view.iosa, { kind: 'expired', text: '記録上のIOSA登録期限を過ぎています(更新は未確認)' });
});

test('today defaults to the current date', () => {
    const past = buildTrustView(entry({ iosa: { status: 'registered', expires: '2000-01-01' } }));
    const future = buildTrustView(entry({ iosa: { status: 'registered', expires: '2999-01-01' } }));
    assert.equal(past.iosa.kind, 'expired');
    assert.equal(future.iosa.kind, 'registered');
});

test('not_found, missing or dateless IOSA: no IOSA line and no IOSA source', () => {
    for (const iosa of [{ status: 'not_found' }, undefined, { status: 'registered' }]) {
        const view = buildTrustView(entry({ iosa }), today);
        assert.equal(view.iosa, null);
        assert.deepEqual(view.sources, ['各航空連合', 'AirlineRatings.com']);
    }
});

test('each alliance has its line', () => {
    const line = (alliance) => buildTrustView(entry({ alliance }), today).alliance;
    assert.equal(line('star'), '航空連合に加盟(スターアライアンス)');
    assert.equal(line('skyteam'), '航空連合に加盟(スカイチーム)');
    assert.equal(line('oneworld'), '航空連合に加盟(ワンワールド)');
});

test('null alliance: no alliance line and no alliance source', () => {
    const view = buildTrustView(entry({ alliance: null }), today);
    assert.equal(view.alliance, null);
    assert.deepEqual(view.sources, ['IATA IOSA登録簿', 'AirlineRatings.com']);
});

test('missing or unrecognised alliance: no alliance line', () => {
    const missing = entry();
    delete missing.alliance;
    assert.equal(buildTrustView(missing, today).alliance, null);
    assert.equal(buildTrustView(entry({ alliance: 'toString' }), today).alliance, null);
});

test('safety text, with PLUS only when safety_plus is true', () => {
    assert.deepEqual(buildTrustView(entry(), today).safety, { value: 6, text: '6/7' });
    const plus = entry({ airlineratings: { safety: 7, safety_plus: true, product: 7, url } });
    assert.deepEqual(buildTrustView(plus, today).safety, { value: 7, text: '7/7 PLUS' });
});

test('product 3.5 keeps its exact text', () => {
    const view = buildTrustView(entry({ airlineratings: { safety: 5, safety_plus: false, product: 3.5, url } }), today);
    assert.deepEqual(view.product, { value: 3.5, text: '3.5/7' });
});

test('all three sources and the ratings link, in order', () => {
    const view = buildTrustView(entry(), today);
    assert.deepEqual(view.sources, ['IATA IOSA登録簿', '各航空連合', 'AirlineRatings.com']);
    assert.equal(view.ratingsUrl, url);
});

test('an entry with only an alliance: that line and that source, nothing else', () => {
    assert.deepEqual(buildTrustView({ name_en: 'Air China', alliance: 'star' }, today), {
        iosa: null, alliance: '航空連合に加盟(スターアライアンス)', safety: null, product: null,
        ratingsUrl: null, sources: ['各航空連合'],
    });
});

test('unknown airline or nothing to show: null', () => {
    assert.equal(buildTrustView(undefined, today), null);
    assert.equal(buildTrustView(null, today), null);
    assert.equal(buildTrustView({ name_en: 'IndiGo', alliance: null }, today), null);
    assert.equal(buildTrustView({ name_en: 'X', iosa: { status: 'not_found' } }, today), null);
});

test('findTrustEntry: case-insensitive, and nothing for unknown codes or an empty document', () => {
    const trust = { airlines: { BR: { name_en: 'EVA Air' } } };
    assert.equal(findTrustEntry(trust, 'br').name_en, 'EVA Air');
    for (const code of ['XX', '', undefined, null, 'constructor']) {
        assert.equal(findTrustEntry(trust, code), null, String(code));
    }
    assert.equal(findTrustEntry({}, 'BR'), null);
    assert.equal(findTrustEntry(null, 'BR'), null);
});

const offer = (marketing, overrides = {}) => ({
    "Marketing IATA": marketing, "Operating IATA": "CI", "Operating Carrier": "China Airlines",
    "Segment Count": 1, ...overrides,
});

test('groupOperator: the operating carrier, flagged when two marketing carriers share the flight', () => {
    assert.deepEqual(groupOperator([offer('CI'), offer('JL')]),
        { code: 'CI', name: 'China Airlines', sameFlight: true });
});

test('groupOperator: fares of one marketing carrier are not flagged', () => {
    assert.equal(groupOperator([offer('CI'), offer('CI')]).sameFlight, false);
    assert.equal(groupOperator([offer('JL')]).sameFlight, false);
});

test('groupOperator: nothing for connecting offers or offers of unknown segment count', () => {
    assert.equal(groupOperator([offer('CI', { "Segment Count": 2 })]), null);
    assert.equal(groupOperator([offer('CI', { "Segment Count": undefined })]), null);
});

const entries = [
    { flight_number: 'BR131', marketing_code: 'BR' },
    { flight_number: 'NH5811', marketing_code: 'NH', operating_code: 'BR' },
    { flight_number: 'CI157', marketing_code: 'CI' },
    { flight_number: 'AI1', marketing_code: 'AI' },
    { flight_number: 'X1', operating_code: 'NH' },
    { flight_number: 'X2', operating_code: 'BR' },
];
const pair = (a, b) => ({ cheaper: { flight_number: a }, pricier: { flight_number: b } });

test('pairOperatingCode: the operating_code recorded on either flight of the pair', () => {
    assert.equal(pairOperatingCode(pair('BR131', 'NH5811'), entries), 'BR');
    assert.equal(pairOperatingCode(pair('NH5811', 'BR131'), entries), 'BR');
});

test('pairOperatingCode: never falls back to a marketing code, and conflicts give nothing', () => {
    assert.equal(pairOperatingCode(pair('CI157', 'AI1'), entries), null);
    assert.equal(pairOperatingCode(pair('X1', 'X2'), entries), null);
    assert.equal(pairOperatingCode(pair('BR131', 'NH5811'), []), null);
    assert.equal(pairOperatingCode(pair('BR131', 'NH5811'), undefined), null);
});
