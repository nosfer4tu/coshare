// The trend, data validation and destination pages' own texts. Their data arrives through effects,
// which static rendering does not run, so this covers the dictionaries, the month helper and what
// renders without data.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createSsrServer } from '../testing/ssrServer.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ja from '../i18n/locales/ja.js';
import en from '../i18n/locales/en.js';
import pt from '../i18n/locales/pt.js';
import { formatMonthName } from '../utils/localeDates.js';
import { MATCH_TOLERANCE_PERCENT } from '../utils/verifiedChecks.js';

let server;
let mods;
let renderIn;

before(async () => {
    server = await createSsrServer();
    const load = (path) => server.ssrLoadModule(path);
    const { LanguageContext } = await load('/src/i18n/context.js');
    const { MemoryRouter } = await import('react-router-dom');
    mods = {
        chart: (await load('/src/components/results/PriceTrendChart.jsx')).default,
        destination: (await load('/src/pages/DestinationPage.jsx')).default,
        translate: (await load('/src/i18n/translate.js')).translate,
    };
    renderIn = (lang, element) => renderToStaticMarkup(
        createElement(LanguageContext.Provider, { value: { lang, setLang: () => {} } },
            createElement(MemoryRouter, null, element)));
});

after(async () => {
    await server.close();
});

const pageKeys = Object.keys(ja).filter((key) => /^(trend|verification|destination)\./.test(key));

test('en and pt carry no Japanese in the trend, validation and destination texts', () => {
    const japanese = /[぀-ヿ一-鿿]/;
    assert.ok(pageKeys.length > 30);
    for (const [lang, dictionary] of Object.entries({ en, pt })) {
        for (const key of pageKeys) assert.doesNotMatch(dictionary[key], japanese, `${lang} ${key}`);
    }
});

test('the validation note names the match verdict and the tolerance in every language', () => {
    for (const lang of ['ja', 'en', 'pt']) {
        const label = mods.translate(lang, 'verification.verdictMatch');
        const note = mods.translate(lang, 'verification.note', { label, percent: MATCH_TOLERANCE_PERCENT });
        assert.ok(note.includes(label), lang);
        assert.ok(note.includes(`±${MATCH_TOLERANCE_PERCENT}%`), lang);
        assert.doesNotMatch(note, /\{\w+\}/, lang);
    }
});

test('month names for the month cards', () => {
    assert.equal(formatMonthName(2, 'ja'), '2月');
    assert.equal(formatMonthName(2, 'en'), 'February');
    assert.equal(formatMonthName(2, 'pt'), 'Fevereiro');
    assert.equal(formatMonthName(12, 'pt'), 'Dezembro');
    for (const month of [0, 13, undefined, null]) assert.equal(formatMonthName(month, 'en'), null);
});

test('the empty chart and the destination heading in three languages', () => {
    const chart = (lang) => renderIn(lang, createElement(mods.chart, { data: [] }));
    assert.deepEqual(['ja', 'en', 'pt'].map(chart), ['<p>データがありません</p>', '<p>No data</p>', '<p>Não há dados</p>']);
    const destination = (lang) => renderIn(lang, createElement(mods.destination));
    assert.deepEqual(['ja', 'en', 'pt'].map(destination), ['<h1>DestinationPage</h1>', '<h1>Destinations</h1>', '<h1>Destinos</h1>']);
});
