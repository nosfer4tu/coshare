import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchSummary } from './resultsHeader.js';

test('searchSummary: the date line carries the year', () => {
    assert.deepEqual(searchSummary('2027-02-22', 1, 0, 'economy'), {
        date: '2027年2月22日(月)', details: ['大人1名', 'エコノミー'],
    });
});
