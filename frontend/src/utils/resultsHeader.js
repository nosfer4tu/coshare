// The two lines of the results page's search summary bar. Pure, no React.
import { airportLabel, formatDateWithWeekday } from './pairSummary.js';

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

// { date: "2027年2月22日(月)", details: ["大人1名", "エコノミー"] }, with 子供 after the adults when
// there are children. Kept apart so the bar can break between them. An unreadable date is null; an
// unknown cabin class is left out.
export function searchSummary(departureDate, adults, children, cabinClass) {
    const day = formatDateWithWeekday(departureDate);
    return {
        // The header names the year; a readable date starts with it.
        date: day ? `${departureDate.slice(0, 4)}年${day}` : null,
        details: [
            `大人${adults}名`,
            children > 0 ? `子供${children}名` : null,
            Object.hasOwn(CABIN_NAMES, cabinClass) ? CABIN_NAMES[cabinClass] : null,
        ].filter(Boolean),
    };
}
