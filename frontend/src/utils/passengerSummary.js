// "大人1名・エコノミー" / "2 adults, 1 child, Economy": the passengers and cabin of a search in one line.
// `t` is the translate function of useT(). An unknown cabin class is left out.
const CABINS = ['economy', 'premium_economy', 'business', 'first'];

// "大人2名", "2 adults", "1 criança": type is 'adult' or 'child'.
export function passengerCount(type, n, t) {
    return t(`passengers.${type}.${n === 1 ? 'one' : 'other'}`, { n });
}

export function passengerSummary({ adults, children, cabinClass }, t) {
    return [
        passengerCount('adult', adults, t),
        children > 0 ? passengerCount('child', children, t) : null,
        CABINS.includes(cabinClass) ? t(`cabin.${cabinClass}`) : null,
    ].filter(Boolean).join(t('passengers.join'));
}
