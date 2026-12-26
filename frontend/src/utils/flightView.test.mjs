import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    bookedFare, closeFlight, fareId, findSelectedFlight, leaveBooking, openFlight, pairFlightKey, realPairFlightKey,
    searchKeyOf, singleFlightKey, startBooking,
} from './flightView.js';

const SEARCH = 'origin=KIX&destination=TPE&departureDate=2027-02-22&passengers=adult&cabinClass=economy&mode=both';
const params = (extra = '') => new URLSearchParams(SEARCH + extra);

const offer = (overrides = {}) => ({
    "Offer ID": "o1", "Owner Airline": "EVA Air", "Owner Airline IATA": "BR", "Operating IATA": "BR",
    "Marketing Flight Number": "0177", "Departure Airport": "KIX", "Arrival Airport": "TPE",
    "Departure Time": "2027-02-22T11:10:00", "First Departure Time": "2027-02-22T11:10:00",
    "Arrival Time": "2027-02-22T13:05:00", "Segment Count": 1, "Total Amount": 38000, "Currency": "JPY",
    ...overrides,
});

test('the search key ignores the flight and the step, so opening a flight is not a new search', () => {
    assert.equal(searchKeyOf(params()), searchKeyOf(params('&flight=x&step=booking-demo&fare=BR177')));
    assert.notEqual(searchKeyOf(params()), searchKeyOf(new URLSearchParams(SEARCH.replace('TPE', 'BOM'))));
});

test('open, book, leave and close change only the flight and the step', () => {
    const opened = openFlight(params(), 'd-1');
    assert.equal(opened.get('flight'), 'd-1');
    const booking = startBooking(opened, 'd-1', 'BR177');
    assert.equal(booking.get('step'), 'booking-demo');
    assert.equal(booking.get('fare'), 'BR177');
    const left = leaveBooking(booking);
    assert.equal(left.get('flight'), 'd-1');
    assert.equal(left.has('step'), false);
    assert.equal(left.has('fare'), false);
    assert.equal(closeFlight(booking).toString(), params().toString());
});

test('keys do not depend on the Offer ID, which changes on every fresh fetch', () => {
    const a = [offer(), offer({ "Offer ID": "o2", "Owner Airline IATA": "NH" })];
    const b = a.map((each) => ({ ...each, "Offer ID": `${each["Offer ID"]}-new` }));
    assert.equal(pairFlightKey(a), pairFlightKey(b));
    assert.equal(singleFlightKey(a[0]), singleFlightKey(b[0]));
});

test('keys tell different flights apart, and Duffel cards from real-price pairs', () => {
    assert.notEqual(singleFlightKey(offer()), singleFlightKey(offer({ "Owner Airline IATA": "NH" })));
    assert.notEqual(pairFlightKey([offer()]), pairFlightKey([offer({ "Departure Airport": "ITM" })]));
    const real = realPairFlightKey({ cheaper: { flight_number: 'BR177' }, pricier: { flight_number: 'NH5833' } });
    assert.equal(real, 'r-BR177-NH5833');
});

test('findSelectedFlight reads a pair card, a single card or a real-price pair; unknown keys give null', () => {
    const pair = [offer(), offer({ "Offer ID": "o2", "Owner Airline": "ANA", "Owner Airline IATA": "NH", "Marketing Flight Number": "5833", "Total Amount": 90000 })];
    const single = offer({ "Offer ID": "o3", "Departure Time": "2027-02-22T15:00:00", "First Departure Time": "2027-02-22T15:00:00" });
    const groups = [pair, [single]];
    assert.deepEqual(findSelectedFlight(pairFlightKey(pair), { groups }).fares.map(fareId), ['BR177', 'NH5833']);
    assert.equal(findSelectedFlight(singleFlightKey(single), { groups }).flight.departure, '15:00');
    const realData = {
        flight_date: '2027-02-22',
        entries: [{ flight_number: 'BR177', dep: '11:10', arr: '13:05', stops: 0, marketing_code: 'BR' }],
        summary: {
            codeshare_pairs: [{
                cheaper: { flight_number: 'BR177', airline: 'EVA Air', price_jpy: 1 },
                pricier: { flight_number: 'NH5833', airline: 'ANA', price_jpy: 2 },
            }],
        },
    };
    const found = findSelectedFlight('r-BR177-NH5833', { groups: [], realData, search: { origin: 'KIX', destination: 'TPE' } });
    assert.equal(found.flight.departure, '11:10');
    assert.deepEqual(found.fares.map(fareId), ['BR177', 'NH5833']);
    assert.equal(found.source, 'real');
    assert.equal(findSelectedFlight('d-gone', { groups }), null);
    assert.equal(findSelectedFlight(null, { groups }), null);
});

test('the chosen fare is read from the URL; an unknown or missing value gives none', () => {
    const pair = [offer(), offer({ "Offer ID": "o2", "Owner Airline": "ANA", "Owner Airline IATA": "NH", "Marketing Flight Number": "5833", "Total Amount": 90000 })];
    const selected = findSelectedFlight(pairFlightKey(pair), { groups: [pair] });
    assert.equal(bookedFare(selected, params('&fare=NH5833')).price, 90000);
    assert.equal(bookedFare(selected, params('&fare=XX1')), null);
    assert.equal(bookedFare(selected, params()), null);
    assert.equal(bookedFare(null, params('&fare=NH5833')), null);
});

test('a fare without a flight number is named by its airline code', () => {
    assert.equal(fareId({ flightNumber: null, airlineCode: 'BR', airline: 'EVA Air' }), 'BR');
    assert.equal(fareId({ flightNumber: null, airlineCode: null, airline: 'EVA Air' }), 'EVA Air');
});

test('a connection ends at the searched destination, not at its first stop, and names no operator', () => {
    const connection = offer({ "Segment Count": 2, "Arrival Airport": "SGN" });
    const found = findSelectedFlight(singleFlightKey(connection), { groups: [[connection]], search: { destination: 'BOM' } });
    assert.equal(found.flight.destination, 'BOM');
    assert.equal(found.operator, null);
});
