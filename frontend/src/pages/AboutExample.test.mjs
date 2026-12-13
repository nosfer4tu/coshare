// The price-gap example on the About page, rendered through Vite's SSR loader.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createSsrServer } from '../testing/ssrServer.mjs';
import { example } from '../testing/exampleFixture.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let server;
let render;

before(async () => {
    server = await createSsrServer();
    const AboutPage = (await server.ssrLoadModule('/src/pages/AboutPage.jsx')).default;
    const { LanguageContext } = await server.ssrLoadModule('/src/i18n/context.js');
    const { MemoryRouter } = await import('react-router-dom');
    render = (lang, props) => renderToStaticMarkup(
        createElement(LanguageContext.Provider, { value: { lang, setLang: () => {} } },
            createElement(MemoryRouter, { initialEntries: ['/about'] }, createElement(AboutPage, props))));
});

after(async () => {
    await server.close();
});

const h2 = (html) => [...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map(([, text]) => text);
const plain = (html) => html.replace(/<[^>]+>/g, '').replaceAll('￥', '¥');

test('with an example: an h2 after the first section, the card, and the line', () => {
    for (const [lang, title, line, headings] of [
        ['ja', '例', '同じ飛行機に、¥155,410の差。', ['このサイトでわかること', '例', '使い方', '価格について']],
        ['en', 'Example', 'Same plane, ¥155,410 apart.', ['What you can find here', 'Example', 'How to use it', 'About the prices']],
        ['pt', 'Exemplo', 'O mesmo avião, ¥155,410 de diferença.', ['O que você encontra aqui', 'Exemplo', 'Como usar', 'Sobre os preços']],
    ]) {
        const html = render(lang, { example });
        assert.deepEqual(h2(html), headings, lang);
        assert.ok(h2(html).includes(title));
        const section = /<h2[^>]*>[^<]*<\/h2>(<figure.*?<\/figure>.*?)<\/section>/s.exec(html.slice(html.indexOf(`>${title}</h2>`) - 40))[1];
        assert.match(section, /class="gap-bar"/, lang);
        assert.match(section, />BR131</, lang);
        assert.match(section, />NH5811</, lang);
        assert.equal(plain(section.slice(section.indexOf('</figure>'))), line, lang);
    }
});

test('without an example (none found, still loading, or failed) the section is not there', () => {
    for (const props of [{ example: null }, {}]) {
        const html = render('ja', props);
        assert.deepEqual(h2(html), ['このサイトでわかること', '使い方', '価格について']);
        assert.doesNotMatch(html, /gap-bar|price-gap-example|同じ飛行機に、/);
    }
});
