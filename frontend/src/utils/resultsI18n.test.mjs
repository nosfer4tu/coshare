// The results page's header, saved-data line and date formats in ja, en and pt (pure helpers, no React).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchSummary, titleAirport } from './resultsHeader.js';
import { snapshotNoticeText } from './snapshotNotice.js';
import { formatMonthDayIn } from './localeDates.js';
import { formatDateWithWeekday, formatMonthDay, SEPARATOR } from './pairSummary.js';
import ja from '../i18n/locales/ja.js';
import en from '../i18n/locales/en.js';
import pt from '../i18n/locales/pt.js';

test('summary text in three languages: 1 adult', () => {
    assert.deepEqual(searchSummary('2027-02-22', 1, 0, 'economy', 'ja'),
        { date: '2027年2月22日(月)', details: ['大人1名', 'エコノミー'] });
    assert.deepEqual(searchSummary('2027-02-22', 1, 0, 'economy', 'en'),
        { date: 'Mon, Feb 22, 2027', details: ['1 adult', 'Economy'] });
    assert.deepEqual(searchSummary('2027-02-22', 1, 0, 'economy', 'pt'),
        { date: 'seg., 22 de fev. de 2027', details: ['1 adulto', 'Econômica'] });
});

test('summary text in three languages: 2 adults and 1 child, singular and plural', () => {
    assert.deepEqual(searchSummary('2027-02-22', 2, 1, 'business', 'ja').details, ['大人2名', '子供1名', 'ビジネス']);
    assert.deepEqual(searchSummary('2027-02-22', 2, 1, 'business', 'en').details, ['2 adults', '1 child', 'Business']);
    assert.deepEqual(searchSummary('2027-02-22', 2, 1, 'business', 'pt').details, ['2 adultos', '1 criança', 'Executiva']);
    assert.deepEqual(searchSummary('2027-02-22', 1, 2, 'first', 'en').details, ['1 adult', '2 children', 'First']);
    assert.deepEqual(searchSummary('2027-02-22', 1, 2, 'first', 'pt').details, ['1 adulto', '2 crianças', 'Primeira classe']);
});

test('summary text: the cabin names are the form\'s cabin.* keys; an unknown cabin and an unreadable date are left out', () => {
    const dictionaries = { ja, en, pt };
    for (const lang of ['ja', 'en', 'pt']) {
        for (const cabin of ['economy', 'premium_economy', 'business', 'first']) {
            assert.equal(searchSummary('2027-02-22', 1, 0, cabin, lang).details.at(-1), dictionaries[lang][`cabin.${cabin}`], `${lang} ${cabin}`);
        }
        assert.equal(searchSummary('2027-02-22', 1, 0, 'zzz', lang).details.length, 1, lang);
        assert.equal(searchSummary('not a date', 1, 0, 'economy', lang).date, null, lang);
    }
});

test('summary text: without a language it is Japanese, as before', () => {
    assert.deepEqual(searchSummary('2027-02-22', 1, 0, 'economy'), searchSummary('2027-02-22', 1, 0, 'economy', 'ja'));
});

test('summary date in ja is the year plus the fare cards\' date, on every day of 2026 to 2028', () => {
    for (let time = Date.UTC(2026, 0, 1); time < Date.UTC(2029, 0, 1); time += 86400000) {
        const iso = new Date(time).toISOString().slice(0, 10);
        assert.equal(searchSummary(iso, 1, 0, 'economy', 'ja').date, `${iso.slice(0, 4)}年${formatDateWithWeekday(iso)}`, iso);
    }
});

test('the ja separator is the one the bar always had', () => {
    assert.equal(ja['summary.separator'], SEPARATOR);
});

test('route names: ja as the fare cards, en and pt from their own maps, unknown codes alone', () => {
    assert.equal(titleAirport('KIX'), '大阪(KIX)');
    assert.equal(titleAirport('KIX', 'ja'), '大阪(KIX)');
    assert.equal(titleAirport('KIX', 'en'), 'Osaka (KIX)');
    assert.equal(titleAirport('NRT', 'en'), 'Tokyo (NRT)');
    assert.equal(titleAirport('NRT', 'pt'), 'Tóquio (NRT)');
    assert.equal(titleAirport('BOM', 'pt'), 'Mumbai (BOM)');
    for (const lang of ['ja', 'en', 'pt']) assert.equal(titleAirport('LAX', lang), 'LAX', lang);
});

test('the month and day of a check date: Nov 23 and Dec 1 in three languages', () => {
    assert.equal(formatMonthDayIn('2026-11-23', 'ja'), '11月23日');
    assert.equal(formatMonthDayIn('2026-11-23', 'en'), 'Nov 23');
    assert.equal(formatMonthDayIn('2026-11-23', 'pt'), '23 de nov.');
    assert.equal(formatMonthDayIn('2026-12-01', 'ja'), '12月1日');
    assert.equal(formatMonthDayIn('2026-12-01', 'en'), 'Dec 1');
    assert.equal(formatMonthDayIn('2026-12-01', 'pt'), '1 de dez.');
    assert.equal(formatMonthDayIn('2026-11-23', 'ja'), formatMonthDay('2026-11-23'));
});

test('the saved-data line in three languages; ja is the old text', () => {
    assert.equal(snapshotNoticeText('2026-11-23T05:55:02Z'), '保存したデータ(11月23日取得)');
    assert.equal(snapshotNoticeText('2026-11-23T05:55:02Z', 'ja'), '保存したデータ(11月23日取得)');
    assert.equal(snapshotNoticeText('2026-11-23T05:55:02Z', 'en'), 'Saved data (collected Nov 23)');
    assert.equal(snapshotNoticeText('2026-11-23T05:55:02Z', 'pt'), 'Dados salvos (obtidos em 23 de nov.)');
    for (const lang of ['ja', 'en', 'pt']) assert.equal(snapshotNoticeText('nope', lang), null, lang);
});
