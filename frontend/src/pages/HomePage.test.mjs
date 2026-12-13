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
        'Osaka → Taipei on Mon, Feb 22, 2027. On EVA Air’s aircraft, you can fly as BR131 for ¥51,100, or as ANA NH5811 for ¥206,510.');
    assert.equal(inner(en, /<p class="home-hero__checked">(.*?)<\/p>/), 'Checked on each airline’s official site on Dec 1');
    assert.match(en, />See this example →</);
    const pt = render('pt');
    assert.equal(inner(pt, /<h1[^>]*>(.*?)<\/h1>/), 'O mesmo avião, mas ¥155,410 de diferença.');
    assert.equal(inner(pt, /<p class="home-hero__sub">(.*?)<\/p>/),
        'Osaka → Taipei em seg., 22 de fev. de 2027. No avião da EVA Air, você voa como BR131 por ¥51,100 ou como ANA NH5811 por ¥206,510.');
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

test('no mode tabs; the three modes in one line, the current one marked, the other two text links', () => {
    for (const [lang, label, names] of [
        ['ja', '調べ方:', ['コードシェア', '価格トレンド', '両方']],
        ['en', 'Search by:', ['Codeshare', 'Price trends', 'Both']],
        ['pt', 'Pesquisar por:', ['Codeshare', 'Tendência de preços', 'Ambos']],
    ]) {
        const html = render(lang);
        assert.doesNotMatch(html, /mode-selector/, lang);
        const [, section] = /<p class="other-modes">(.*?)<\/p>/.exec(html);
        const sep = lang === 'ja' ? '・' : '·';
        assert.equal(plain(section), label + names.join(sep), lang);
        // The default mode is the current one: a span with aria-current, not a button; the other two are buttons.
        assert.match(section, new RegExp(`<span class="other-modes__current" aria-current="true">${names[0]}</span>`), lang);
        assert.equal((section.match(/aria-current/g) ?? []).length, 1, lang);
        assert.equal((section.match(/<button type="button" class="other-modes__link"/g) ?? []).length, 2, lang);
        assert.match(section, new RegExp(`<button[^>]*>${names[1]}</button>`), lang);
        assert.match(section, new RegExp(`<button[^>]*>${names[2]}</button>`), lang);
    }
    assert.ok(render('ja').indexOf('other-modes') < render('ja').indexOf('search-bar'), 'directly above the form');
});

test('the passenger line, with a button that opens the counters in place', () => {
    const html = render('ja');
    assert.match(html, /<span class="search-bar__passengers-summary">大人1名・エコノミー<\/span><span class="search-bar__passengers-sep" aria-hidden="true">[^<]+<\/span><button[^>]*aria-expanded="false"[^>]*>人数・クラスを変える<\/button>/);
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

test('pending: an empty reserved block, no headline (so no fallback flash), the form still in place', () => {
    const html = render('ja', { phase: 'pending', example: null });
    assert.match(html, /home-hero--pending/);
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /home-hero__reserve-text/);
    assert.match(html, /home-hero__reserve-card/);
    assert.doesNotMatch(html, /<h1|同じ飛行機|home-hero__sub|home-hero__cta|price-gap-example/);
    assert.match(html, /search-bar--home/);
    assert.match(html, /other-modes/);
    assert.doesNotMatch(render('ja', { example }), /home-hero--pending|home-hero__reserve/);
    assert.doesNotMatch(render('ja', { example: null }), /home-hero--pending|home-hero__reserve/);
});

test('the reserved blocks have heights from the first breakpoint to the widest, in the stylesheet', () => {
    const css = readFileSync(new URL('./HomePage.css', import.meta.url), 'utf-8');
    for (const cls of ['home-hero__reserve-text', 'home-hero__reserve-card']) {
        assert.ok([...css.matchAll(new RegExp(`\\.${cls}\\s*\\{[^}]*min-height:\\s*(\\d+)px`, 'g'))].length >= 3, cls);
    }
});

test('the headline is a lead and a no-break part in ja, en and pt', () => {
    for (const [lang, lead, gap] of [
        ['ja', '同じ飛行機なのに、', '¥155,410 違う。'],
        ['en', 'Same plane, yet ', '¥155,410 apart.'],
        ['pt', 'O mesmo avião, mas ', '¥155,410 de diferença.'],
    ]) {
        const html = render(lang).replaceAll('￥', '¥');
        assert.ok(html.includes(`<h1 class="home-hero__title">${lead}<wbr/><span class="home-hero__keep">${gap}</span></h1>`), lang);
    }
    const css = readFileSync(new URL('./HomePage.css', import.meta.url), 'utf-8');
    assert.match(css, /\.home-hero__keep\s*\{[^}]*white-space:\s*nowrap/);
});

test('the fallback headline has no no-break part', () => {
    assert.doesNotMatch(render('ja', { example: null }), /home-hero__keep/);
});

test('the passenger line: at 480px and below, two lines and no separator; the separator is hidden from screen readers', () => {
    const css = readFileSync(new URL('../components/search/SearchBar.css', import.meta.url), 'utf-8');
    const block = /@media \(max-width: 480px\) \{(.*?)\n\}/s.exec(css)[1];
    assert.match(block, /\.search-bar__passengers\s*\{[^}]*flex-direction:\s*column/);
    assert.match(block, /\.search-bar__passengers-sep\s*\{[^}]*display:\s*none/);
    for (const lang of ['ja', 'en', 'pt']) assert.match(render(lang), /<span class="search-bar__passengers-sep" aria-hidden="true">[^<]+<\/span>/, lang);
});

test('the route and date are joined by a word in en and pt, by 、 in ja', () => {
    assert.match(plain(render('en')), /Osaka → Taipei on Mon, Feb 22, 2027\./);
    assert.match(plain(render('pt')), /Osaka → Taipei em seg\., 22 de fev\. de 2027\./);
    assert.match(plain(render('ja')), /大阪 → 台北、2027年2月22日\(月\)。/);
});

test('the mode row is directly above the form card, with nothing between them', () => {
    const html = render('ja');
    const row = /<p class="other-modes">.*?<\/p>/s.exec(html);
    assert.ok(row);
    assert.match(html.slice(row.index + row[0].length), /^<div class="search-bar search-bar--home"/);
});
