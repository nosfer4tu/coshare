// The fare cards (pair card, single-flight card, details, trust row, verified badge) in ja, en and pt,
// rendered to static HTML through Vite's SSR loader. The ja renders are pinned by the older tests.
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
const trust = JSON.parse(readFileSync(new URL('../../../../api/_lib/airline_trust.json', import.meta.url), 'utf-8'));

let server;
let mods;
let renderIn;

before(async () => {
    server = await createSsrServer();
    const load = (path) => server.ssrLoadModule(path);
    const { LanguageContext } = await load('/src/i18n/context.js');
    const { MemoryRouter } = await import('react-router-dom');
    mods = {
        pair: (await load('/src/components/results/CodeShareCard.jsx')).default,
        flight: (await load('/src/components/results/FlightCard.jsx')).default,
        panel: (await load('/src/components/results/RealPricesPanel.jsx')).default,
        badge: (await load('/src/components/results/VerifiedBadge.jsx')).default,
        details: await load('/src/components/results/FlightDetails.jsx'),
        trust: (await load('/src/components/common/AirlineTrustBlock.jsx')).default,
        memo: await load('/src/utils/pairSummary.js'),
    };
    renderIn = (lang, element) => renderToStaticMarkup(
        createElement(LanguageContext.Provider, { value: { lang, setLang: () => {} } },
            createElement(MemoryRouter, null, element)));
});

after(async () => {
    await server.close();
});

const text = (html) => html.replace(/<[^>]+>/g, '').replaceAll(' ', ' ');
const pieces = (html) => html.replace(/<[^>]+>/g, '|').replaceAll(' ', ' ').split('|').filter(Boolean);
// The text of every element with this class, nested tags included (the element's own closing tag ends it).
const classText = (html, className) => (
    [...html.matchAll(new RegExp(`<(\\w+) class="[^"]*\\b${className}\\b[^"]*"[^>]*>(.*?)</\\1>`, 'g'))].map((m) => text(m[2]))
);

const offer = (id, iata, airline, number, price, overrides = {}) => ({
    "Offer ID": id, "Owner Airline": airline, "Owner Airline IATA": iata, "Marketing IATA": iata,
    "Marketing Carrier": airline, "Marketing Flight Number": number, "Operating IATA": "BR",
    "Operating Carrier": "EVA Air", "Operating Flight Number": "0131", "Total Amount": price, "Currency": "JPY", "Segment Count": 1,
    "Departure Airport": "KIX", "Arrival Airport": "TPE",
    "Departure Time": "2027-02-22T10:55:00", "First Departure Time": "2027-02-22T10:55:00",
    "Arrival Time": "2027-02-23T01:10:00", ...overrides,
});
const eva = offer('eva', 'BR', 'EVA Air', '0131', 38000);
const ana = offer('ana', 'NH', 'All Nippon Airways', '5811', 200000, { 'is Codeshare': true, 'is Marketing Codeshare': true });
const check = { route: 'KIX-TPE', flight_date: '2027-02-22', carrier_checked: 'EVA Air', verdict: 'match', check_date: '2026-12-01' };
const getCheck = (name) => (name === 'EVA Air' ? check : null);

const pair = (lang, offers = [eva, ana]) => renderIn(lang, createElement(mods.pair, { offers, getVerifiedCheck: getCheck, trust }));
// The cells of the departure → arrival line of a single-flight card.
const timesOf = (html) => [...html.match(/<div class="flight-card__times">(.*?)<\/div>/)[1].matchAll(/<span>(.*?)<\/span>/g)].map((m) => m[1]);
const single = (lang, o) => renderIn(lang, createElement(mods.flight, { offer: o, getVerifiedCheck: getCheck, trust }));

// ---- the button -----------------------------------------------------------------------------------

test('the official-site button reads exactly what the About page quotes, in all three languages', () => {
    const quote = { ja: /「(.+?)」/, en: /“(.+?)”/, pt: /“(.+?)”/ };
    for (const lang of ['ja', 'en', 'pt']) {
        const quoted = quote[lang].exec(dictionaries[lang]['about.how.step3'])[1];
        assert.equal(dictionaries[lang]['card.searchOfficial'], `${quoted} ↗`, lang);
    }
    assert.equal(en['card.searchOfficial'], 'Search on the official site ↗');
});

test('the button label is the visible text and its aria-label adds the airline name', () => {
    const label = { en: 'Search on the official site ↗', pt: 'Buscar no site oficial ↗' };
    const aria = { en: ['EVA Air', 'All Nippon Airways'].map((n) => `Search on the official site of ${n}`),
        pt: ['EVA Air', 'All Nippon Airways'].map((n) => `Buscar no site oficial: ${n}`) };
    for (const lang of ['en', 'pt']) {
        const html = pair(lang);
        const buttons = [...html.matchAll(/<a class="pair-summary__button"[^>]*aria-label="([^"]*)">([^<]*)<\/a>/g)];
        assert.deepEqual(buttons.map((m) => m[1]), aria[lang], lang);
        assert.deepEqual(buttons.map((m) => m[2]), [label[lang], label[lang]], lang);
    }
});

test('no known site: the plain sentence in each language', () => {
    const unknown = [offer('a', 'XX', 'Alpha Air', '1', 30000), offer('b', 'YY', 'Beta Air', '2', 40000)];
    assert.match(pair('en', unknown), /<p class="pair-summary__no-site">Please search on the airline’s official site<\/p>/);
    assert.match(pair('pt', unknown), /<p class="pair-summary__no-site">Procure no site oficial da companhia aérea<\/p>/);
    assert.match(pair('ja', unknown), /<p class="pair-summary__no-site">公式サイトで検索してください<\/p>/);
});

// ---- the pair card, seller basis (Duffel) ---------------------------------------------------------

test('pair card in en: scan row, headline, sentences, memo and the closed くわしく見る', () => {
    const html = pair('en');
    assert.deepEqual(classText(html, 'pair-summary__path-text'), ['Mon, Feb 22 · Nonstop']);
    assert.deepEqual(classText(html, 'pair-summary__marker'), ['(+1 day)']);
    assert.deepEqual(classText(html, 'pair-summary__airport'), ['Osaka (KIX)', 'Taipei (TPE)']);
    assert.deepEqual(classText(html, 'pair-summary__headline'), ['¥162,000 cheaper']);
    assert.deepEqual(classText(html, 'pair-summary__tag'), ['Cheaper']);
    assert.deepEqual(classText(html, 'pair-summary__sub'), ['You can fly the same plane for less.', 'Both are operated by EVA Air']);
    assert.deepEqual(classText(html, 'pair-summary__memo-text'),
        ['Details for the official site: Feb 22, 2027 · KIX→TPE · departs 10:55 · BR131 / NH5811']);
    assert.deepEqual(classText(html, 'pair-summary__more-summary'), ['More details']);
    assert.deepEqual(classText(html, 'pair-summary__note'), [
        'EVA Air operates this flight. EVA Air and All Nippon Airways each sell it under their own flight number (codeshare).',
        '* Compares each airline’s cheapest fare.', 'Fare types (baggage, change rules) may differ.',
    ]);
});

test('pair card in pt: scan row, headline, sentences, memo and the closed くわしく見る', () => {
    const html = pair('pt');
    assert.deepEqual(classText(html, 'pair-summary__path-text'), ['seg., 22 de fev. · Direto']);
    assert.deepEqual(classText(html, 'pair-summary__marker'), ['(+1 dia)']);
    assert.deepEqual(classText(html, 'pair-summary__headline'), ['¥162,000 mais barato']);
    assert.deepEqual(classText(html, 'pair-summary__tag'), ['Mais barato']);
    assert.deepEqual(classText(html, 'pair-summary__sub'), ['Você pode voar no mesmo avião por menos.', 'Ambos são operados por EVA Air']);
    assert.deepEqual(classText(html, 'pair-summary__memo-text'),
        ['Informações para o site oficial: 22 de fev. de 2027 · KIX→TPE · partida 10:55 · BR131 / NH5811']);
    assert.deepEqual(classText(html, 'pair-summary__more-summary'), ['Mais detalhes']);
});

test('pair card tie in en and pt', () => {
    const tie = [{ ...eva, 'Total Amount': 50000 }, { ...ana, 'Total Amount': 50000 }];
    assert.deepEqual(classText(pair('en', tie), 'pair-summary__headline'), ['Both are the same price']);
    assert.deepEqual(classText(pair('pt', tie), 'pair-summary__headline'), ['Os dois têm o mesmo preço']);
    assert.deepEqual(classText(pair('en', tie), 'pair-summary__note').slice(0, 1), ['There is no price gap between the codeshare fares']);
    assert.deepEqual(classText(pair('pt', tie), 'pair-summary__note').slice(0, 1), ['Não há diferença de preço entre os codeshares']);
});

test('pair card details: the labels, dates and flight numbers follow the language', () => {
    assert.deepEqual(pieces(pair('en').slice(pair('en').indexOf('flight-details__panel'))).slice(1, 9),
        ['Departure', 'KIX Feb 22 10:55', 'Arrival', 'TPE Feb 23 01:10', 'Operated as', 'BR131 (EVA Air)', 'EVA Air flight', 'BR131']);
    assert.deepEqual(pieces(pair('pt').slice(pair('pt').indexOf('flight-details__panel'))).slice(1, 9),
        ['Partida', 'KIX 22 de fev. 10:55', 'Chegada', 'TPE 23 de fev. 01:10', 'Operado como', 'BR131 (EVA Air)', 'Voo EVA Air', 'BR131']);
});

// ---- the pair card, official and seller basis (real prices) ---------------------------------------

const side = (airline, flight_number, price_jpy, seller, site = null, checked = null) => ({
    airline, flight_number, price_jpy, seller, airline_site_price_jpy: site,
    ...(checked ? { airline_site_checked_on: checked, airline_site_source: 'x' } : {}),
});
const entry = (airline, flight_number, price_jpy, extra = {}) => ({
    kind: 'full_service', airline, flight_number, marketing_code: flight_number.slice(0, 2),
    dep: '12:55', arr: '15:05', stops: 0, price_jpy, seller: 'Kiwi.com', ...extra,
});
const panel = (lang, pairSides) => renderIn(lang, createElement(mods.panel, {
    state: { status: 'found', data: { found: true, flight_date: '2027-02-22', captured_on: '2026-11-23', source: 'Skyscanner', summary: { cheapest_lcc: null, cheapest_full_service: null, codeshare_pairs: [{ cheaper: pairSides[0], pricier: pairSides[1], gap_jpy: 1 }] },
        entries: [entry('EVA Air', 'BR131', 40688), entry('ANA', 'NH5811', 196807, { operating_code: 'BR', same_flight_as: 'BR131' })] } },
    search: { origin: 'KIX', destination: 'TPE', departureDate: '2027-02-22' },
    trust,
}));
const official = [side('EVA Air', 'BR131', 40688, 'Flightnetwork', 51100, '2026-12-01'), side('ANA', 'NH5811', 196807, 'Kiwi.com', 206510, '2026-12-01')];
const sellers = [side('EVA Air', 'BR131', 40688, 'Flightnetwork'), side('ANA', 'NH5811', 196807, 'Kiwi.com')];

test('real-price pair on the official basis, en and pt: price lines, dates and the scan row', () => {
    const en_ = panel('en', official);
    assert.deepEqual(classText(en_, 'pair-summary__seller'), ['Official site price (checked Dec 1)', 'Official site price (checked Dec 1)']);
    assert.deepEqual(classText(en_, 'pair-summary__other-price'), ['Cheapest on Skyscanner: ¥40,688 (Flightnetwork)', 'Cheapest on Skyscanner: ¥196,807 (Kiwi.com)']);
    assert.deepEqual(classText(en_, 'pair-summary__headline'), ['¥155,410 cheaper']);
    assert.doesNotMatch(en_, /pair-summary__price-note/);
    const pt_ = panel('pt', official);
    assert.deepEqual(classText(pt_, 'pair-summary__seller'), ['Preço do site oficial (conferido em 1 de dez.)', 'Preço do site oficial (conferido em 1 de dez.)']);
    assert.deepEqual(classText(pt_, 'pair-summary__other-price'), ['Mais barato no Skyscanner: ¥40,688 (Flightnetwork)', 'Mais barato no Skyscanner: ¥196,807 (Kiwi.com)']);
});

test('real-price pair on the seller basis, en and pt: seller lines, the price note and the check date', () => {
    const en_ = panel('en', sellers);
    assert.deepEqual(classText(en_, 'pair-summary__seller'), ['Price on Flightnetwork', 'Price on Kiwi.com']);
    assert.deepEqual(classText(en_, 'pair-summary__price-note'),
        ['The prices shown are those of the seller sites found on Skyscanner. The official site may charge a different price.']);
    assert.deepEqual(classText(en_, 'pair-summary__note').slice(-1), ['Skyscanner prices checked on Nov 23']);
    const pt_ = panel('pt', sellers);
    assert.deepEqual(classText(pt_, 'pair-summary__seller'), ['Preço em Flightnetwork', 'Preço em Kiwi.com']);
    assert.deepEqual(classText(pt_, 'pair-summary__price-note'),
        ['Os preços exibidos são de sites de venda encontrados no Skyscanner. No site oficial, o preço pode ser diferente.']);
    assert.deepEqual(classText(pt_, 'pair-summary__note').slice(-1), ['Preços do Skyscanner conferidos em 23 de nov.']);
});

// ---- single-flight card ---------------------------------------------------------------------------

test('single-flight card: dates with times, next day, stops and the sentence about the ticketing airline', () => {
    const next = single('en', offer('s', 'BR', 'EVA Air', '0131', 38000));
    assert.deepEqual(timesOf(next), ['Feb 22 10:55', '→', 'Feb 23 01:10']);
    const next_pt = single('pt', offer('s', 'BR', 'EVA Air', '0131', 38000));
    assert.deepEqual(timesOf(next_pt), ['22 de fev. 10:55', '→', '23 de fev. 01:10']);
    const same = single('en', offer('s', 'BR', 'EVA Air', '0131', 38000, { 'Arrival Time': '2027-02-22T20:00:00' }));
    assert.deepEqual(timesOf(same), ['Feb 22 10:55', '→', '20:00']);

    const ticketed = offer('t', 'HR', 'Hahn Air', '1', 30000, { 'Marketing IATA': 'BR', 'Marketing Carrier': 'EVA Air' });
    assert.match(text(single('en', ticketed)), /Ticketed by Hahn Air \/ operated by EVA Air/);
    assert.match(text(single('pt', ticketed)), /Emitido por Hahn Air \/ operado por EVA Air/);
    const sold = offer('u', 'BR', 'EVA Air', '1', 30000, { 'Marketing IATA': 'NH', 'Marketing Carrier': 'All Nippon Airways', 'is Marketing Codeshare': true });
    assert.match(text(single('en', sold)), /Operated by: EVA Air \/ Sold by: All Nippon Airways/);
    assert.match(text(single('pt', sold)), /Operado por: EVA Air \/ Vendido por: All Nippon Airways/);
    assert.match(single('en', sold), /flight-card__codeshare-badge">Codeshare</);
    assert.match(single('pt', sold), /flight-card__codeshare-badge">Codeshare</);
});

test('connecting flights: stops with a count in en and pt, and no details', () => {
    const connecting = (n) => offer('c', 'CX', 'Cathay Pacific', '1', 30000, { 'Segment Count': n });
    assert.match(single('en', connecting(2)), /flight-card__connection">1 stop</);
    assert.match(single('en', connecting(3)), /flight-card__connection">2 stops</);
    assert.match(single('pt', connecting(2)), /flight-card__connection">1 conexão</);
    assert.match(single('pt', connecting(3)), /flight-card__connection">2 conexões</);
    assert.match(single('ja', connecting(3)), /flight-card__connection">乗り継ぎ2回</);
    assert.doesNotMatch(single('en', connecting(2)), /flight-details/);
});

test('single-flight details in en and pt: labels, airports with dates, flight numbers with names', () => {
    const html = (lang) => single(lang, ana);
    const rows = (lang) => pieces(html(lang).slice(html(lang).indexOf('flight-details__panel')));
    assert.deepEqual(rows('en').slice(1, 9),
        ['Departure', 'KIX Feb 22 10:55', 'Arrival', 'TPE Feb 23 01:10', 'Sold as', 'NH5811 (All Nippon Airways)', 'Operated as', 'BR131 (EVA Air)']);
    assert.deepEqual(rows('pt').slice(1, 9),
        ['Partida', 'KIX 22 de fev. 10:55', 'Chegada', 'TPE 23 de fev. 01:10', 'Vendido como', 'NH5811 (All Nippon Airways)', 'Operado como', 'BR131 (EVA Air)']);
    assert.match(html('ja'), /<dt>販売便名<\/dt><dd>NH5811（ANA）<\/dd>/);
    assert.match(html('en'), /aria-expanded="false"[^>]*>Show details/);
    assert.match(html('pt'), /aria-expanded="false"[^>]*>Ver detalhes/);
    assert.equal(dictionaries.en['details.hide'], 'Hide details');
    assert.equal(dictionaries.pt['details.hide'], 'Ocultar detalhes');
});

// ---- copy text ------------------------------------------------------------------------------------

test('search memo: the shown text follows the language, the copied text is the same in all three', () => {
    const flight = { date: '2027-02-22', origin: 'KIX', destination: 'TPE', departure: '10:55' };
    const memo = (lang) => mods.memo.searchMemo(flight, ['BR131', 'NH5811'], lang);
    const copied = 'KIX→TPE' && '2027-02-22 KIX→TPE 10:55 BR131 / NH5811';
    for (const lang of ['ja', 'en', 'pt']) {
        assert.equal(memo(lang).copyText, copied, lang);
        assert.doesNotMatch(memo(lang).copyText, / /, lang);
    }
    assert.equal(memo('en').text, 'Details for the official site: Feb 22, 2027 · KIX→TPE · departs 10:55 · BR131 / NH5811');
    assert.equal(memo('pt').text, 'Informações para o site oficial: 22 de fev. de 2027 · KIX→TPE · partida 10:55 · BR131 / NH5811');
    assert.equal(memo('ja').text, '公式サイトで探すときの情報: 2027年2月22日 ・ KIX→TPE ・ 10:55発 ・ BR131 / NH5811');
});

// ---- badge, trust row, airline names ---------------------------------------------------------------

test('verified badge in three languages', () => {
    const badge = (lang) => text(renderIn(lang, createElement(mods.badge, { check })));
    assert.equal(badge('ja'), '12月1日に公式サイトと照合');
    assert.equal(badge('en'), 'Checked against the official site on Dec 1');
    assert.equal(badge('pt'), 'Conferido com o site oficial em 1 de dez.');
});

test('trust summary row and body in en and pt; the IOSA expiry keeps its year', () => {
    const block = (lang, props = {}) => renderIn(lang, createElement(mods.trust, { operatingCode: 'BR', airlineName: 'EVA Air', trust, today: new Date(2026, 11, 15), ...props }));
    const summary = (html) => text(/<summary[^>]*>(.*?)<\/summary>/.exec(html)[1]);
    assert.equal(summary(block('en')), 'EVA AirSafety rating');
    assert.equal(summary(block('pt')), 'EVA AirAvaliação de segurança');
    assert.match(block('en'), /aria-label="Safety rating 7\/7 PLUS"/);
    assert.match(block('pt'), /aria-label="Avaliação de segurança 7\/7 PLUS"/);
    assert.match(text(block('en')), /IOSA safety audit registered · until Mar 11, 2027/);
    assert.match(text(block('pt')), /Registro na auditoria de segurança IOSA · até 11 de mar\. de 2027(?!\.)/);
    assert.match(text(block('ja')), /国際安全監査\(IOSA\)に登録 ・ 2027年3月11日まで/);
    assert.match(text(block('en', { today: new Date(2040, 0, 1) })), /The recorded IOSA expiry date has passed \(renewal not confirmed\)/);
    assert.match(text(block('en')), /Source: IATA IOSA registry, Alliance member lists, AirlineRatings\.com \(checked Dec 1\)/);
    assert.match(text(block('pt')), /Fonte: Registro IATA IOSA, Listas das alianças, AirlineRatings\.com \(conferido em 1 de dez\.\)/);
    assert.match(text(block('en', { sameFlight: true })), /^Both are the same plane \(operated by EVA Air\)/);
    assert.match(text(block('pt', { sameFlight: true })), /^Os dois são o mesmo avião \(operado por EVA Air\)/);
    assert.match(block('en'), />See on AirlineRatings\.com</);
    assert.match(block('pt'), />Ver no AirlineRatings\.com</);
});

test('airline names on the cards: the Japanese one in ja, the data name in en and pt', () => {
    assert.match(pair('ja'), /pair-summary__fare-name">エバー航空 BR131</);
    assert.match(pair('en'), /pair-summary__fare-name">EVA Air BR131</);
    assert.match(pair('pt'), /pair-summary__fare-name">All Nippon Airways NH5811</);
    assert.match(text(single('ja', ana)), /^ANA/);
    assert.match(text(single('en', ana)), /Ticketed by All Nippon Airways \/ operated by EVA Air/);
});

// ---- strings --------------------------------------------------------------------------------------

test('no pt text puts a period after a date that already ends in one ("fev.")', () => {
    for (const [key, value] of Object.entries(pt)) {
        assert.doesNotMatch(value, /\{(date|checkedOn)\}\.$/, key);
    }
    // And in the rendered cards: no two periods in a row anywhere.
    const cards = [pair('pt'), panel('pt', official), panel('pt', sellers), single('pt', ana)];
    for (const html of cards) assert.doesNotMatch(text(html), /\.\.(?!\.)/);
});

test('the stop and next-day texts carry their counts as parameters', () => {
    for (const lang of ['ja', 'en', 'pt']) {
        assert.match(dictionaries[lang]['flight.connections.one'], /\{n\}/, lang);
        assert.match(dictionaries[lang]['flight.connections.other'], /\{n\}/, lang);
    }
    assert.deepEqual([en['flight.nonstop'], en['flight.nextDay']], ['Nonstop', '(+1 day)']);
    assert.deepEqual([pt['flight.nonstop'], pt['flight.nextDay']], ['Direto', '(+1 dia)']);
});
