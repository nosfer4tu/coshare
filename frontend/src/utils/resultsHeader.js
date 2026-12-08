// The two lines at the top of the results page. Pure, no React.
import { titleAirportNames } from '../constants/airportNames.js';
import { formatDateWithWeekday } from './pairSummary.js';

// "関西(KIX)"; a code without a name is shown alone.
export function titleAirport(code) {
    return Object.hasOwn(titleAirportNames, code) ? `${titleAirportNames[code]}(${code})` : code;
}

// "2027年2月22日(月)・大人1名", with "・子供1名" when there are children. An unreadable date is left out.
export function searchSummary(departureDate, adults, children) {
    const day = formatDateWithWeekday(departureDate);
    return [
        // The header names the year; a readable date starts with it.
        day && `${departureDate.slice(0, 4)}年${day}`,
        `大人${adults}名`,
        children > 0 ? `子供${children}名` : null,
    ].filter(Boolean).join('・');
}
