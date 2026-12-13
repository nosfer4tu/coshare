import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTranslator, translate } from './translate.js';

const dictionaries = {
    ja: { both: '両方', onlyJa: '日本語のみ', greet: '{name}さん、{count}件' },
    en: { both: 'Both', greet: '{count} results for {name}' },
};

test('interpolates {name} placeholders, repeated ones and zero included', () => {
    const t = createTranslator({ ja: { a: '{x}/{x}/{n}' } });
    assert.equal(t('ja', 'a', { x: 'A', n: 0 }), 'A/A/0');
    const u = createTranslator(dictionaries);
    assert.equal(u('en', 'greet', { name: 'Ana', count: 3 }), '3 results for Ana');
});

test('a placeholder without a value stays; replacement text is taken literally', () => {
    const t = createTranslator(dictionaries);
    assert.equal(t('en', 'greet', { count: 1 }), '1 results for {name}');
    assert.equal(t('en', 'greet', { name: '$&', count: 1 }), '1 results for $&');
    assert.equal(t('en', 'greet'), '{count} results for {name}');
});

test('fallback order: current language, then ja, then the key', () => {
    const t = createTranslator(dictionaries);
    assert.equal(t('en', 'both'), 'Both');
    assert.equal(t('en', 'onlyJa'), '日本語のみ');
    assert.equal(t('en', 'nowhere.key'), 'nowhere.key');
    assert.equal(t('fr', 'both'), '両方');
    assert.equal(t('en', 'constructor'), 'constructor');
});

test('the fallback text is interpolated too', () => {
    const t = createTranslator({ ja: { a: '{n}件' }, en: {} });
    assert.equal(t('en', 'a', { n: 2 }), '2件');
});

test('development: one warning per language and missing key', () => {
    const warnings = [];
    const t = createTranslator(dictionaries, { dev: true, warn: (message) => warnings.push(message) });
    t('en', 'both');
    t('en', 'onlyJa');
    t('en', 'onlyJa');
    t('en', 'nowhere');
    t('en', 'nowhere');
    assert.deepEqual(warnings, ['[i18n] missing "onlyJa" in "en"', '[i18n] missing "nowhere" in "en"']);
});

test('outside development nothing is warned', () => {
    const warnings = [];
    const t = createTranslator(dictionaries, { warn: (message) => warnings.push(message) });
    t('en', 'nowhere');
    assert.deepEqual(warnings, []);
});

test('the app translator reads the real dictionaries', () => {
    assert.equal(translate('ja', 'nav.dataValidation'), 'データ検証');
    assert.equal(translate('en', 'nav.dataValidation'), 'Data validation');
    assert.equal(translate('pt', 'nav.dataValidation'), 'Validação dos dados');
});
