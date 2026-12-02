import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatMonthDayTime, formatDepartureArrival } from './formatDate.js';

test('formatMonthDayTime: month, day and time as the page writes them', () => {
    assert.equal(formatMonthDayTime('2027-02-22T11:15:00'), '2月22日 11:15');
    assert.equal(formatMonthDayTime('2027-12-05T08:25:00'), '12月5日 08:25');
    assert.equal(formatMonthDayTime('2027-02-23T00:05:00'), '2月23日 00:05');
});

test('formatMonthDayTime: no year, no seconds, no slashes', () => {
    assert.doesNotMatch(formatMonthDayTime('2027-02-22T11:15:00'), /2027|\/|:00$/);
});

test('formatMonthDayTime: the text is read as written, whatever the time zone', () => {
    const saved = process.env.TZ;
    try {
        for (const zone of ['Asia/Tokyo', 'America/Los_Angeles', 'UTC']) {
            process.env.TZ = zone;
            assert.equal(formatMonthDayTime('2027-02-22T23:50:00'), '2月22日 23:50', zone);
        }
    } finally {
        if (saved === undefined) delete process.env.TZ; else process.env.TZ = saved;
    }
});

test('formatMonthDayTime: null for anything that is not a real date-time', () => {
    for (const bad of [null, undefined, '', 'soon', '2027-02-22', '2027-02-30T10:00:00', '2027-13-01T10:00:00']) {
        assert.equal(formatMonthDayTime(bad), null, String(bad));
    }
});

test('formatDepartureArrival: same day drops the arrival date', () => {
    assert.deepEqual(formatDepartureArrival('2027-02-22T09:30:00', '2027-02-22T23:40:00'),
        { departure: '2月22日 09:30', arrival: '23:40' });
});

test('formatDepartureArrival: a different day keeps the arrival date', () => {
    assert.deepEqual(formatDepartureArrival('2027-02-22T09:30:00', '2027-02-23T21:50:00'),
        { departure: '2月22日 09:30', arrival: '2月23日 21:50' });
    assert.deepEqual(formatDepartureArrival('2027-02-28T22:00:00', '2027-03-01T05:10:00'),
        { departure: '2月28日 22:00', arrival: '3月1日 05:10' });
});

test('formatDepartureArrival: a missing or bad end is null, the other end still shows', () => {
    assert.deepEqual(formatDepartureArrival('2027-02-22T09:30:00', null), { departure: '2月22日 09:30', arrival: null });
    assert.deepEqual(formatDepartureArrival(undefined, '2027-02-22T23:40:00'), { departure: null, arrival: '2月22日 23:40' });
    assert.deepEqual(formatDepartureArrival('x', 'y'), { departure: null, arrival: null });
});
