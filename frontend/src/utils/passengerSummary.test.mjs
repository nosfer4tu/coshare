import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passengerSummary } from './passengerSummary.js';
import { translate } from '../i18n/translate.js';

const summary = (lang, adults, children, cabinClass) =>
    passengerSummary({ adults, children, cabinClass }, (key, params) => translate(lang, key, params));

test('ja is the line the top page shows', () => {
    assert.equal(summary('ja', 1, 0, 'economy'), '大人1名・エコノミー');
    assert.equal(summary('ja', 2, 1, 'business'), '大人2名・子供1名・ビジネス');
    assert.equal(summary('ja', 1, 0, 'premium_economy'), '大人1名・プレミアムエコノミー');
});

test('en and pt use their plurals and a comma', () => {
    assert.equal(summary('en', 1, 0, 'economy'), '1 adult, Economy');
    assert.equal(summary('en', 2, 1, 'first'), '2 adults, 1 child, First');
    assert.equal(summary('en', 1, 3, 'economy'), '1 adult, 3 children, Economy');
    assert.equal(summary('pt', 1, 0, 'economy'), '1 adulto, Econômica');
    assert.equal(summary('pt', 2, 2, 'business'), '2 adultos, 2 crianças, Executiva');
});

test('an unknown cabin class is left out', () => {
    assert.equal(summary('ja', 1, 0, 'zzz'), '大人1名');
});
