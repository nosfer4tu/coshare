import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchSummary } from './resultsHeader.js';

test('searchSummary: the date line carries the year', () => {
    assert.equal(searchSummary('2027-02-22', 1, 0, 'economy'), '2027年2月22日(月)\u00A0・ 大人1名\u00A0・ エコノミー');
});
