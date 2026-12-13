import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    htmlLang, readSavedLanguage, resolveLanguage, saveLanguage, searchWithLanguage, syncLanguageInUrl,
} from './language.js';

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

test('searchWithLanguage: a present ?lang is updated, other parameters are kept in order', () => {
    assert.equal(searchWithLanguage('?lang=en', 'pt'), '?lang=pt');
    assert.equal(searchWithLanguage('?origin=KIX&lang=en&destination=TPE&mode=codeshare', 'ja'),
        '?origin=KIX&lang=ja&destination=TPE&mode=codeshare');
    assert.equal(searchWithLanguage('?departureDate=2027-02-22&passengers=adult%2Cchild&lang=fr', 'en'),
        '?departureDate=2027-02-22&passengers=adult%2Cchild&lang=en');
});

test('searchWithLanguage: an absent ?lang is not added', () => {
    for (const search of ['', '?', '?origin=KIX', '?language=en&xlang=pt']) {
        assert.equal(searchWithLanguage(search, 'pt'), search);
    }
    assert.equal(searchWithLanguage(undefined, 'pt'), '');
});

test('syncLanguageInUrl: replaces in place, keeping path, hash and history.state', () => {
    const calls = [];
    const state = { idx: 2, key: 'abc', usr: { origin: 'KIX' } };
    globalThis.window = {
        location: { pathname: '/results', search: '?origin=KIX&lang=en', hash: '#top' },
        history: { state, replaceState: (...args) => calls.push(args) },
    };
    try {
        syncLanguageInUrl('pt');
        assert.deepEqual(calls, [[state, '', '/results?origin=KIX&lang=pt#top']]);
        assert.equal(calls[0][0], state);
    } finally {
        delete globalThis.window;
    }
});

test('syncLanguageInUrl: no ?lang means no call, and a missing or refusing window is harmless', () => {
    const calls = [];
    globalThis.window = {
        location: { pathname: '/', search: '?origin=KIX', hash: '' },
        history: { state: null, replaceState: (...args) => calls.push(args) },
    };
    try {
        syncLanguageInUrl('pt');
        assert.deepEqual(calls, []);
        globalThis.window.location.search = '?lang=en';
        globalThis.window.history.replaceState = () => { throw new Error('refused'); };
        assert.doesNotThrow(() => syncLanguageInUrl('pt'));
    } finally {
        delete globalThis.window;
    }
    assert.doesNotThrow(() => syncLanguageInUrl('pt'));
});
