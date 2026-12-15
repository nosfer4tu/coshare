// Pure helpers for the saved-data line (a search response with data_source "snapshot").
import { formatMonthDayIn } from './localeDates.js';
import { translate } from '../i18n/translate.js';

// The UTC date (YYYY-MM-DD) of a captured_at ISO string, or null when it is not a valid date.
export function snapshotDate(capturedAt) {
    const date = new Date(capturedAt);
    if (typeof capturedAt !== 'string' || Number.isNaN(date.getTime())) return null;
    return date.toISOString().slice(0, 10);
}

// What ResultsPage keeps from a search response: null for live data.
export function snapshotInfo(body) {
    if (!body || body.data_source !== 'snapshot') return null;
    return { capturedAt: body.captured_at };
}

// ja "保存したデータ(11月23日取得)"  en "Saved data (collected Nov 23)"  pt "Dados salvos (obtidos em 23 de nov.)"
export function snapshotNoticeText(capturedAt, lang = 'ja') {
    const date = snapshotDate(capturedAt);
    return date ? translate(lang, 'snapshot.text', { date: formatMonthDayIn(date, lang) }) : null;
}
