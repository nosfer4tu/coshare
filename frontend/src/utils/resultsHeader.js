// The two lines at the top of the results page. Pure, no React.
import { titleAirportNames } from '../constants/airportNames.js';
import { formatDateWithWeekday } from './pairSummary.js';

// "関西(KIX)"; a code without a name is shown alone.
export function titleAirport(code) {
    return Object.hasOwn(titleAirportNames, code) ? `${titleAirportNames[code]}(${code})` : code;
}

// "2月22日(月)・大人1名", with "・子供1名" when there are children. An unreadable date is left out.
export function searchSummary(departureDate, adults, children) {
    return [
        formatDateWithWeekday(departureDate),
        `大人${adults}名`,
        children > 0 ? `子供${children}名` : null,
    ].filter(Boolean).join('・');
}
