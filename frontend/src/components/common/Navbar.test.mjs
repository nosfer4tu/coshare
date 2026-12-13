// The shared navbar, rendered to static HTML through Vite's SSR loader.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSsrServer } from '../../testing/ssrServer.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ja from '../../i18n/locales/ja.js';
import en from '../../i18n/locales/en.js';
import pt from '../../i18n/locales/pt.js';

const dictionaries = { ja, en, pt };
let server;
let render;

before(async () => {
    server = await createSsrServer();
    const Navbar = (await server.ssrLoadModule('/src/components/common/Navbar.jsx')).default;
    const { LanguageContext } = await server.ssrLoadModule('/src/i18n/context.js');
    // The same react-router instance the components get from Vite's SSR loader.
    const { MemoryRouter } = await import('react-router-dom');
    render = (lang, path = '/') => renderToStaticMarkup(
        createElement(LanguageContext.Provider, { value: { lang, setLang: () => {} } },
            createElement(MemoryRouter, { initialEntries: [path] }, createElement(Navbar))));
});

after(async () => {
    await server.close();
});

const links = (html) => [...html.matchAll(/<a ([^>]*)>(.*?)<\/a>/g)].map(([, attributes, inner]) => ({
    href: attributes.match(/href="([^"]*)"/)[1],
    current: /aria-current="page"/.test(attributes),
    text: inner.replace(/<[^>]+>/g, ''),
}));

test('brand, About, Data validation, then the language select, in each language', () => {
    for (const lang of ['ja', 'en', 'pt']) {
        const html = render(lang);
        assert.deepEqual(links(html).map(({ href, text }) => [href, text]), [
            ['/', 'CoShare.jp'],
            ['/about', dictionaries[lang]['nav.about']],
            ['/verification', dictionaries[lang]['nav.dataValidation']],
        ], lang);
        assert.ok(html.indexOf('/verification') < html.indexOf('<select'), `${lang}: select after the links`);
        assert.match(html, new RegExp(`<select[^>]*aria-label="${dictionaries[lang]['lang.label']}"`));
    }
    assert.equal(dictionaries.ja['nav.about'], 'このサイトについて');
    assert.equal(dictionaries.en['nav.about'], 'About');
    assert.equal(dictionaries.pt['nav.about'], 'Sobre o site');
});

test('the wordmark is CoShare with a separate .jp, and the logo mark is hidden from assistive tech', () => {
    const html = render('ja');
    assert.match(html, /<span class="navbar__wordmark">CoShare<span class="navbar__tld">\.jp<\/span><\/span>/);
    assert.match(html, /<span class="navbar__mark" aria-hidden="true">/);
    assert.equal((html.match(/aria-hidden="true"/g) ?? []).length, 1);
    assert.ok(html.indexOf('navbar__mark') < html.indexOf('navbar__wordmark'), 'mark before the wordmark');
    assert.doesNotMatch(html, /<img|<svg/);
});

test('aria-current="page" marks the current page only', () => {
    const current = (path) => links(render('ja', path)).filter((link) => link.current).map((link) => link.href);
    assert.deepEqual(current('/about'), ['/about']);
    assert.deepEqual(current('/verification'), ['/verification']);
    assert.deepEqual(current('/'), []);
    assert.deepEqual(current('/results'), []);
});

test('there is no tagline, in the markup or the stylesheet', () => {
    for (const lang of ['ja', 'en', 'pt']) {
        const html = render(lang);
        assert.doesNotMatch(html, /tagline|同じ便、なぜ価格が違う/);
    }
    const css = readFileSync(new URL('./NavBar.css', import.meta.url), 'utf-8');
    assert.doesNotMatch(css, /tagline|max-width:\s*480px/);
});
