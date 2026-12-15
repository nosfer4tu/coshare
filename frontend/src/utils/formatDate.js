// Duffel times are local airport times such as "2027-02-22T11:15:00". They are read as written,
// so the browser's time zone can never shift the day or the hour. Times stay 24-hour in every language.
import { formatMonthDayIn } from './localeDates.js';

const LOCAL_DATE_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/;

// ja "2月22日 11:15"  en "Feb 22 11:15"  pt "22 de fev. 11:15", the style the rest of the page uses.
// Null for anything that is not a real date-time, so the caller can leave the field out.
export function formatMonthDayTime(isoLocal, lang = 'ja') {
    const match = LOCAL_DATE_TIME.exec(isoLocal ?? '');
    if (!match) return null;
    const day = formatMonthDayIn(match[1], lang);
    return day ? `${day} ${match[2]}` : null;
}

// The two ends of a flight as shown on a card: { departure: "2月22日 09:30", arrival: "23:40" }.
// The arrival drops its date when it is the same day, and keeps it ("2月23日 21:50") when it is
// not. Either end is null when its time is missing or not a real date-time.
export function formatDepartureArrival(departureIso, arrivalIso, lang = 'ja') {
    const departure = formatMonthDayTime(departureIso, lang);
    const arrival = formatMonthDayTime(arrivalIso, lang);
    if (!departure || !arrival) return { departure, arrival };
    const sameDay = departureIso.slice(0, 10) === arrivalIso.slice(0, 10);
    return { departure, arrival: sameDay ? arrivalIso.slice(11, 16) : arrival };
}
