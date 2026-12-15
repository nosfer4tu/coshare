// Dates in each language, built from the YYYY-MM-DD string itself. The weekday comes from UTC
// arithmetic on the three numbers, so no time zone can shift the day. Pure, no Intl: the output
// does not depend on the browser's locale data.

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const WEEKDAYS = {
    ja: ['日', '月', '火', '水', '木', '金', '土'],
    en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    pt: ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'],
};
const MONTHS = {
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    pt: ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'],
};

// { year, month, day, weekday (0 = Sunday) }, or null for anything that is not a real date.
function parts(isoDate) {
    const match = ISO_DATE.exec(isoDate ?? '');
    if (!match) return null;
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return { year, month, day, weekday: date.getUTCDay() };
}

// Full month names, for a month that stands on its own (the trend page's month cards).
const MONTH_NAMES = {
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    pt: ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'],
};

const known = (lang) => (Object.hasOwn(WEEKDAYS, lang) ? lang : 'ja');

// ja "2027年2月22日(月)"  en "Mon, Feb 22, 2027"  pt "seg., 22 de fev. de 2027"
export function formatLongDate(isoDate, lang) {
    const date = parts(isoDate);
    if (!date) return null;
    const code = known(lang);
    const weekday = WEEKDAYS[code][date.weekday];
    if (code === 'en') return `${weekday}, ${MONTHS.en[date.month - 1]} ${date.day}, ${date.year}`;
    if (code === 'pt') return `${weekday}, ${date.day} de ${MONTHS.pt[date.month - 1]} de ${date.year}`;
    return `${date.year}年${date.month}月${date.day}日(${weekday})`;
}

// ja "12月1日"  en "Dec 1"  pt "1 de dez."
export function formatMonthDayIn(isoDate, lang) {
    const date = parts(isoDate);
    if (!date) return null;
    const code = known(lang);
    if (code === 'en') return `${MONTHS.en[date.month - 1]} ${date.day}`;
    if (code === 'pt') return `${date.day} de ${MONTHS.pt[date.month - 1]}`;
    return `${date.month}月${date.day}日`;
}

// ja "2月22日(月)"  en "Mon, Feb 22"  pt "seg., 22 de fev.": the day and weekday, no year (the fare cards).
export function formatMonthDayWeekday(isoDate, lang) {
    const date = parts(isoDate);
    if (!date) return null;
    const code = known(lang);
    const weekday = WEEKDAYS[code][date.weekday];
    if (code === 'en') return `${weekday}, ${MONTHS.en[date.month - 1]} ${date.day}`;
    if (code === 'pt') return `${weekday}, ${date.day} de ${MONTHS.pt[date.month - 1]}`;
    return `${date.month}月${date.day}日(${weekday})`;
}

// ja "2027年2月22日"  en "Feb 22, 2027"  pt "22 de fev. de 2027": the full date without the weekday.
export function formatFullDateIn(isoDate, lang) {
    const date = parts(isoDate);
    if (!date) return null;
    const code = known(lang);
    if (code === 'en') return `${MONTHS.en[date.month - 1]} ${date.day}, ${date.year}`;
    if (code === 'pt') return `${date.day} de ${MONTHS.pt[date.month - 1]} de ${date.year}`;
    return `${date.year}年${date.month}月${date.day}日`;
}

// ja "2月"  en "February"  pt "Fevereiro", for a month number 1-12. Null for anything else.
export function formatMonthName(month, lang) {
    if (!Number.isInteger(month) || month < 1 || month > 12) return null;
    const code = known(lang);
    return code === 'ja' ? `${month}月` : MONTH_NAMES[code][month - 1];
}
