// The top page, rendered to static HTML through Vite's SSR loader.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSsrServer } from '../testing/ssrServer.mjs';
import { example } from '../testing/exampleFixture.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let server;
let render;

before(async () => {
    server = await createSsrServer();
    const HomePage = (await server.ssrLoadModule('/src/pages/HomePage.jsx')).default;
    const { LanguageContext } = await server.ssrLoadModule('/src/i18n/context.js');
    const { MemoryRouter } = await import('react-router-dom');
    render = (lang, props = { example }) => renderToStaticMarkup(
        createElement(LanguageContext.Provider, { value: { lang, setLang: () => {} } },
            createElement(MemoryRouter, { initialEntries: ['/'] }, createElement(HomePage, props))));
});

after(async () => {
    await server.close();
});

const plain = (html) => html.replace(/<wbr\/?>/g, '').replace(/<[^>]+>/g, '').replaceAll('￥', '¥');
const inner = (html, pattern) => plain(pattern.exec(html)?.[1] ?? '');
const URL_OF_EXAMPLE = '/results?origin=KIX&amp;destination=TPE&amp;departureDate=2027-02-22&amp;passengers=adult&amp;cabinClass=economy&amp;mode=codeshare';

test('ja: the headline, the sentence, the check date and the button, from the example', () => {
    const html = render('ja');
    assert.equal(inner(html, /<h1[^>]*>(.*?)<\/h1>/), '同じ飛行機なのに、¥155,410 違う。');
    assert.equal(inner(html, /<p class="home-hero__sub">(.*?)<\/p>/),
        '大阪 → 台北、2027年2月22日(月)。エバー航空の飛行機に、BR131 なら ¥51,100、ANAの便名 NH5811 なら ¥206,510 で乗れます。');
    assert.equal(inner(html, /<p class="home-hero__checked">(.*?)<\/p>/), '各航空会社の公式サイトで12月1日に確認');
    assert.ok(html.includes(`<a class="home-hero__cta" href="${URL_OF_EXAMPLE}" data-discover="true">この例を見る →</a>`));
    // A break is allowed after the comma, and only there.
    assert.match(html, /<h1[^>]*>同じ飛行機なのに、<wbr\/?>/);
});

test('en and pt: the same sentences in their language, airline names from the data', () => {
    const en = render('en');
    assert.equal(inner(en, /<h1[^>]*>(.*?)<\/h1>/), 'Same plane, yet ¥155,410 apart.');
    assert.equal(inner(en, /<p class="home-hero__sub">(.*?)<\/p>/),
        'Osaka → Taipei, Mon, Feb 22, 2027. On EVA Air’s aircraft, you can fly as BR131 for ¥51,100, or as ANA NH5811 for ¥206,510.');
    assert.equal(inner(en, /<p class="home-hero__checked">(.*?)<\/p>/), 'Checked on each airline’s official site on Dec 1');
    assert.match(en, />See this example →</);
    const pt = render('pt');
    assert.equal(inner(pt, /<h1[^>]*>(.*?)<\/h1>/), 'O mesmo avião, mas ¥155,410 de diferença.');
    assert.equal(inner(pt, /<p class="home-hero__sub">(.*?)<\/p>/),
        'Osaka → Taipé, seg., 22 de fev. de 2027. No avião da EVA Air, você voa como BR131 por ¥51,100 ou como ANA NH5811 por ¥206,510.');
    assert.equal(inner(pt, /<p class="home-hero__checked">(.*?)<\/p>/), 'Conferido no site oficial de cada companhia em 1 de dez.');
});

test('the example card is in the page, with the flight numbers as the bar labels', () => {
    const html = render('ja');
    assert.match(html, /<figcaption class="price-gap-example__caption">エバー航空の同じ飛行機<\/figcaption>/);
    assert.match(html, />BR131</);
    assert.match(html, />NH5811</);
    assert.match(html, />差額 (¥|￥)155,410</);
    assert.ok(html.indexOf('home-hero__text') < html.indexOf('home-hero__example'), 'the text, then the card');
    assert.ok(html.indexOf('home-hero__example') < html.indexOf('search-bar'), 'the card, then the form');
    assert.match(html, /home-hero--with-example/);
});

test('no check date: the line is left out; no example: the fallback headline alone', () => {
    const undated = render('ja', { example: { ...example, checkedOn: null } });
    assert.doesNotMatch(undated, /home-hero__checked/);
    assert.match(undated, /home-hero__sub/);

    for (const [lang, headline] of [
        ['ja', '同じ飛行機でも、便名で価格が変わる。'],
        ['en', 'Same plane, different price depending on the flight number.'],
        ['pt', 'O mesmo avião, preços diferentes conforme o número de voo.'],
    ]) {
        const html = render(lang, { example: null });
        assert.equal(inner(html, /<h1[^>]*>(.*?)<\/h1>/), headline, lang);
        assert.doesNotMatch(html, /home-hero__sub|home-hero__checked|home-hero__cta|home-hero__example|price-gap-example|gap-bar|home-hero--with-example/, lang);
        assert.match(html, /<form|search-bar--home/, lang);
    }
});

test('the old centred headline and subtitle are gone', () => {
    const html = render('ja');
    assert.doesNotMatch(html, /賢く飛ぼう|予約する便名で価格は変わる|home-page__title|home-page__subtitle|home-page__hero/);
    assert.equal((html.match(/<h1/g) ?? []).length, 1);
});

test('no mode tabs; the two other modes are text links, in ja, en and pt', () => {
    for (const [lang, label, links] of [
        ['ja', 'ほかの調べ方:', ['価格トレンド', '両方']],
        ['en', 'Other ways to search:', ['Price trends', 'Both']],
        ['pt', 'Outras formas de buscar:', ['Tendência de preços', 'Ambos']],
    ]) {
        const html = render(lang);
        assert.doesNotMatch(html, /mode-selector/, lang);
        const [, section] = /<p class="other-modes">(.*?)<\/p>/.exec(html);
        assert.equal(plain(section), label + links.join(''), lang);
        assert.equal((section.match(/<button type="button" class="other-modes__link"/g) ?? []).length, 2, lang);
    }
    assert.doesNotMatch(plain(/<p class="other-modes">(.*?)<\/p>/.exec(render('ja'))[1]), /コードシェア/);
    assert.ok(render('ja').indexOf('search-bar') < render('ja').indexOf('other-modes'), 'below the form');
});

test('the passenger line, with a button that opens the counters in place', () => {
    const html = render('ja');
    assert.match(html, /<span class="search-bar__passengers-summary">大人1名・エコノミー<\/span> ・ <button[^>]*aria-expanded="false"[^>]*>人数・クラスを変える<\/button>/);
    assert.match(html, /<button type="button" class="search-bar__passengers-toggle" aria-expanded="false" aria-controls="([^"]+)"/);
    const id = /aria-controls="([^"]+)"/.exec(html)[1];
    assert.match(html, new RegExp(`<div id="${id.replace(/:/g, ':')}" class="search-bar__row" hidden="">`));
    assert.match(plain(render('en')), /1 adult, Economy · Change passengers and class/);
});

test('the search button sits in the first row, beside the date', () => {
    const html = render('ja');
    const main = /<div class="search-bar__row search-bar__row--main">(.*?)<p class="search-bar__passengers">/s.exec(html)[1];
    assert.match(main, /type="date"[^]*search-bar__submit/);
    assert.match(main, />検索<\/button>/);
});

test('every string comes from the dictionaries: no Japanese on the en and pt pages beyond the nav-free parts', () => {
    const jp = /[぀-ヿ一-鿿]/;
    for (const lang of ['en', 'pt']) {
        const html = render(lang);
        const body = html.slice(html.indexOf('home-page'));
        assert.doesNotMatch(plain(body), jp, lang);
        assert.doesNotMatch(body.replace(/<[^>]+placeholder="[^"]*"/g, ''), jp, lang);
    }
});

test('the home page source keeps no Japanese text of its own', () => {
    for (const file of ['HomePage.jsx', '../components/search/SearchBar.jsx', '../components/search/SearchModeSelector.jsx', '../components/search/OtherModes.jsx']) {
        const text = readFileSync(new URL(file, import.meta.url), 'utf-8').replace(/\/\/.*$/gm, '').replace(/\/\*[^]*?\*\//g, '');
        assert.doesNotMatch(text.replace(/\{\/\*.*?\*\/\}/g, ''), /[぀-ヿ一-鿿]/, file);
    }
});
