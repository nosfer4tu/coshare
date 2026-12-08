// The two lines of the results page's search summary bar. Pure, no React.
import { airportLabel, formatDateWithWeekday, SEPARATOR } from './pairSummary.js';

// The names SearchBar offers in its cabin class list.
const CABIN_NAMES = {
    economy: 'エコノミー',
    premium_economy: 'プレミアムエコノミー',
    business: 'ビジネス',
    first: 'ファースト',
};

// "大阪(KIX)", named like the fare cards; a code without a name is shown alone.
export function titleAirport(code) {
    return airportLabel(code);
}

// "2027年2月22日(月) ・ 大人1名 ・ エコノミー" (U+00A0 before each "・"), with 子供 when there are
// children. An unreadable date or an unknown cabin class is left out.
export function searchSummary(departureDate, adults, children, cabinClass) {
    const day = formatDateWithWeekday(departureDate);
    return [
        // The header names the year; a readable date starts with it.
        day && `${departureDate.slice(0, 4)}年${day}`,
        `大人${adults}名`,
        children > 0 ? `子供${children}名` : null,
        Object.hasOwn(CABIN_NAMES, cabinClass) ? CABIN_NAMES[cabinClass] : null,
    ].filter(Boolean).join(SEPARATOR);
}
