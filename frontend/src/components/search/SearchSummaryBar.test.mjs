// The results page's collapsed search bar, rendered to static HTML via Vite's SSR loader (no DOM).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createSsrServer } from '../../testing/ssrServer.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let server;
let SearchBar;
let SearchSummaryBar;

before(async () => {
    server = await createSsrServer();
    ({ default: SearchSummaryBar } = await server.ssrLoadModule('/src/components/search/SearchSummaryBar.jsx'));
    ({ default: SearchBar } = await server.ssrLoadModule('/src/components/search/SearchBar.jsx'));
});

after(async () => {
    await server.close();
});

const submitted = {
    origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22', passengers: 'adult', cabinClass: 'economy',
    mode: 'codeshare',
};

// The form fields as ResultsPage would pass them; `live` is what is typed but not yet searched.
const form = (live = {}) => createElement(SearchBar, {
    origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22', adults: 1, children: 0, cabinClass: 'economy',
    ...live,
});

const render = (params = {}, { live, ...props } = {}) => renderToStaticMarkup(
    createElement(SearchSummaryBar,
        { searchParams: new URLSearchParams({ ...submitted, ...params }), ...props },
        () => form(live)),
);

const route = (html) => /<h1[^>]*>(.*?)<\/h1>/.exec(html)[1].replace(/<[^>]+>/g, '');
const factsHtml = (html) => /<p class="search-summary__facts">(.*?)<\/p>/.exec(html)[1];
// The line's text, without the elements that let it break.
const facts = (html) => factsHtml(html).replace(/<[^>]+>/g, '');
const toggle = (html) => /<button[^>]*class="search-summary__toggle"[^>]*>.*?<\/button>/.exec(html)[0];
const panel = (html) => /<div[^>]*class="search-summary__panel"[^>]*>/.exec(html)[0];

test('collapsed by default: the panel with the form is hidden', () => {
    const html = render();
    assert.match(panel(html), / hidden=""/);
    assert.match(toggle(html), /aria-expanded="false"/);
    assert.match(toggle(html), />条件を変える</);
    assert.doesNotMatch(toggle(html), /とじる/);
});

test('expanded: the panel is shown, aria-expanded is true and the label is とじる', () => {
    const html = render({}, { initialExpanded: true });
    assert.doesNotMatch(panel(html), /hidden/);
    assert.match(toggle(html), /aria-expanded="true"/);
    assert.match(toggle(html), />とじる</);
    assert.doesNotMatch(toggle(html), /条件を変える/);
});

test('aria-controls names the panel, and the toggle is not a submit button', () => {
    for (const initialExpanded of [false, true]) {
        const html = render({}, { initialExpanded });
        const id = /aria-controls="([^"]+)"/.exec(toggle(html))[1];
        assert.ok(panel(html).includes(`id="${id}"`), `panel has id ${id}`);
        assert.match(toggle(html), /type="button"/);
    }
});

test('exactly one h1, the route, named like the fare cards', () => {
    const html = render();
    assert.equal(html.match(/<h1/g).length, 1);
    assert.equal(route(html), '大阪(KIX) → 台北(TPE)');
    assert.equal(route(render({ origin: 'NRT', destination: 'BOM' })), '東京(NRT) → ムンバイ(BOM)');
});

test('summary line, adults only: date with year, adults, cabin; no children and no mode', () => {
    const html = render();
    assert.equal(facts(html), '2027年2月22日(月) ・ 大人1名 ・ エコノミー');
    assert.doesNotMatch(facts(html), /子供|コードシェア|両方/);
});

test('summary line with children, and the submitted cabin class', () => {
    const html = render({ passengers: 'adult,adult,child', cabinClass: 'business' });
    assert.equal(facts(html), '2027年2月22日(月) ・ 大人2名 ・ 子供1名 ・ ビジネス');
});

test('summary line: each item is one unit, and the separator after the date stands alone', () => {
    const html = factsHtml(render({ passengers: 'adult,child' }));
    const items = [...html.matchAll(/class="search-summary__item[^"]*">([^<]+)</g)].map((match) => match[1]);
    assert.deepEqual(items, ['2027年2月22日(月)', '大人1名', '子供1名', 'エコノミー']);
    assert.match(html, /<span class="search-summary__date-separator">\u00A0・ <\/span><span class="search-summary__details">/);
});

test('unknown airport code is shown alone', () => {
    assert.equal(route(render({ destination: 'LAX' })), '大阪(KIX) → LAX');
});

test('the bar shows the submitted search, not the fields being edited', () => {
    const typing = {
        origin: 'NR', destination: 'BOM', departureDate: '2027-03-01', adults: 3, children: 2, cabinClass: 'first',
    };
    const html = render({}, { live: typing, initialExpanded: true });
    assert.match(html, /value="2027-03-01"/, 'the form holds the edited values');
    const untouched = render({}, { initialExpanded: true });
    assert.equal(route(html), route(untouched));
    assert.equal(facts(html), facts(untouched));
});

test('the tabs and form are inside the panel, after the bar', () => {
    const html = render();
    assert.ok(html.indexOf('search-summary__panel') < html.indexOf('class="search-bar"'));
    assert.ok(html.indexOf('search-summary__toggle') < html.indexOf('search-summary__panel'));
});

test('the cabin names are the ones the form offers', () => {
    const options = [...renderToStaticMarkup(form()).matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)];
    assert.equal(options.length, 4);
    for (const [, value, label] of options) {
        assert.ok(facts(render({ cabinClass: value })).endsWith(`・ ${label}`), value);
    }
});
