// Dates, times, stops and the arrival marker on the fare cards, in ja, en and pt. Cards show no year,
// except the IOSA expiry, which keeps it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatFullDateIn, formatMonthDayWeekday } from './localeDates.js';
import { formatDepartureArrival, formatMonthDayTime } from './formatDate.js';
import { connectionLabel, formatFlightNumber, formatPoint } from './flightDetails.js';
import { arrivalMarker, airportLabel, formatDateWithWeekday } from './pairSummary.js';
import { buildTrustView } from './airlineTrust.js';

test('month, day and weekday without a year', () => {
    assert.equal(formatMonthDayWeekday('2027-02-22', 'ja'), '2月22日(月)');
    assert.equal(formatMonthDayWeekday('2027-02-22', 'en'), 'Mon, Feb 22');
    assert.equal(formatMonthDayWeekday('2027-02-22', 'pt'), 'seg., 22 de fev.');
    assert.equal(formatDateWithWeekday('2027-02-22', 'pt'), 'seg., 22 de fev.');
    assert.equal(formatDateWithWeekday('2027-02-22'), '2月22日(月)');
    for (const lang of ['ja', 'en', 'pt']) assert.equal(formatMonthDayWeekday('2027-02-30', lang), null);
});

test('the full date with its year', () => {
    assert.equal(formatFullDateIn('2027-04-29', 'ja'), '2027年4月29日');
    assert.equal(formatFullDateIn('2027-04-29', 'en'), 'Apr 29, 2027');
    assert.equal(formatFullDateIn('2027-04-29', 'pt'), '29 de abr. de 2027');
});

test('single-flight date and time: 24-hour in every language, no year', () => {
    assert.equal(formatMonthDayTime('2027-02-22T09:30:00', 'ja'), '2月22日 09:30');
    assert.equal(formatMonthDayTime('2027-02-22T09:30:00', 'en'), 'Feb 22 09:30');
    assert.equal(formatMonthDayTime('2027-02-22T21:05:00', 'pt'), '22 de fev. 21:05');
    assert.equal(formatMonthDayTime('nope', 'en'), null);
    assert.deepEqual(formatDepartureArrival('2027-02-22T09:30:00', '2027-02-22T23:40:00', 'en'), { departure: 'Feb 22 09:30', arrival: '23:40' });
    assert.deepEqual(formatDepartureArrival('2027-02-22T21:00:00', '2027-02-23T01:10:00', 'pt'), { departure: '22 de fev. 21:00', arrival: '23 de fev. 01:10' });
    assert.deepEqual(formatDepartureArrival('2027-02-22T21:00:00', '2027-02-23T01:10:00'), { departure: '2月22日 21:00', arrival: '2月23日 01:10' });
});

test('stops: nonstop gives no label, the count goes in as a parameter', () => {
    const offer = (n) => ({ 'Segment Count': n });
    assert.equal(connectionLabel(offer(1), 'en'), null);
    assert.equal(connectionLabel({}, 'pt'), null);
    assert.deepEqual([2, 3].map((n) => connectionLabel(offer(n), 'ja')), ['乗り継ぎ1回', '乗り継ぎ2回']);
    assert.deepEqual([2, 3, 4].map((n) => connectionLabel(offer(n), 'en')), ['1 stop', '2 stops', '3 stops']);
    assert.deepEqual([2, 3, 4].map((n) => connectionLabel(offer(n), 'pt')), ['1 conexão', '2 conexões', '3 conexões']);
});

test('the arrival marker: next day, a later date, none on the same day', () => {
    const flight = (arrivalDate) => ({ date: '2027-02-22', arrivalDate });
    assert.equal(arrivalMarker(flight('2027-02-22'), 'en'), '');
    assert.equal(arrivalMarker(flight('2027-02-23'), 'ja'), '(翌日)');
    assert.equal(arrivalMarker(flight('2027-02-23'), 'en'), '(+1 day)');
    assert.equal(arrivalMarker(flight('2027-02-23'), 'pt'), '(+1 dia)');
    assert.equal(arrivalMarker(flight('2027-02-24'), 'en'), '(Feb 24)');
    assert.equal(arrivalMarker(flight('2027-02-24'), 'pt'), '(24 de fev.)');
});

test('flight numbers: the name follows in full-width brackets in ja, ordinary ones otherwise', () => {
    assert.equal(formatFlightNumber('NH', '0829', 'ANA'), 'NH829（ANA）');
    assert.equal(formatFlightNumber('NH', '0829', 'ANA', 'ja'), 'NH829（ANA）');
    assert.equal(formatFlightNumber('NH', '0829', 'ANA', 'en'), 'NH829 (ANA)');
    assert.equal(formatFlightNumber('NH', '0829', undefined, 'pt'), 'NH829');
    assert.equal(formatFlightNumber('NH', null, 'ANA', 'en'), null);
    assert.equal(formatPoint('KIX', '2027-02-22T10:55:00', 'en'), 'KIX Feb 22 10:55');
    assert.equal(formatPoint('KIX', '2027-02-22T10:55:00', 'pt'), 'KIX 22 de fev. 10:55');
});

test('airport labels: ja names with brackets, en and pt names with a space', () => {
    assert.equal(airportLabel('KIX'), '大阪(KIX)');
    assert.equal(airportLabel('KIX', 'en'), 'Osaka (KIX)');
    assert.equal(airportLabel('TPE', 'pt'), 'Taipei (TPE)');
    assert.equal(airportLabel('ZZZ', 'en'), 'ZZZ');
});

test('the IOSA expiry keeps its year in every language', () => {
    const entry = { iosa: { status: 'registered', expires: '2027-04-29' } };
    const today = new Date(2026, 11, 15);
    assert.equal(buildTrustView(entry, today, 'ja').iosa.text, '国際安全監査(IOSA)に登録 ・ 2027年4月29日まで');
    assert.equal(buildTrustView(entry, today, 'en').iosa.text, 'IOSA safety audit registered · until Apr 29, 2027');
    assert.equal(buildTrustView(entry, today, 'pt').iosa.text, 'Registro na auditoria de segurança IOSA · até 29 de abr. de 2027');
});
