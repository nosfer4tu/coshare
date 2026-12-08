import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    clipboardAvailable, contextLine, copyToClipboard, duffelFlight, formatDateWithWeekday, officialSiteUrl,
    realPairView, searchMemo,
} from './pairSummary.js';

const flight = {
    date: '2027-02-22', origin: 'KIX', destination: 'TPE', departure: '12:45', arrival: '15:00',
    arrivalDate: '2027-02-22', stops: '直行',
};

test('date: weekday from the date parts, the same in any time zone', () => {
    const previous = process.env.TZ;
    try {
        for (const zone of ['Asia/Tokyo', 'America/Los_Angeles', 'Pacific/Kiritimati', 'UTC']) {
            process.env.TZ = zone;
            assert.equal(formatDateWithWeekday('2027-02-22'), '2月22日(月)', zone);
        }
    } finally {
        if (previous === undefined) delete process.env.TZ;
        else process.env.TZ = previous;
    }
});

test('date: unknown, malformed or impossible dates give null', () => {
    for (const bad of [undefined, null, '', '2027-2-2', '2027-02-30', '2027-02-22T12:45:00']) {
        assert.equal(formatDateWithWeekday(bad), null, String(bad));
    }
});

test('context line: date, airports with city names, times and nonstop', () => {
    assert.equal(contextLine(flight), '2月22日(月)\u00A0・ 大阪(KIX) → 台北(TPE)\u00A0・ 12:45 → 15:00\u00A0・ 直行');
    assert.equal(
        contextLine({ ...flight, origin: 'NRT', destination: 'BOM' }),
        '2月22日(月)\u00A0・ 東京(NRT) → ムンバイ(BOM)\u00A0・ 12:45 → 15:00\u00A0・ 直行',
    );
});

test('context line: an unknown airport is shown by its code', () => {
    assert.match(contextLine({ ...flight, destination: 'ICN' }), /大阪\(KIX\) → ICN\u00A0・/);
    assert.match(contextLine({ ...flight, destination: 'constructor' }), /→ constructor\u00A0・/);
});

test('context line: next-day arrival is marked', () => {
    assert.match(contextLine({ ...flight, arrival: '01:30', arrivalDate: '2027-02-23' }), /12:45 → 01:30\(翌日\)/);
    assert.match(contextLine({ ...flight, arrivalDate: '2027-02-24' }), /15:00\(2月24日\)/);
});

test('context line: unknown parts are omitted', () => {
    assert.equal(
        contextLine({ ...flight, date: null, arrival: null, stops: null }),
        '大阪(KIX) → 台北(TPE)\u00A0・ 12:45発',
    );
    assert.equal(contextLine({ ...flight, origin: null, departure: null, arrival: null }), '2月22日(月)\u00A0・ 直行');
    assert.equal(contextLine({}), null);
});

test('search memo: shown text and copied text, airports as codes', () => {
    assert.deepEqual(searchMemo(flight, ['CI157', 'JL5103']), {
        text: '公式サイトで探すときの情報: 2027年2月22日\u00A0・ KIX→TPE\u00A0・ 12:45発\u00A0・ CI157 / JL5103',
        copyText: '2027-02-22 KIX→TPE 12:45 CI157 / JL5103',
    });
});

test('search memo: unknown parts are omitted; nothing known, no memo', () => {
    assert.deepEqual(searchMemo({ date: '2027-02-22' }, [null, 'JL5103']), {
        text: '公式サイトで探すときの情報: 2027年2月22日\u00A0・ JL5103',
        copyText: '2027-02-22 JL5103',
    });
    assert.equal(searchMemo({}, [null, null]), null);
});

test('clipboard: availability and a copy that never throws', async () => {
    assert.equal(clipboardAvailable({}), false);
    assert.equal(clipboardAvailable({ clipboard: {} }), false);
    assert.equal(clipboardAvailable({ clipboard: { writeText: async () => {} } }), true);

    const written = [];
    assert.equal(await copyToClipboard('abc', { clipboard: { writeText: async (text) => written.push(text) } }), true);
    assert.deepEqual(written, ['abc']);
    assert.equal(await copyToClipboard('abc', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } }), false);
    assert.equal(await copyToClipboard('abc', { clipboard: { writeText: () => { throw new Error('blocked'); } } }), false);
    assert.equal(await copyToClipboard('abc', {}), false);
});

test('official site: Air India is mapped; an unmapped or missing code has none', () => {
    assert.equal(officialSiteUrl('AI'), 'https://www.airindia.com/');
    assert.equal(officialSiteUrl('JX'), null);
    assert.equal(officialSiteUrl(undefined), null);
    assert.equal(officialSiteUrl('constructor'), null);
});

test('Duffel flight: facts from the offer; no nonstop claim without Segment Count', () => {
    const offer = {
        "Departure Airport": 'KIX', "Arrival Airport": 'TPE', "Departure Time": '2027-02-22T12:45:00',
        "Arrival Time": '2027-02-22T15:00:00', "Segment Count": 1,
    };
    assert.deepEqual(duffelFlight(offer), flight);
    const old = { "Departure Time": '2027-02-22T12:45:00' };
    assert.equal(duffelFlight(old).stops, null);
    assert.equal(duffelFlight(old).origin, null);
    assert.equal(duffelFlight({ ...offer, "Segment Count": 3 }).stops, '乗り継ぎ2回');
});

const side = (airline, flight_number, price_jpy) => ({ airline, flight_number, price_jpy, seller: 'Kiwi.com' });
const record = (flight_number, marketing_code, extra = {}) => (
    { flight_number, marketing_code, dep: '23:10', arr: '01:30', stops: 0, ...extra }
);
const view = (overrides) => realPairView({
    pair: { cheaper: side('China Airlines', 'CI157', 39509), pricier: side('Japan Airlines', 'JL5103', 101590) },
    entries: [record('JL5103', 'JL'), record('CI157', 'CI', { arr_next_day: true })],
    search: { origin: 'KIX', destination: 'TPE', departureDate: '2027-02-28' },
    date: '2027-02-28',
    operatingCode: 'CI',
    ...overrides,
});

test('real pair: codes, times and the operator are looked up by flight number', () => {
    const result = view();
    assert.deepEqual(result.fares.map((fare) => fare.officialUrl), [
        'https://www.china-airlines.com/jp/jp', 'https://www.jal.co.jp',
    ]);
    assert.equal(result.operatorName, 'China Airlines');
    assert.equal(result.flight.stops, '直行');
    assert.match(contextLine(result.flight), /23:10 → 01:30\(翌日\)/);
});

test('real pair: no entry, no URL and no times; the marketing code is not guessed from the number', () => {
    const result = view({ entries: [] });
    assert.deepEqual(result.fares.map((fare) => fare.officialUrl), [null, null]);
    assert.equal(result.flight.departure, null);
    assert.equal(result.flight.stops, null);
});

test('real pair: operator name falls back to the trust data, and is unknown without an operating code', () => {
    const trust = { airlines: { BR: { name_en: 'EVA Air' } } };
    assert.equal(view({ operatingCode: 'BR', trust }).operatorName, 'EVA Air');
    assert.equal(view({ operatingCode: 'BR' }).operatorName, null);
    assert.equal(view({ operatingCode: null, trust }).operatorName, null);
});

test('search memo: the copied text has plain spaces only, never U+00A0; the shown text has the non-breaking ones', () => {
    for (const [flight, numbers] of [
        [{ date: '2027-02-22', origin: 'KIX', destination: 'TPE', departure: '12:45' }, ['CI157', 'JL5103']],
        [{ date: '2027-02-22' }, [null, 'JL5103']],
    ]) {
        const memo = searchMemo(flight, numbers);
        assert.ok(!memo.copyText.includes('\u00A0'), memo.copyText);
        assert.ok(!/[^\S ]/.test(memo.copyText), 'only U+0020 whitespace');
        assert.ok(memo.text.includes('\u00A0・ '));
        assert.ok(!memo.text.includes(' ・'), 'no breakable space before a dot');
    }
});

test('context line: every dot follows a non-breaking space, so none can start a line', () => {
    const line = contextLine(flight);
    assert.equal(line.split('・').length - 1, 3);
    assert.ok(!line.includes(' ・'));
    assert.equal(line.split('\u00A0・').length - 1, 3);
});
