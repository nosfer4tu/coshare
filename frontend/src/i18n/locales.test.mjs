import { test } from 'node:test';
import assert from 'node:assert/strict';
import ja from './locales/ja.js';
import en from './locales/en.js';
import pt from './locales/pt.js';

const keys = (dictionary) => Object.keys(dictionary).sort();

test('ja, en and pt have exactly the same keys', () => {
    assert.deepEqual(keys(en), keys(ja));
    assert.deepEqual(keys(pt), keys(ja));
});

test('no dictionary has an empty value', () => {
    for (const [lang, dictionary] of Object.entries({ ja, en, pt })) {
        for (const [key, value] of Object.entries(dictionary)) {
            assert.ok(typeof value === 'string' && value.trim() !== '', `${lang} ${key}`);
        }
    }
});
