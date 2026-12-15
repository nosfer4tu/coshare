// The two lines of the results page's search summary bar. Pure, no React.
import { airportLabel } from './pairSummary.js';
import { airportNamesByLanguage } from '../constants/airportNames.js';
import { formatLongDate } from './localeDates.js';
import { passengerCount } from './passengerSummary.js';
import { translate } from '../i18n/translate.js';

// The cabin names SearchBar offers (the cabin.* keys).
const CABINS = ['economy', 'premium_economy', 'business', 'first'];

// ja "大阪(KIX)", named like the fare cards; en and pt "Osaka (KIX)". A code without a name is shown alone.
export function titleAirport(code, lang = 'ja') {
    if (lang === 'ja') return airportLabel(code);
    const names = airportNamesByLanguage[lang];
    return names && Object.hasOwn(names, code) ? `${names[code]} (${code})` : code;
}

// { date: "2027年2月22日(月)", details: ["大人1名", "エコノミー"] } in ja; en { date: "Mon, Feb 22, 2027",
// details: ["1 adult", "Economy"] }. The children come after the adults when there are any. Kept apart so the
// bar can break between them. An unreadable date is null; an unknown cabin class is left out.
export function searchSummary(departureDate, adults, children, cabinClass, lang = 'ja') {
    const t = (key, params) => translate(lang, key, params);
    return {
        date: formatLongDate(departureDate, lang),
        details: [
            passengerCount('adult', adults, t),
            children > 0 ? passengerCount('child', children, t) : null,
            CABINS.includes(cabinClass) ? t(`cabin.${cabinClass}`) : null,
        ].filter(Boolean),
    };
}
