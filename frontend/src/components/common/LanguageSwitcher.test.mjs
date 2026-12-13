// Renders the switcher (and the provider's first render) to static HTML through Vite's SSR loader.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createSsrServer } from '../../testing/ssrServer.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let server;
let Switcher;
let Provider;
let LanguageContext;

before(async () => {
    server = await createSsrServer();
    Switcher = (await server.ssrLoadModule('/src/components/common/LanguageSwitcher.jsx')).default;
    Provider = (await server.ssrLoadModule('/src/i18n/I18nProvider.jsx')).default;
    LanguageContext = (await server.ssrLoadModule('/src/i18n/context.js')).LanguageContext;
});

after(async () => {
    await server.close();
});

const renderAs = (lang) => renderToStaticMarkup(
    createElement(LanguageContext.Provider, { value: { lang, setLang: () => {} } }, createElement(Switcher)),
);
const options = (html) => [...html.matchAll(/<option([^>]*)>([^<]*)<\/option>/g)].map(([, attributes, name]) => ({
    value: attributes.match(/value="([^"]*)"/)[1],
    name,
    selected: /\sselected=""/.test(attributes),
}));

test('three options, each named in its own language, with the current one selected', () => {
    for (const current of ['ja', 'en', 'pt']) {
        const found = options(renderAs(current));
        assert.deepEqual(found.map((o) => [o.value, o.name]), [['ja', '日本語'], ['en', 'English'], ['pt', 'Português']]);
        assert.deepEqual(found.filter((o) => o.selected).map((o) => o.value), [current]);
    }
});

test('a native select labelled in the current language', () => {
    assert.match(renderAs('ja'), /<select[^>]*aria-label="言語"/);
    assert.match(renderAs('en'), /<select[^>]*aria-label="Language"/);
    assert.match(renderAs('pt'), /<select[^>]*aria-label="Idioma"/);
});

test('server rendering touches no storage and is Japanese', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        get() { throw new Error('localStorage was read'); },
    });
    try {
        const html = renderToStaticMarkup(createElement(Provider, null, createElement(Switcher)));
        assert.match(html, /aria-label="言語"/);
    } finally {
        if (original) Object.defineProperty(globalThis, 'localStorage', original);
        else delete globalThis.localStorage;
    }
});

test('on the client the first render already has the resolved language', () => {
    const saved = { getItem: () => 'en', setItem: () => {} };
    for (const [search, label] of [['', 'Language'], ['?lang=pt', 'Idioma']]) {
        globalThis.window = { location: { search }, localStorage: saved };
        try {
            const html = renderToStaticMarkup(createElement(Provider, null, createElement(Switcher)));
            assert.match(html, new RegExp(`aria-label="${label}"`), search);
        } finally {
            delete globalThis.window;
        }
    }
});
