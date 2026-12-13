// "大人1名・エコノミー" / "2 adults, 1 child, Economy": the passengers and cabin of a search in one line.
// `t` is the translate function of useT(). An unknown cabin class is left out.
const CABINS = ['economy', 'premium_economy', 'business', 'first'];

export function passengerSummary({ adults, children, cabinClass }, t) {
    const count = (type, n) => t(`passengers.${type}.${n === 1 ? 'one' : 'other'}`, { n });
    return [
        count('adult', adults),
        children > 0 ? count('child', children) : null,
        CABINS.includes(cabinClass) ? t(`cabin.${cabinClass}`) : null,
    ].filter(Boolean).join(t('passengers.join'));
}
