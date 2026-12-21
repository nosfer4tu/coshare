// The results page's own texts in ja, en and pt, rendered to static HTML through Vite's SSR loader:
// the summary bar, the real-price panel header, the list buttons, the status screens and the notes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createSsrServer } from '../../testing/ssrServer.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ja from '../../i18n/locales/ja.js';
import en from '../../i18n/locales/en.js';
import pt from '../../i18n/locales/pt.js';

const dictionaries = { ja, en, pt };
let server;
let mods;
let renderIn;

before(async () => {
    server = await createSsrServer();
    const load = (path) => server.ssrLoadModule(path);
    const { LanguageContext } = await load('/src/i18n/context.js');
    // The same react-router instance the components get from Vite's SSR loader.
    const { MemoryRouter } = await import('react-router-dom');
    mods = {
        bar: (await load('/src/components/search/SearchSummaryBar.jsx')).default,
        panel: (await load('/src/components/results/RealPricesPanel.jsx')).default,
        list: (await load('/src/components/results/ResultsList.jsx')).default,
        explainer: (await load('/src/components/results/PriceGapExplainer.jsx')).default,
        snapshot: (await load('/src/components/common/SnapshotNotice.jsx')).default,
        breakable: (await load('/src/components/common/BreakableText.jsx')).default,
        screens: await load('/src/components/results/ResultsStatusScreen.jsx'),
        messages: await load('/src/components/common/StatusMessage.jsx'),
        groupOffers: (await load('/src/utils/groupOffers.js')).groupOffers,
    };
    renderIn = (lang, element) => renderToStaticMarkup(
        createElement(LanguageContext.Provider, { value: { lang, setLang: () => {} } },
            createElement(MemoryRouter, null, element)));
});

after(async () => {
    await server.close();
});

const text = (html) => html.replace(/<[^>]+>/g, '');

// ---- summary bar --------------------------------------------------------------------------------

const submitted = { origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22', passengers: 'adult', cabinClass: 'economy', mode: 'codeshare' };
const bar = (lang, params = {}, props = {}) => renderIn(lang, createElement(mods.bar,
    { searchParams: new URLSearchParams({ ...submitted, ...params }), ...props }, () => createElement('i', null, 'form')));
// The separators carry a no-break space (checked on its own below); it is read as a plain space here.
const facts = (html) => text(/<p class="search-summary__facts">(.*?)<\/p>/.exec(html)[1]).replaceAll('\u00A0', ' ');
const route = (html) => text(/<h1[^>]*>(.*?)<\/h1>/.exec(html)[1]);
const toggleText = (html) => text(/<button[^>]*class="search-summary__toggle"[^>]*>(.*?)<\/button>/.exec(html)[1]);

test('summary bar, 1 adult, in three languages', () => {
    assert.equal(route(bar('ja')), '大阪(KIX) → 台北(TPE)');
    assert.equal(facts(bar('ja')), '2027年2月22日(月) ・ 大人1名 ・ エコノミー');
    assert.equal(route(bar('en')), 'Osaka (KIX) → Taipei (TPE)');
    assert.equal(facts(bar('en')), 'Mon, Feb 22, 2027 · 1 adult · Economy');
    assert.equal(route(bar('pt')), 'Osaka (KIX) → Taipei (TPE)');
    assert.equal(facts(bar('pt')), 'seg., 22 de fev. de 2027 · 1 adulto · Econômica');
});

test('summary bar, 2 adults and 1 child, in three languages', () => {
    const params = { passengers: 'adult,adult,child', cabinClass: 'business' };
    assert.equal(facts(bar('ja', params)), '2027年2月22日(月) ・ 大人2名 ・ 子供1名 ・ ビジネス');
    assert.equal(facts(bar('en', params)), 'Mon, Feb 22, 2027 · 2 adults · 1 child · Business');
    assert.equal(facts(bar('pt', params)), 'seg., 22 de fev. de 2027 · 2 adultos · 1 criança · Executiva');
    assert.equal(facts(bar('en', { passengers: 'adult,child,child' })), 'Mon, Feb 22, 2027 · 1 adult · 2 children · Economy');
});

test('summary bar: the route uses each language\'s airport names, and the toggle is translated', () => {
    assert.equal(route(bar('pt', { origin: 'NRT', destination: 'BOM' })), 'Tóquio (NRT) → Mumbai (BOM)');
    assert.equal(route(bar('en', { destination: 'LAX' })), 'Osaka (KIX) → LAX');
    assert.equal(toggleText(bar('ja')), '条件を変える');
    assert.equal(toggleText(bar('en')), 'Change search');
    assert.equal(toggleText(bar('pt')), 'Alterar busca');
    assert.equal(toggleText(bar('ja', {}, { initialExpanded: true })), 'とじる');
    assert.equal(toggleText(bar('en', {}, { initialExpanded: true })), 'Close');
    assert.equal(toggleText(bar('pt', {}, { initialExpanded: true })), 'Fechar');
});

test('summary bar: the date separator is one no-break space plus the language\'s dot, and stands alone', () => {
    assert.match(bar('ja'), /<span class="search-summary__date-separator"> ・ <\/span>/);
    assert.match(bar('en'), /<span class="search-summary__date-separator"> · <\/span>/);
    assert.match(bar('pt'), /<span class="search-summary__date-separator"> · <\/span>/);
});

// ---- real-price panel ---------------------------------------------------------------------------

const entry = (airline, flight_number, seller, price_jpy = 100, kind = 'full_service') => (
    { kind, airline, flight_number, seller, price_jpy, dep: '12:45', arr: '03:00', arr_next_day: true, stops: 0 }
);
const own = entry('ANA', 'NH1', 'ANA公式サイト');
const other = entry('Peach', 'MM1', 'TeaFlight', 50, 'lcc');
const search = { origin: 'NRT', destination: 'BOM', departureDate: '2027-02-22' };
const panel = (lang, { lcc = null, full = null, source = 'Skyscanner(スクレイパーAPI・一部手動確認)' } = {}) => renderIn(lang, createElement(mods.panel, {
    state: {
        status: 'found',
        data: {
            found: true, flight_date: '2027-02-22', captured_on: '2026-11-23', source, entries: [own, other],
            summary: { cheapest_lcc: lcc, cheapest_full_service: full, codeshare_pairs: [] },
        },
    },
    search,
}));
const title = (html) => text(/<h2[^>]*>(.*?)<\/h2>/.exec(html)[1]);
const intro = (html) => text(/<p class="real-prices__intro">(.*?)<\/p>/.exec(html)[1]);
const source = (html) => text(/<p class="real-prices__source">(.*?)<\/p>/.exec(html)[1]);

test('panel header with a Skyscanner seller, in three languages', () => {
    const args = { lcc: other, full: own };
    assert.equal(title(panel('ja', args)), 'Skyscannerで見つけた価格');
    assert.equal(title(panel('en', args)), 'Prices found on Skyscanner');
    assert.equal(title(panel('pt', args)), 'Preços encontrados no Skyscanner');
    assert.equal(intro(panel('ja', args)), 'Skyscannerの価格は11月23日の確認です。現在の価格とは異なる場合があります。');
    assert.equal(intro(panel('en', args)), 'Skyscanner prices were checked on Nov 23. They may differ from current prices.');
    assert.equal(intro(panel('pt', args)), 'Os preços do Skyscanner foram conferidos em 23 de nov. e podem ser diferentes dos preços atuais.');
    assert.match(panel('en', args), /<span>Nov 23<\/span>/);
    assert.match(panel('pt', args), /<span>23 de nov\.<\/span>/);
    assert.equal(source(panel('ja', args)), '出典: Skyscanner(直行便のみ)');
    assert.equal(source(panel('en', args)), 'Source: Skyscanner (nonstop flights only)');
    assert.equal(source(panel('pt', args)), 'Fonte: Skyscanner (somente voos diretos)');
});

test('panel header when every seller is the airline\'s own site, in three languages', () => {
    const args = { full: own };
    assert.equal(title(panel('ja', args)), '公式サイトの価格');
    assert.equal(title(panel('en', args)), 'Official site price');
    assert.equal(title(panel('pt', args)), 'Preço do site oficial');
    assert.equal(intro(panel('ja', args)), '価格は取得した時点のものです。現在の価格とは異なる場合があります。');
    assert.equal(intro(panel('en', args)), 'Prices are as of the day they were collected. They may differ from current prices.');
    assert.equal(intro(panel('pt', args)), 'Os preços são do dia em que foram coletados. Podem ser diferentes dos preços atuais.');
    assert.equal(source(panel('en', args)), 'Source: official-site prices found on Skyscanner (nonstop flights only)');
    assert.equal(source(panel('pt', args)), 'Fonte: preços do site oficial encontrados no Skyscanner (somente voos diretos)');
    for (const lang of ['ja', 'en', 'pt']) {
        assert.doesNotMatch(panel(lang, args), /real-prices__caption|<span>Nov 23<\/span>/, lang);
    }
});

test('the own-sites heading is exactly the wording the About page quotes', () => {
    const quoted = {
        ja: /「([^」]+)」の金額/.exec(ja['about.price.item1'])[1],
        en: /“Official site price”/.exec(en['about.price.item1'])[0].slice(1, -1),
        pt: /“Preço do site oficial”/.exec(pt['about.price.item1'])[0].slice(1, -1),
    };
    for (const lang of ['ja', 'en', 'pt']) {
        assert.equal(dictionaries[lang]['prices.titleOwn'], quoted[lang], lang);
        assert.equal(title(panel(lang, { full: own })), quoted[lang], lang);
    }
});

test('panel rows, captions, table and the data\'s own text, in three languages', () => {
    const args = { lcc: other, full: own };
    const html = (lang) => panel(lang, args);
    assert.match(html('ja'), />格安航空の最安<[\s\S]*>大手航空会社の最安</);
    assert.match(html('en'), />Cheapest budget airline<[\s\S]*>Cheapest full-service airline</);
    assert.match(html('pt'), />Low cost mais barata<[\s\S]*>Tradicional mais barata</);
    assert.match(html('ja'), />Skyscanner上の最安</);
    assert.match(html('en'), />Cheapest on Skyscanner</);
    assert.match(html('pt'), />Mais barato no Skyscanner</);
    assert.match(html('en'), />See all 2 prices<\/summary>/);
    assert.match(html('pt'), />Ver todos os 2 preços<\/summary>/);
    assert.match(html('en'), /12:45–03:00\(\+1 day\)/);
    assert.match(html('pt'), /12:45–03:00\(\+1 dia\)/);
    assert.match(html('ja'), /12:45–03:00\(翌日\)/);
    assert.match(html('en'), /<th scope="col">Airline<\/th><th scope="col">Departs–arrives<\/th>/);
    // The method is looked up by its exact data text, and an airline's own-site seller is written out in the
    // language; ja keeps the data's own text. (Third-party sellers such as TeaFlight stay as written.)
    assert.match(html('ja'), />データについて<\/summary><p[^>]*>取得方法: スクレイパーAPI・一部手動確認</);
    assert.match(html('en'), />About the data<\/summary><p[^>]*>How it was collected: scraper API, partly checked by hand</);
    assert.match(html('pt'), />Sobre os dados<\/summary><p[^>]*>Como foi coletado: API de scraper, com parte conferida manualmente</);
    assert.match(html('ja'), /ANA公式サイト/);
    assert.match(html('en'), /ANA official site/);
    assert.match(html('pt'), /Site oficial da ANA/);
    for (const lang of ['en', 'pt']) assert.doesNotMatch(html(lang), /公式サイト|スクレイパー/, lang);
    for (const lang of ['ja', 'en', 'pt']) assert.match(html(lang), />TeaFlight</, lang);
});

test('panel: airline names are the Japanese ones in ja and the data\'s English name otherwise', () => {
    const fare = (code, name, flight) => ({ ...entry(name, flight, 'Kiwi.com'), marketing_code: code });
    const full = fare('NH', 'All Nippon Airways', 'NH829');
    for (const [lang, name] of [['ja', 'ANA'], ['en', 'All Nippon Airways'], ['pt', 'All Nippon Airways']]) {
        assert.match(panel(lang, { full }), new RegExp(`${name} NH829`), lang);
    }
});

test('panel: the empty variant in three languages', () => {
    const empty = (lang) => renderIn(lang, createElement(mods.panel, { state: { status: 'notFound' }, search }));
    assert.match(empty('ja'), /aria-label="Skyscannerで見つけた価格"[\s\S]*この路線・日付の価格データはまだありません[\s\S]*Skyscannerで同じ路線・日付を見る/);
    assert.match(empty('en'), /aria-label="Prices found on Skyscanner"[\s\S]*No price data yet for this route and date[\s\S]*See this route and date on Skyscanner/);
    assert.match(empty('pt'), /aria-label="Preços encontrados no Skyscanner"[\s\S]*Ainda não há dados de preço para esta rota e data[\s\S]*Ver esta rota e data no Skyscanner/);
});

// ---- list buttons -------------------------------------------------------------------------------

let n = 0;
function offer(overrides = {}) {
    n += 1;
    const minute = String(n % 60).padStart(2, '0');
    return {
        'Offer ID': `o${n}`, 'Owner Airline': 'Hong Kong Airlines', 'Owner Airline IATA': 'HX', 'Marketing Carrier': 'Hong Kong Airlines',
        'Marketing IATA': 'HX', 'Operating Carrier': 'Hong Kong Airlines', 'Operating IATA': 'HX', 'Total Amount': 30000 + n, Currency: 'JPY',
        'Departure Airport': 'KIX', 'Arrival Airport': 'TPE', 'Departure Time': `2027-02-22T09:${minute}:00`,
        'First Departure Time': `2027-02-22T09:${minute}:00`, 'Arrival Time': '2027-02-22T20:00:00', 'Segment Count': 1, 'is Codeshare': false,
        ...overrides,
    };
}
const offers = [
    ...Array.from({ length: 13 }, () => offer()),
    ...Array.from({ length: 3 }, (_, i) => offer({ 'Segment Count': 2, 'First Departure Time': `2027-02-22T07:0${i}:00` })),
];
const list = (lang, props = {}) => renderIn(lang, createElement(mods.list, { groups: mods.groupOffers(offers, 'both'), trust: {}, ...props }));
const moreButtons = (html) => [...html.matchAll(/<button type="button" class="results-page__more"[^>]*>(.*?)<\/button>/g)].map((m) => m[1]);

test('"show more" and "show connecting flights" carry their counts in three languages', () => {
    assert.deepEqual(moreButtons(list('ja')), ['さらに3件を見る', '乗り継ぎ便も見る(3件)']);
    assert.deepEqual(moreButtons(list('en')), ['Show 3 more', 'Show connecting flights (3)']);
    assert.deepEqual(moreButtons(list('pt')), ['Ver mais 3 resultados', 'Ver voos com conexão (3)']);
});

test('the connecting button reads "hide" once the connecting flights are shown', () => {
    // 13 nonstop + 3 connecting shown: 16 cards, cap 10, so 6 are behind "more".
    assert.deepEqual(moreButtons(list('ja', { initialShowConnecting: true })), ['さらに6件を見る', '乗り継ぎ便をかくす']);
    assert.deepEqual(moreButtons(list('en', { initialShowConnecting: true })), ['Show 6 more', 'Hide connecting flights']);
    assert.deepEqual(moreButtons(list('pt', { initialShowConnecting: true })), ['Ver mais 6 resultados', 'Ocultar voos com conexão']);
});

// ---- status screens, notes ----------------------------------------------------------------------

const realPrices = (status) => ({ state: { status }, search });
test('empty and error screens in three languages; the error screen shows a plain sentence, never the raw request text', () => {
    const empty = (lang, status = 'noData') => renderIn(lang, createElement(mods.screens.EmptyResultsScreen, { realPrices: realPrices(status) }));
    const error = (lang) => renderIn(lang, createElement(mods.screens.default, { realPrices: realPrices('hidden') },
        createElement(mods.messages.ErrorMessage, { message: 'Request failed: 500' })));
    assert.match(text(empty('ja')), /結果が見つかりませんでした別の路線や日付で試してみてください検索に戻る/);
    assert.match(text(empty('en')), /No results foundTry a different route or dateBack to search/);
    assert.match(text(empty('pt')), /Nenhum resultado encontradoTente outra rota ou dataVoltar à busca/);
    assert.match(text(error('ja')), /エラーが発生しました検索がうまくいきませんでした。しばらくしてからもう一度お試しください。検索に戻る/);
    assert.match(text(error('en')), /Something went wrongThe search did not work. Please try again in a little while.Back to search/);
    assert.match(text(error('pt')), /Ocorreu um erroA busca não funcionou. Tente novamente em instantes.Voltar à busca/);
});

test('empty screen with real prices below: the subline points at them', () => {
    const found = {
        status: 'found',
        data: { found: true, flight_date: '2027-02-22', captured_on: '2026-11-23', source: 'Skyscanner', entries: [own],
            summary: { cheapest_lcc: null, cheapest_full_service: own, codeshare_pairs: [] } },
    };
    const html = (lang) => renderIn(lang, createElement(mods.screens.EmptyResultsScreen, { realPrices: { state: found, search } }));
    assert.ok(html('ja').includes('この路線・日付の検索結果はありません。下に掲載している価格を参考にしてください。'));
    assert.ok(html('en').includes('No results for this route and date. Use the prices listed below as a guide.'));
    assert.ok(html('pt').includes('Não há resultados para esta rota e data. Use os preços abaixo como referência.'));
});

test('the saved-data line and the price-gap note follow the language', () => {
    const snapshot = (lang) => text(renderIn(lang, createElement(mods.snapshot, { capturedAt: '2026-11-23T05:55:02Z' })));
    assert.equal(snapshot('ja'), '保存したデータ(11月23日取得)');
    assert.equal(snapshot('en'), 'Saved data (collected Nov 23)');
    assert.equal(snapshot('pt'), 'Dados salvos (obtidos em 23 de nov.)');
    for (const lang of ['ja', 'en', 'pt']) {
        const html = renderIn(lang, createElement(mods.explainer));
        assert.ok(html.includes(`>${dictionaries[lang]['explainer.toggle']}</button>`), lang);
        assert.ok(html.includes(`>${dictionaries[lang]['explainer.heading']}</h2>`), lang);
    }
});

test('the test-data text: ja breaks only at its marks, exactly as the page always did; en and pt are plain text', () => {
    const notice = (lang) => renderIn(lang, createElement(mods.breakable, { text: dictionaries[lang]['results.testNotice'] }));
    assert.equal(notice('ja'),
        'テスト用の<wbr/>データを<wbr/>表示しています。<wbr/>実際の<wbr/>価格ではありません。<wbr/>ご予約の<wbr/>前に、<wbr/>航空会社の<wbr/>公式サイトで<wbr/>価格を<wbr/>ご確認ください。');
    assert.equal(notice('en'), dictionaries.en['results.testNotice']);
    assert.equal(notice('pt'), dictionaries.pt['results.testNotice']);
    assert.doesNotMatch(notice('en') + notice('pt'), /<wbr/);
});

test('a results-page text is never left empty or in the wrong script: en and pt carry no Japanese in the new keys', () => {
    const japanese = /[぀-ヿ一-鿿]/;
    const newKeys = Object.keys(ja).filter((key) => /^(results|summary|snapshot|status|explainer|skyscannerLink|prices|flight|card|fare|memo|details|badge|trust)\./.test(key));
    assert.ok(newKeys.length > 40);
    for (const lang of ['en', 'pt']) {
        for (const key of newKeys) assert.doesNotMatch(dictionaries[lang][key], japanese, `${lang} ${key}`);
    }
});
