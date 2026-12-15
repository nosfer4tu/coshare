// Pure helpers for the operator-based airline trust block. The facts come only from
// GET /api/airline-trust (api/_lib/airline_trust.json); nothing here adds or infers any.
// Ratings always describe the OPERATING airline, never the marketing one.

import { formatFullDateIn } from './localeDates.js';
import { translate } from '../i18n/translate.js';

const ALLIANCE_KEYS = { star: 'trust.allianceStar', skyteam: 'trust.allianceSkyteam', oneworld: 'trust.allianceOneworld' };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// The calendar date in the viewer's time zone, comparable with an ISO date string.
function localIsoDate(date) {
    const pad = (value) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// "not_found" is only a search without a match, so it shows no line, like missing data. The expiry
// keeps its year in every language: "2027年3月1日まで", "until Mar 1, 2027", "até 1 de mar. de 2027".
function iosaLine(iosa, today, lang) {
    const date = iosa?.status === 'registered' ? ISO_DATE.exec(iosa.expires ?? '') : null;
    if (!date) return null;
    if (iosa.expires < localIsoDate(today)) {
        return { kind: 'expired', text: translate(lang, 'trust.iosaExpired') };
    }
    return {
        kind: 'registered',
        expires: iosa.expires,
        text: translate(lang, 'trust.iosaRegistered', { date: formatFullDateIn(iosa.expires, lang) ?? iosa.expires }),
    };
}

function allianceLine(alliance, lang) {
    if (!Object.hasOwn(ALLIANCE_KEYS, alliance ?? '')) return null;
    return translate(lang, 'trust.alliance', { alliance: translate(lang, ALLIANCE_KEYS[alliance]) });
}

// A score out of 7. The text is the stored number, never rounded.
function score(value, suffix = '') {
    return Number.isFinite(value) ? { value, text: `${value}/7${suffix}` } : null;
}

// The lines to show for one airline entry, or null when there is nothing to show.
// `sources` names only the sources that contributed a line.
export function buildTrustView(entry, today = new Date(), lang = 'ja') {
    if (!entry) return null;
    const ratings = entry.airlineratings;
    const iosa = iosaLine(entry.iosa, today, lang);
    const alliance = allianceLine(entry.alliance, lang);
    const safety = score(ratings?.safety, ratings?.safety_plus === true ? ' PLUS' : '');
    const product = score(ratings?.product);
    const rated = Boolean(safety || product);
    if (!iosa && !alliance && !rated) return null;
    return {
        iosa,
        alliance,
        safety,
        product,
        ratingsUrl: rated ? ratings.url ?? null : null,
        sources: [
            iosa && translate(lang, 'trust.sourceIosa'),
            alliance && translate(lang, 'trust.sourceAlliances'),
            rated && 'AirlineRatings.com',
        ].filter(Boolean),
    };
}

// The entry for an IATA airline code in the fetched document, or null.
export function findTrustEntry(trust, code) {
    const airlines = trust?.airlines;
    const key = String(code ?? '').toUpperCase();
    return airlines && Object.hasOwn(airlines, key) ? airlines[key] : null;
}

// Whose trust block the offers of one card get: { code, name, sameFlight }, or null.
// Only offers known to be nonstop: on a connection the operating keys describe the last leg,
// and rows without 'Segment Count' may be connections.
export function groupOperator(offers) {
    if (!offers.every((offer) => offer["Segment Count"] === 1)) return null;
    return {
        code: offers[0]["Operating IATA"],
        name: offers[0]["Operating Carrier"],
        sameFlight: new Set(offers.map((offer) => offer["Marketing IATA"]).filter(Boolean)).size > 1,
    };
}

// The operating carrier of a real-price pair: the operating_code recorded on its flights (the
// data puts it on one of the two). Null when neither has one or they disagree; a marketing
// code is never used instead.
export function pairOperatingCode(pair, entries) {
    const numbers = [pair.cheaper.flight_number, pair.pricier.flight_number];
    const codes = new Set(
        (entries ?? [])
            .filter((entry) => numbers.includes(entry.flight_number) && entry.operating_code)
            .map((entry) => entry.operating_code),
    );
    return codes.size === 1 ? [...codes][0] : null;
}
