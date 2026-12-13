import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlLang, readSavedLanguage, resolveLanguage, saveLanguage } from './language.js';

test('default is ja', () => {
    assert.equal(resolveLanguage(), 'ja');
    assert.equal(resolveLanguage({ search: '', saved: null }), 'ja');
});

test('the saved choice is used', () => {
    assert.equal(resolveLanguage({ search: '', saved: 'en' }), 'en');
    assert.equal(resolveLanguage({ search: '?origin=KIX', saved: 'pt' }), 'pt');
});

test('?lang beats the saved choice', () => {
    assert.equal(resolveLanguage({ search: '?lang=pt', saved: 'en' }), 'pt');
    assert.equal(resolveLanguage({ search: '?origin=KIX&lang=ja', saved: 'en' }), 'ja');
});

test('an invalid ?lang is ignored', () => {
    for (const search of ['?lang=fr', '?lang=pt-BR', '?lang=EN', '?lang=', '?lang']) {
        assert.equal(resolveLanguage({ search, saved: 'en' }), 'en', search);
        assert.equal(resolveLanguage({ search }), 'ja', search);
    }
});

test('an invalid saved value is ignored', () => {
    assert.equal(resolveLanguage({ saved: 'fr' }), 'ja');
    assert.equal(resolveLanguage({ saved: '' }), 'ja');
});

test('html lang mapping', () => {
    assert.equal(htmlLang('ja'), 'ja');
    assert.equal(htmlLang('en'), 'en');
    assert.equal(htmlLang('pt'), 'pt-BR');
    assert.equal(htmlLang('fr'), 'ja');
});

test('storage that is missing or throws does not break reading or saving', () => {
    assert.equal(readSavedLanguage(), null);
    assert.doesNotThrow(() => saveLanguage('en'));
    globalThis.window = { get localStorage() { throw new Error('blocked'); } };
    try {
        assert.equal(readSavedLanguage(), null);
        assert.doesNotThrow(() => saveLanguage('en'));
    } finally {
        delete globalThis.window;
    }
});
