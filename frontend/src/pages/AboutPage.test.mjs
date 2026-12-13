// The About page, rendered to static HTML through Vite's SSR loader.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSsrServer } from '../testing/ssrServer.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ja from '../i18n/locales/ja.js';
import en from '../i18n/locales/en.js';
import pt from '../i18n/locales/pt.js';

const dictionaries = { ja, en, pt };
let server;
let render;

before(async () => {
    server = await createSsrServer();
    const AboutPage = (await server.ssrLoadModule('/src/pages/AboutPage.jsx')).default;
    const { LanguageContext } = await server.ssrLoadModule('/src/i18n/context.js');
    const { MemoryRouter } = await import('react-router-dom');
    render = (lang) => renderToStaticMarkup(
        createElement(LanguageContext.Provider, { value: { lang, setLang: () => {} } },
            createElement(MemoryRouter, { initialEntries: ['/about'] }, createElement(AboutPage))));
});

after(async () => {
    await server.close();
});

const inner = (html, tag) => [...html.matchAll(new RegExp(`<${tag}[ >][^]*?</${tag}>`, 'g'))].map(([match]) => match);
const text = (html) => html.replace(/<[^>]+>/g, '');

test('one h1 and three h2 sections, in each language', () => {
    for (const lang of ['ja', 'en', 'pt']) {
        const d = dictionaries[lang];
        const html = render(lang);
        assert.deepEqual(inner(html, 'h1').map(text), [d['about.title']], lang);
        assert.deepEqual(inner(html, 'h2').map(text), [d['about.what.title'], d['about.how.title'], d['about.price.title']], lang);
        assert.match(html, /<main /, lang);
    }
});

test('the how-to is an ordered list of 3 steps; the price notes are a list of 5', () => {
    for (const lang of ['ja', 'en', 'pt']) {
        const d = dictionaries[lang];
        const html = render(lang);
        const [ol] = inner(html, 'ol');
        assert.deepEqual(inner(ol, 'li').map(text), [1, 2, 3].map((n) => d[`about.how.step${n}`]), lang);
        assert.equal(inner(html, 'ol').length, 1, lang);
        const [ul] = inner(html, 'ul');
        assert.deepEqual(inner(ul, 'li').map(text), [1, 2, 3, 4, 5].map((n) => d[`about.price.item${n}`]), lang);
    }
});

test('the body, the link to /verification and the disclaimer', () => {
    for (const lang of ['ja', 'en', 'pt']) {
        const d = dictionaries[lang];
        const html = render(lang);
        assert.ok(html.includes(`>${d['about.what.body']}</p>`), `${lang}: intro`);
        assert.match(html, new RegExp(`<a [^>]*href="/verification"[^>]*>${d['about.verifyLink']}</a>`), lang);
        assert.ok(html.includes(`>${d['about.disclaimer']}</p>`), `${lang}: disclaimer`);
        assert.match(html, /<p class="about-page__disclaimer">/, lang);
    }
});

test('the shared navbar is on the page, with About as the current page', () => {
    const html = render('en');
    assert.match(html, /<nav class="navbar">/);
    assert.match(html, /<a [^>]*aria-current="page"[^>]*>About<\/a>/);
    assert.doesNotMatch(html, /<h1[^>]*>[^<]*<\/h1>[^]*<h1/);
});

test('the Japanese text is the owner’s wording, and there is no example block when there is no example data', () => {
    const html = render('ja');
    assert.ok(text(html).includes('これを「コードシェア」といいます。'));
    assert.ok(text(html).includes('CoShare.jp は航空券を販売していません。'));
    assert.doesNotMatch(html, /gap-bar|pair-summary/);
});

test('Japanese-only typography is under :lang(ja) in the stylesheet', () => {
    const css = readFileSync(new URL('./AboutPage.css', import.meta.url), 'utf-8');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector, body }));
    const typographic = rules.filter(({ body }) => /word-break|line-break/.test(body));
    assert.ok(typographic.length > 0);
    for (const { selector } of typographic) assert.match(selector, /:lang\(ja\)/, selector.trim());
});
