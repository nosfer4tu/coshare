// The search form in its two variants, in three languages.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSsrServer } from '../../testing/ssrServer.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let server;
let render;
let renderModes;

before(async () => {
    server = await createSsrServer();
    const SearchBar = (await server.ssrLoadModule('/src/components/search/SearchBar.jsx')).default;
    const Modes = (await server.ssrLoadModule('/src/components/search/SearchModeSelector.jsx')).default;
    const { LanguageContext } = await server.ssrLoadModule('/src/i18n/context.js');
    const wrap = (lang, child) => createElement(LanguageContext.Provider, { value: { lang, setLang: () => {} } }, child);
    const noop = () => {};
    const props = {
        origin: '', setOrigin: noop, destination: '', setDestination: noop, departureDate: '', setDepartureDate: noop,
        adults: 1, setAdults: noop, children: 0, setChildren: noop, cabinClass: 'economy', setCabinClass: noop, onSearch: noop,
    };
    render = (lang, extra = {}) => renderToStaticMarkup(wrap(lang, createElement(SearchBar, { ...props, ...extra })));
    renderModes = (lang) => renderToStaticMarkup(wrap(lang, createElement(Modes, { mode: 'codeshare', onModeChange: noop })));
});

after(async () => {
    await server.close();
});

const text = (html) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

test('results-page form (no variant): the two rows it always had, in Japanese', () => {
    const html = render('ja');
    assert.doesNotMatch(html, /search-bar--home|passengers/);
    const rows = html.split('<div class="search-bar__row">').slice(1);
    assert.equal(rows.length, 2);
    assert.match(rows[0], /出発地[^]*目的地[^]*出発日/);
    assert.doesNotMatch(rows[0], /search-bar__submit/);
    assert.match(rows[1], /大人（18歳以上）[^]*子供（0〜17歳）[^]*座席クラス[^]*search-bar__submit/);
    assert.match(html, /placeholder="例：東京、NRT"/);
    assert.match(html, /placeholder="例：ロサンゼルス、LAX"/);
    assert.match(html, /<option value="economy" selected="">エコノミー<\/option><option value="premium_economy">プレミアムエコノミー<\/option><option value="business">ビジネス<\/option><option value="first">ファースト<\/option>/);
    assert.match(html, />検索<\/button>/);
});

test('every label, placeholder and option in en and pt', () => {
    const en = render('en');
    assert.match(en, /placeholder="e\.g\. Tokyo, NRT"/);
    assert.match(en, /placeholder="e\.g\. Los Angeles, LAX"/);
    for (const word of ['Origin', 'Destination', 'Departure date', 'Adults \\(18\\+\\)', 'Children \\(0–17\\)', 'Cabin class', 'Search', 'Premium economy']) {
        assert.match(en, new RegExp(`>${word}<`), word);
    }
    const pt = render('pt');
    assert.match(pt, /placeholder="ex\.: Tóquio, NRT"/);
    for (const word of ['Origem', 'Destino', 'Data de ida', 'Adultos \\(18 anos ou mais\\)', 'Crianças \\(0 a 17 anos\\)', 'Classe', 'Buscar', 'Premium econômica', 'Executiva']) {
        assert.match(pt, new RegExp(`>${word}<`), word);
    }
    for (const html of [en, pt]) assert.doesNotMatch(text(html), /[぀-ヿ一-鿿]/);
});

test('the counter buttons have names', () => {
    assert.match(render('ja'), /aria-label="大人を減らす"[^>]*>−<[^]*aria-label="大人を増やす"[^>]*>\+</);
    assert.match(render('en'), /aria-label="Fewer children"/);
    assert.match(render('pt'), /aria-label="Mais adultos"/);
});

test('home variant: search beside the date, passengers folded, counters still in the markup but hidden', () => {
    const html = render('ja', { variant: 'home' });
    assert.match(html, /class="search-bar search-bar--home"/);
    assert.match(html, /大人1名・エコノミー/);
    assert.match(html, /hidden=""/);
    assert.match(html, /大人（18歳以上）/);
    assert.equal((html.match(/search-bar__submit/g) ?? []).length, 1);
});

test('mode selector: the three tabs of the results page, in each language', () => {
    assert.match(renderModes('ja'), /mode-selector__btn mode-selector__btn--active">コードシェア<\/button><button class="mode-selector__btn ">価格トレンド<\/button><button class="mode-selector__btn ">両方<\/button>/);
    assert.equal(text(renderModes('en')), '|Codeshare|Price trends|Both|');
    assert.equal(text(renderModes('pt')), '|Codeshare|Tendência de preços|Ambos|');
});

test('the closed passengers panel really is closed: the row rule must not beat the hidden attribute', () => {
    const css = readFileSync(new URL('./SearchBar.css', import.meta.url), 'utf-8');
    assert.match(css, /\.search-bar__row\[hidden\]\s*\{\s*display:\s*none;/);
});
