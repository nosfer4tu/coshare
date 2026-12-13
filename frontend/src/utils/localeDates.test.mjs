import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLongDate, formatMonthDayIn } from './localeDates.js';
import { formatDateWithWeekday, formatMonthDay } from './pairSummary.js';
import airportNames, { airportName, airportNamesByLanguage } from '../constants/airportNames.js';
import { airlineDisplayName } from '../constants/airlineNames.js';

test('the long date in three languages', () => {
    assert.equal(formatLongDate('2027-02-22', 'ja'), '2027年2月22日(月)');
    assert.equal(formatLongDate('2027-02-22', 'en'), 'Mon, Feb 22, 2027');
    assert.equal(formatLongDate('2027-02-22', 'pt'), 'seg., 22 de fev. de 2027');
    assert.equal(formatLongDate('2026-12-06', 'pt'), 'dom., 6 de dez. de 2026');
    assert.equal(formatLongDate('2026-12-05', 'en'), 'Sat, Dec 5, 2026');
});

test('the month and day in three languages', () => {
    assert.equal(formatMonthDayIn('2026-12-01', 'ja'), '12月1日');
    assert.equal(formatMonthDayIn('2026-12-01', 'en'), 'Dec 1');
    assert.equal(formatMonthDayIn('2026-12-01', 'pt'), '1 de dez.');
});

test('ja is identical to what the results page shows today, on every day of 2026 to 2028', () => {
    for (let time = Date.UTC(2026, 0, 1); time < Date.UTC(2029, 0, 1); time += 86400000) {
        const iso = new Date(time).toISOString().slice(0, 10);
        assert.equal(formatLongDate(iso, 'ja'), `${iso.slice(0, 4)}年${formatDateWithWeekday(iso)}`, iso);
        assert.equal(formatMonthDayIn(iso, 'ja'), formatMonthDay(iso), iso);
    }
});

test('no time zone can shift the day', () => {
    const before = process.env.TZ;
    try {
        for (const zone of ['Pacific/Kiritimati', 'America/Los_Angeles', 'Asia/Tokyo', 'UTC']) {
            process.env.TZ = zone;
            assert.equal(formatLongDate('2027-02-22', 'en'), 'Mon, Feb 22, 2027', zone);
            assert.equal(formatLongDate('2027-03-01', 'ja'), '2027年3月1日(月)', zone);
        }
    } finally {
        if (before === undefined) delete process.env.TZ; else process.env.TZ = before;
    }
});

test('anything that is not a real date is null, and an unknown language is Japanese', () => {
    for (const value of [null, undefined, '', '2027-02-30', '2027-13-01', '2027/02/22', 'x']) {
        assert.equal(formatLongDate(value, 'en'), null, String(value));
        assert.equal(formatMonthDayIn(value, 'pt'), null, String(value));
    }
    assert.equal(formatLongDate('2027-02-22', 'fr'), '2027年2月22日(月)');
});

test('airport names in three languages; the Japanese map is the one the fare cards read', () => {
    const expected = {
        KIX: ['大阪', 'Osaka', 'Osaka'], TPE: ['台北', 'Taipei', 'Taipei'],
        NRT: ['東京', 'Tokyo', 'Tóquio'], BOM: ['ムンバイ', 'Mumbai', 'Mumbai'],
    };
    for (const [code, [ja, en, pt]] of Object.entries(expected)) {
        assert.equal(airportName(code, 'ja'), ja);
        assert.equal(airportName(code, 'en'), en);
        assert.equal(airportName(code, 'pt'), pt);
        assert.equal(airportNames[code], ja);
    }
    assert.deepEqual(Object.keys(airportNamesByLanguage.en).sort(), Object.keys(airportNames).sort());
    assert.deepEqual(Object.keys(airportNamesByLanguage.pt).sort(), Object.keys(airportNames).sort());
    assert.equal(airportName('XXX', 'en'), 'XXX');
    assert.equal(airportName('KIX'), '大阪');
});

test('airline names: Japanese in ja, the data name in every other language', () => {
    assert.equal(airlineDisplayName('BR', 'EVA Air'), 'エバー航空');
    assert.equal(airlineDisplayName('BR', 'EVA Air', 'ja'), 'エバー航空');
    assert.equal(airlineDisplayName('BR', 'EVA Air', 'en'), 'EVA Air');
    assert.equal(airlineDisplayName('BR', 'EVA Air', 'pt'), 'EVA Air');
    assert.equal(airlineDisplayName('ZZ', 'Other', 'ja'), 'Other');
});
