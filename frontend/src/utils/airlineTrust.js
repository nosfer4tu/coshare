// Pure helpers for the operator-based airline trust block. The facts come only from
// GET /api/airline-trust (api/_lib/airline_trust.json); nothing here adds or infers any.
// Ratings always describe the OPERATING airline, never the marketing one.

const ALLIANCE_NAMES = { star: 'スターアライアンス', skyteam: 'スカイチーム', oneworld: 'ワンワールド' };

const SOURCE_IOSA = 'IATA IOSA登録簿';
const SOURCE_ALLIANCES = '各航空連合';
const SOURCE_RATINGS = 'AirlineRatings.com';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// The calendar date in the viewer's time zone, comparable with an ISO date string.
function localIsoDate(date) {
    const pad = (value) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// "not_found" is only a search without a match, so it shows no line, like missing data.
function iosaLine(iosa, today) {
    const date = iosa?.status === 'registered' ? ISO_DATE.exec(iosa.expires ?? '') : null;
    if (!date) return null;
    if (iosa.expires < localIsoDate(today)) {
        return { kind: 'expired', text: 'IOSA登録期限を過ぎています(要確認)' };
    }
    const [, year, month, day] = date;
    return {
        kind: 'registered',
        expires: iosa.expires,
        text: `国際安全監査(IOSA)に登録 ・ ${year}年${Number(month)}月${Number(day)}日まで`,
    };
}

function allianceLine(alliance) {
    if (!Object.hasOwn(ALLIANCE_NAMES, alliance ?? '')) return null;
    return `航空連合に加盟(${ALLIANCE_NAMES[alliance]})`;
}

// A score out of 7. The text is the stored number, never rounded.
function score(value, suffix = '') {
    return Number.isFinite(value) ? { value, text: `${value}/7${suffix}` } : null;
}

// The lines to show for one airline entry, or null when there is nothing to show.
// `sources` names only the sources that contributed a line.
export function buildTrustView(entry, today = new Date()) {
    if (!entry) return null;
    const ratings = entry.airlineratings;
    const iosa = iosaLine(entry.iosa, today);
    const alliance = allianceLine(entry.alliance);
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
        sources: [iosa && SOURCE_IOSA, alliance && SOURCE_ALLIANCES, rated && SOURCE_RATINGS].filter(Boolean),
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
