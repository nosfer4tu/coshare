// The Notes column of the data validation page: the note in the page's language, English only when
// that language has none. The page loads its rows in an effect, so these tests render the table
// component directly.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createSsrServer } from '../testing/ssrServer.mjs';
import { noteForLanguage } from '../utils/verifiedChecks.js';

const DATA_FILE = new URL('../../../api/_lib/verified_checks_data.json', import.meta.url);
const realChecks = () => JSON.parse(readFileSync(DATA_FILE, 'utf8')).checks.filter((check) => !check.example);

// What React puts in markup for text.
const escapeHtml = (text) => text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#x27;');

let server;
let renderTable;

before(async () => {
    server = await createSsrServer();
    const { LanguageContext } = await server.ssrLoadModule('/src/i18n/context.js');
    const { VerificationTable } = await server.ssrLoadModule('/src/pages/VerificationPage.jsx');
    renderTable = (lang, checks) => renderToStaticMarkup(
        createElement(LanguageContext.Provider, { value: { lang, setLang: () => {} } },
            createElement(VerificationTable, { checks })));
});

after(async () => {
    await server.close();
});

// A real row without any note fields, to build fixtures from.
const bareCheck = (index) => {
    const { notes, notes_ja: notesJa, notes_pt: notesPt, ...rest } = realChecks()[index];
    void notes; void notesJa; void notesPt;
    return rest;
};

const withIds = (checks) => checks.map((check, index) => ({ ...check, id: index + 1 }));

// The first <span> of each notes cell (the note), as the text React escaped.
const noteSpans = (html) => [...html.matchAll(/<td class="verification-page__notes"><span>([\s\S]*?) <\/span>/g)]
    .map((match) => match[1]);

test('noteForLanguage: the translation for ja and pt, English for en', () => {
    const check = { notes: 'English', notes_ja: '日本語', notes_pt: 'Português' };
    assert.equal(noteForLanguage(check, 'ja'), '日本語');
    assert.equal(noteForLanguage(check, 'pt'), 'Português');
    assert.equal(noteForLanguage(check, 'en'), 'English');
});

test('noteForLanguage: English only when that language is missing or blank', () => {
    const check = { notes: 'English', notes_ja: '日本語' };
    assert.equal(noteForLanguage(check, 'pt'), 'English');
    for (const blank of [undefined, null, '', '   ', 5]) {
        assert.equal(noteForLanguage({ notes: 'English', notes_ja: blank }, 'ja'), 'English', String(blank));
    }
});

test('noteForLanguage: a check that only knows the English note, or none, keeps working', () => {
    assert.equal(noteForLanguage({ notes: 'English' }, 'ja'), 'English');
    assert.equal(noteForLanguage({ notes: 'English' }, 'pt'), 'English');
    assert.equal(noteForLanguage({ notes: null }, 'ja'), null);
    assert.equal(noteForLanguage({}, 'pt'), null);
    assert.equal(noteForLanguage(null, 'ja'), null);
});

test('noteForLanguage: English never picks a translation; an unknown language is English', () => {
    const check = { notes: 'English', notes_ja: '日本語', notes_pt: 'Português' };
    assert.equal(noteForLanguage(check, 'en'), 'English');
    assert.equal(noteForLanguage(check, 'fr'), 'English');
    assert.equal(noteForLanguage(check, undefined), 'English');
});

test('the table shows each row\'s ja note in ja, pt note in pt and English note in en', () => {
    const checks = withIds(realChecks());
    assert.ok(checks.length >= 5);
    const expected = { ja: 'notes_ja', pt: 'notes_pt', en: 'notes' };
    for (const [lang, field] of Object.entries(expected)) {
        const spans = noteSpans(renderTable(lang, checks));
        assert.deepEqual(spans, checks.map((check) => escapeHtml(check[field])), lang);
    }
});

test('the three languages show three different notes for the same row', () => {
    const checks = withIds(realChecks());
    for (let index = 0; index < checks.length; index += 1) {
        const shown = ['ja', 'pt', 'en'].map((lang) => noteSpans(renderTable(lang, checks))[index]);
        assert.equal(new Set(shown).size, 3, checks[index].carrier_checked);
    }
});

test('a language with no translation falls back to English, row by row', () => {
    const checks = withIds([
        { ...bareCheck(0), notes: 'English A', notes_ja: '日本語A', notes_pt: 'Português A' },
        { ...bareCheck(1), notes: 'English B', notes_ja: '日本語B' },
        { ...bareCheck(2), notes: 'English C' },
        { ...bareCheck(3), notes: 'English D', notes_ja: '', notes_pt: '  ' },
    ]);
    assert.deepEqual(noteSpans(renderTable('ja', checks)), ['日本語A', '日本語B', 'English C', 'English D']);
    assert.deepEqual(noteSpans(renderTable('pt', checks)), ['Português A', 'English B', 'English C', 'English D']);
    assert.deepEqual(noteSpans(renderTable('en', checks)), ['English A', 'English B', 'English C', 'English D']);
});

test('a row with no note shows only the source link, in every language', () => {
    const checks = withIds([{ ...bareCheck(0), notes: null, notes_ja: null, notes_pt: null }]);
    for (const lang of ['ja', 'en', 'pt']) {
        const html = renderTable(lang, checks);
        assert.match(html, /<td class="verification-page__notes"><a /, lang);
        assert.equal(noteSpans(html).length, 0, lang);
    }
});

test('the source link after the note is the same in every language', () => {
    const checks = withIds(realChecks());
    const links = (lang) => [...renderTable(lang, checks).matchAll(/<a [^>]*>[^<]*<\/a>/g)].map((match) => match[0]);
    assert.ok(links('ja').length >= 5);
    assert.deepEqual(links('en'), links('ja'));
    assert.deepEqual(links('en'), links('pt'));
    assert.match(links('pt')[0], / ↗<\/a>$/);
});
