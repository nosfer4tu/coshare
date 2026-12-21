// Text that comes from the data files (real_prices.json) on the results page, in ja, en and pt:
// the sellers, the "how it was collected" text and the record notes. The stored data is read-only here.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSsrServer } from '../../testing/ssrServer.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
    GENERIC_SELLER, isAirlineOwnSite, isGenericSeller, noteForLanguage, sellerLabel, sourceMethodLabel,
} from '../../utils/dataText.js';

const readData = (name) => JSON.parse(readFileSync(new URL(`../../../../api/_lib/${name}`, import.meta.url), 'utf-8'));
const prices = readData('real_prices.json');
const route = (origin, date) => prices.routes.find((r) => r.origin === origin && r.flight_date === date);
const KIX_TPE = route('KIX', '2027-02-22');
const NRT_BOM = route('NRT', '2027-02-22');
const KIX_TPE_OLD = route('KIX', '2026-12-03');
const JAPANESE = /[぀-ヿ㐀-䶿一-鿿＀-￯]/;

let server;
let renderIn;
let mods;

before(async () => {
    server = await createSsrServer();
    const load = (path) => server.ssrLoadModule(path);
    const { LanguageContext } = await load('/src/i18n/context.js');
    const { MemoryRouter } = await import('react-router-dom');
    mods = {
        panel: (await load('/src/components/results/RealPricesPanel.jsx')).default,
        pair: (await load('/src/components/common/PairSummary.jsx')).default,
        pairing: await load('/src/utils/pairSummary.js'),
    };
    renderIn = (lang, element) => renderToStaticMarkup(
        createElement(LanguageContext.Provider, { value: { lang, setLang: () => {} } },
            createElement(MemoryRouter, null, element)));
});

after(async () => {
    await server.close();
});

const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
// What a reader or screen reader gets: the text, the aria-labels and the titles.
const readable = (html) => [
    plain(html),
    ...[...html.matchAll(/(?:aria-label|title)="([^"]*)"/g)].map((m) => m[1]),
].join(' ');

// The panel state the backend would build for one stored route (cheapest of each kind, pairs by same_flight_as).
function stateFor(r, entries = r.entries) {
    const cheapest = (kind) => entries.filter((e) => e.kind === kind).sort((a, b) => a.price_jpy - b.price_jpy)[0] ?? null;
    const pairs = entries.filter((e) => e.same_flight_as).map((second) => {
        const first = entries.find((e) => e.flight_number === second.same_flight_as);
        const [low, high] = [first, second].sort((a, b) => a.price_jpy - b.price_jpy);
        return { cheaper: low, pricier: high, gap_jpy: high.price_jpy - low.price_jpy };
    });
    return {
        state: {
            status: 'found',
            data: {
                found: true, flight_date: r.flight_date, captured_on: r.captured_on, source: r.source, entries,
                summary: { cheapest_lcc: cheapest('lcc'), cheapest_full_service: cheapest('full_service'), codeshare_pairs: pairs },
            },
        },
        search: { origin: r.origin, destination: r.destination, departureDate: r.flight_date },
    };
}
const panel = (lang, r, entries) => renderIn(lang, createElement(mods.panel, stateFor(r, entries)));
const columnHeads = (html) => [...html.matchAll(/<th scope="col"[^>]*>(.*?)<\/th>/g)].map((m) => m[1]);

// ---- the helpers ----------------------------------------------------------------------------------

test('generic seller: never named, in any language', () => {
    assert.equal(GENERIC_SELLER, '最安の予約サイト');
    assert.equal(isGenericSeller('最安の予約サイト'), true);
    assert.equal(isGenericSeller(' 最安の予約サイト '), true);
    assert.equal(isGenericSeller('最安の予約サイト公式'), false);
    for (const lang of ['ja', 'en', 'pt']) assert.equal(sellerLabel('最安の予約サイト', { airline: 'ANA', code: 'NH', lang }), null, lang);
    assert.equal(sellerLabel(null, { lang: 'en' }), null);
    assert.equal(sellerLabel(undefined, { lang: 'ja' }), null);
});

test('own-site sellers: "<airline> official site" in en, "Site oficial da <airline>" in pt, as the data in ja', () => {
    const airlines = [['Air India', 'AI'], ['ANA', 'NH'], ['EVA Air', 'BR'], ['China Airlines', 'CI'], ['Japan Airlines', 'JL']];
    for (const [airline, code] of airlines) {
        for (const seller of [`${airline}公式サイト`, airline]) {
            assert.equal(isAirlineOwnSite(seller, airline), true, seller);
            assert.equal(sellerLabel(seller, { airline, code, lang: 'ja' }), seller, `ja ${seller}`);
            assert.equal(sellerLabel(seller, { airline, code, lang: 'en' }), `${airline} official site`, `en ${seller}`);
            assert.equal(sellerLabel(seller, { airline, code, lang: 'pt' }), `Site oficial da ${airline}`, `pt ${seller}`);
        }
    }
});

test('own-site check still compares the data strings: a look-alike seller is another seller', () => {
    assert.equal(isAirlineOwnSite('ANA公式サイト', 'ANA'), true);
    assert.equal(isAirlineOwnSite('ANA Travel', 'ANA'), false);
    assert.equal(isAirlineOwnSite('ANA official site', 'ANA'), false);
    assert.equal(sellerLabel('ANA Travel', { airline: 'ANA', code: 'NH', lang: 'en' }), 'ANA Travel');
    // A seller of the other airline is not this airline's own site.
    assert.equal(sellerLabel('ANA公式サイト', { airline: 'Air India', code: 'AI', lang: 'en' }), 'ANA公式サイト');
});

test('third-party sellers are not translated; the Japanese-script brands show their Latin spelling', () => {
    for (const seller of ['Kiwi.com', 'TeaFlight', 'Flightnetwork', 'HIS', 'Expedia']) {
        for (const lang of ['ja', 'en', 'pt']) assert.equal(sellerLabel(seller, { airline: 'ANA', code: 'NH', lang }), seller, `${lang} ${seller}`);
    }
    assert.equal(sellerLabel('エアトリ', { airline: 'ANA', code: 'NH', lang: 'ja' }), 'エアトリ');
    assert.equal(sellerLabel('エアトリ', { airline: 'ANA', code: 'NH', lang: 'en' }), 'Airtrip');
    assert.equal(sellerLabel('スカイチケット', { airline: 'ANA', code: 'NH', lang: 'pt' }), 'skyticket');
    // A Japanese seller that is not in the table is shown as written.
    assert.equal(sellerLabel('新しい販売元', { airline: 'ANA', code: 'NH', lang: 'en' }), '新しい販売元');
});

test('source method: a lookup on the exact data string, the raw string when unknown', () => {
    assert.equal(sourceMethodLabel('スクレイパーAPI・一部手動確認', 'ja'), 'スクレイパーAPI・一部手動確認');
    assert.equal(sourceMethodLabel('スクレイパーAPI・一部手動確認', 'en'), 'scraper API, partly checked by hand');
    assert.equal(sourceMethodLabel('スクレイパーAPI・一部手動確認', 'pt'), 'API de scraper, com parte conferida manualmente');
    assert.equal(sourceMethodLabel('手動確認', 'en'), 'checked by hand');
    assert.equal(sourceMethodLabel('手動確認', 'pt'), 'conferido manualmente');
    for (const lang of ['ja', 'en', 'pt']) {
        assert.equal(sourceMethodLabel('新しい方法', lang), '新しい方法', lang);
        assert.equal(sourceMethodLabel('手動確認 ', lang), '手動確認 ', `not an exact match: ${lang}`);
        assert.equal(sourceMethodLabel(null, lang), null, lang);
    }
});

test('record note: the language\'s version, the Japanese one when it is missing', () => {
    const entry = { note: '日本語の注記', note_en: 'English note', note_pt: 'Nota em português' };
    assert.equal(noteForLanguage(entry, 'ja'), '日本語の注記');
    assert.equal(noteForLanguage(entry, 'en'), 'English note');
    assert.equal(noteForLanguage(entry, 'pt'), 'Nota em português');
    const bare = { note: '日本語の注記' };
    for (const lang of ['ja', 'en', 'pt']) assert.equal(noteForLanguage(bare, lang), '日本語の注記', lang);
    assert.equal(noteForLanguage({ note: '日本語の注記', note_en: '  ' }, 'en'), '日本語の注記');
    assert.equal(noteForLanguage({}, 'en'), null);
});

// ---- the stored data -------------------------------------------------------------------------------

test('stored data: no seller, method or note is left in Japanese in en and pt; every one has a lookup', () => {
    const methods = new Set();
    for (const r of prices.routes) {
        const match = /^(.*?)[(（](.*)[)）]$/.exec(r.source);
        if (match) methods.add(match[2]);
        for (const lang of ['en', 'pt']) {
            if (match) assert.doesNotMatch(sourceMethodLabel(match[2], lang), JAPANESE, `${r.source} ${lang}`);
            for (const e of r.entries) {
                const shown = sellerLabel(e.seller, { airline: e.airline, code: e.marketing_code, lang });
                if (shown !== null) assert.doesNotMatch(shown, JAPANESE, `${e.seller} ${lang}`);
                if (e.note) assert.doesNotMatch(noteForLanguage(e, lang), JAPANESE, `${e.flight_number} note ${lang}`);
            }
        }
    }
    assert.ok(methods.size >= 2);
});

// ---- the panel, rendered from the stored data --------------------------------------------------------

test('NRT-BOM panel: no Japanese left in en and pt, and the own-site sellers are written out', () => {
    for (const [lang, pair] of [['en', ['Air India official site', 'ANA official site']], ['pt', ['Site oficial da Air India', 'Site oficial da ANA']]]) {
        const html = panel(lang, NRT_BOM);
        assert.doesNotMatch(readable(html), JAPANESE, lang);
        for (const text of pair) assert.ok(readable(html).includes(text), `${lang} ${text}`);
    }
    assert.match(panel('ja', NRT_BOM), /class="real-prices__seller">Air India公式サイト</);
});

test('NRT-BOM panel: the outlier note is the language\'s own', () => {
    const [nh829] = NRT_BOM.entries.filter((e) => e.flight_number === 'NH829');
    assert.ok(readable(panel('ja', NRT_BOM)).includes(nh829.note));
    assert.ok(readable(panel('en', NRT_BOM)).includes(nh829.note_en));
    assert.ok(readable(panel('pt', NRT_BOM)).includes(nh829.note_pt));
    assert.ok(!readable(panel('en', NRT_BOM)).includes(nh829.note));
});

test('a note without a translation falls back to the Japanese one', () => {
    const entries = NRT_BOM.entries.map(({ note_en, note_pt, ...rest }) => rest);
    const nh829 = entries.find((e) => e.flight_number === 'NH829');
    for (const lang of ['ja', 'en', 'pt']) assert.ok(readable(panel(lang, NRT_BOM, entries)).includes(nh829.note), lang);
});

test('KIX-TPE panel: nobody is named when every seller is the generic one; the column is left out', () => {
    assert.ok(KIX_TPE.entries.every((e) => e.seller === GENERIC_SELLER));
    for (const lang of ['ja', 'en', 'pt']) {
        const html = panel(lang, KIX_TPE);
        assert.doesNotMatch(readable(html), /最安の予約サイト/, lang);
        assert.doesNotMatch(html, /real-prices__seller/, lang);
        assert.equal(columnHeads(html).includes({ ja: '販売元', en: 'Seller', pt: 'Vendedor' }[lang]), false, lang);
        // The other four columns stay (airline, times, price, official-site price).
        assert.equal(columnHeads(html).length, 4, lang);
    }
    for (const lang of ['en', 'pt']) assert.doesNotMatch(readable(panel(lang, KIX_TPE)), JAPANESE, lang);
});

test('KIX-TPE panel: the Skyscanner line of a pair has no brackets for the generic seller', () => {
    assert.match(plain(panel('ja', KIX_TPE)), /Skyscanner上の最安: ¥38,898 ¥40,960/);
    assert.match(plain(panel('en', KIX_TPE)), /Cheapest on Skyscanner: ¥38,898 ¥40,960/);
    assert.match(plain(panel('pt', KIX_TPE)), /Mais barato no Skyscanner: ¥38,898 ¥40,960/);
});

test('KIX-TPE 2026-12-03 panel (mixed sellers): named sellers stay, the generic one is a dash, notes translate', () => {
    const heads = { ja: '販売元', en: 'Seller', pt: 'Vendedor' };
    for (const lang of ['ja', 'en', 'pt']) {
        const html = panel(lang, KIX_TPE_OLD);
        assert.ok(columnHeads(html).includes(heads[lang]), lang);
        assert.doesNotMatch(readable(html), /最安の予約サイト/, lang);
        assert.ok(readable(html).includes({ ja: '販売元は1社のみ', en: 'Only 1 seller', pt: 'Apenas 1 vendedor' }[lang]), lang);
    }
    const body = (lang) => /<tbody>(.*?)<\/tbody>/s.exec(panel(lang, KIX_TPE_OLD))[1];
    for (const lang of ['ja', 'en', 'pt']) {
        const rows = [...body(lang).matchAll(/<tr>(.*?)<\/tr>/gs)].map((m) => [...m[1].matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((c) => plain(c[1])));
        const sellers = rows.map((cells) => cells[3]);
        assert.ok(sellers.includes('–'), `${lang} dash`);
        assert.ok(sellers.includes('Kiwi.com') && sellers.includes('HIS') && sellers.includes('Expedia'), lang);
        assert.ok(sellers.includes(lang === 'ja' ? 'エアトリ' : 'Airtrip'), lang);
        assert.ok(sellers.includes(lang === 'ja' ? 'スカイチケット' : 'skyticket'), lang);
    }
});

// ---- a pair card on the seller basis ------------------------------------------------------------------

const side = (airline, flight_number, price_jpy, seller, site = null) => ({
    airline, flight_number, price_jpy, seller, airline_site_price_jpy: site,
});
const pairCard = (lang, a, b, entries) => {
    const view = mods.pairing.realPairView({
        pair: { cheaper: a, pricier: b }, entries, date: '2027-02-22', search: { origin: 'KIX', destination: 'TPE' }, lang,
    });
    return renderIn(lang, createElement(mods.pair, view));
};
const sellerLines = (html) => [...html.matchAll(/<p class="pair-summary__seller">(.*?)<\/p>/g)].map((m) => m[1]);

test('pair on the seller basis: the generic seller\'s line is left out, a named seller keeps it', () => {
    const entries = [
        { ...side('EVA Air', 'BR131', 40000, '最安の予約サイト'), marketing_code: 'BR', stops: 0, dep: '12:55', arr: '15:05' },
        { ...side('ANA', 'NH5811', 190000, 'Kiwi.com'), marketing_code: 'NH', stops: 0, dep: '12:55', arr: '15:05' },
    ];
    const html = (lang) => pairCard(lang, entries[0], entries[1], entries);
    assert.deepEqual(sellerLines(html('ja')), ['Kiwi.comでの価格']);
    assert.deepEqual(sellerLines(html('en')), ['Price on Kiwi.com']);
    assert.deepEqual(sellerLines(html('pt')), ['Preço em Kiwi.com']);
    for (const lang of ['ja', 'en', 'pt']) assert.doesNotMatch(readable(html(lang)), /最安の予約サイト/, lang);
});
