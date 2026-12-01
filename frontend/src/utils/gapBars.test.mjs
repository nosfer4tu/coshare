import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeGapBars, offerFareLabel } from './gapBars.js';

test('CI157 vs JL5103: shared scale, the pricier fare is 100%', () => {
    assert.deepEqual(computeGapBars(39509, 101590), { cheaperPct: 38.9, gapPct: 61.1, gap: 62081 });
});

test('equal prices: no gap, nothing to draw', () => {
    assert.equal(computeGapBars(39509, 39509), null);
});

test('cheaper above pricier: null', () => {
    assert.equal(computeGapBars(101590, 39509), null);
});

test('missing, NaN, zero, negative or non-finite prices: null', () => {
    for (const bad of [undefined, null, '', 'abc', NaN, 0, -1, Infinity]) {
        assert.equal(computeGapBars(bad, 101590), null, `cheaper ${String(bad)}`);
        assert.equal(computeGapBars(39509, bad), null, `pricier ${String(bad)}`);
    }
});

test('numeric strings (Duffel JPY amounts arrive as strings) count as prices', () => {
    assert.deepEqual(computeGapBars('39509', '101590'), computeGapBars(39509, 101590));
});

test('a tiny gap is still a gap, even when it rounds to 0%', () => {
    assert.deepEqual(computeGapBars(99999, 100000), { cheaperPct: 100, gapPct: 0, gap: 1 });
});

test('offerFareLabel: carrier code plus flight number without leading zeros', () => {
    const offer = { "Owner Airline": "EVA Air", "Owner Airline IATA": "BR", "Marketing Flight Number": "0177" };
    assert.equal(offerFareLabel(offer), 'BR177');
});

test('offerFareLabel: falls back to the airline name when the number or code is absent', () => {
    assert.equal(offerFareLabel({ "Owner Airline": "EVA Air", "Owner Airline IATA": "BR" }), 'EVA Air');
    assert.equal(offerFareLabel({ "Owner Airline": "EVA Air", "Marketing Flight Number": "0177" }), 'EVA Air');
});
