// Duffel times are local airport times such as "2027-02-22T11:15:00". They are read as written,
// so the browser's time zone can never shift the day or the hour.
const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/;

// "2月22日 11:15", the style the rest of the page uses. Null for anything that is not a real
// date-time, so the caller can leave the field out.
export function formatMonthDayTime(isoLocal) {
    const match = LOCAL_DATE_TIME.exec(isoLocal ?? '');
    if (!match) return null;
    const [year, month, day] = match.slice(1, 4).map(Number);
    const date = new Date(year, month - 1, day);
    if (date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    return `${month}月${day}日 ${match[4]}`;
}
