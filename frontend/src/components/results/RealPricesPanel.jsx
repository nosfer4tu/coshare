import { formatYen, isPanelVisible, skyscannerUrl } from '../../utils/realPrices';
import PairSummary from '../common/PairSummary';
import SkyscannerLink from '../common/SkyscannerLink';
import AirlineTrustBlock from '../common/AirlineTrustBlock';
import { pairOperatingCode } from '../../utils/airlineTrust';
import { allOwnSiteSellers, realPairView } from '../../utils/pairSummary';
import { formatMonthDayIn } from '../../utils/localeDates';
import { noteForLanguage, sellerLabel, sourceMethodLabel } from '../../utils/dataText';
import { useLanguage, useT } from '../../i18n/context.js';
import { airlineDisplayName } from '../../constants/airlineNames';
import { realPairFlightKey } from '../../utils/flightView';
import './RealPricesPanel.css';

function times(entry, t) {
    return `${entry.dep}–${entry.arr}${entry.arr_next_day ? t('flight.nextDay') : ''}`;
}

// The airline as shown (the Japanese name in ja, the data's English name otherwise).
function entryName(entry, lang) {
    return airlineDisplayName(entry.marketing_code, entry.airline, lang);
}

// The seller as shown after a price: null for the generic seller, which is never named (see dataText.js).
function entrySeller(entry, lang) {
    return sellerLabel(entry.seller, { airline: entry.airline, code: entry.marketing_code, lang });
}

// "Skyscannerの価格は{date}の確認です。…" with the date in its own element: the text is split where the
// {date} mark stands.
function withDate(text, date) {
    const [before, after = ''] = text.split('{date}');
    return <>{before}<span>{date}</span>{after}</>;
}

function SummaryLine({ label, entry, trust }) {
    const t = useT();
    const { lang } = useLanguage();
    if (!entry) return null;
    const seller = entrySeller(entry, lang);
    return (
        <li className="real-prices__line">
            <span className="real-prices__line-label">{label}</span>
            <span className="real-prices__line-main">
                {entryName(entry, lang)}
                {entry.flight_number ? ` ${entry.flight_number}` : ''}
                <span className="real-prices__line-time">{times(entry, t)}</span>
            </span>
            <span className="real-prices__price">{formatYen(entry.price_jpy)}</span>
            {seller !== null && <span className="real-prices__seller">{seller}</span>}
            {trust && (
                <div className="real-prices__line-trust">
                    <AirlineTrustBlock operatingCode={entry.operating_code} trust={trust} />
                </div>
            )}
        </li>
    );
}

function EntriesTable({ entries }) {
    const t = useT();
    const { lang } = useLanguage();
    const hasSitePrice = entries.some((e) => e.airline_site_price_jpy != null);
    // A column of unnamed (generic) sellers would be empty, so it is left out; in a mixed table the unnamed ones show a dash.
    const hasSeller = entries.some((e) => entrySeller(e, lang) !== null);
    return (
        <details className="real-prices__details">
            <summary className="real-prices__summary">{t('prices.tableSummary', { n: entries.length })}</summary>
            <div className="real-prices__table-wrap">
                <table className="real-prices__table">
                    <thead>
                        <tr>
                            <th scope="col">{t('prices.colAirline')}</th>
                            <th scope="col">{t('prices.colTimes')}</th>
                            <th scope="col" className="real-prices__num">{t('prices.colPrice')}</th>
                            {hasSeller && <th scope="col">{t('prices.colSeller')}</th>}
                            {hasSitePrice && <th scope="col" className="real-prices__num">{t('prices.colSite')}</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {entries.map((entry, index) => (
                            <tr key={`${entry.flight_number ?? entry.airline}-${entry.dep}-${index}`}>
                                <td>
                                    {entryName(entry, lang)}
                                    {entry.flight_number ? ` ${entry.flight_number}` : ''}
                                    {entry.kind === 'lcc' && <span className="real-prices__badge">LCC</span>}
                                    {entry.note && <span className="real-prices__note">{noteForLanguage(entry, lang)}</span>}
                                </td>
                                <td>{times(entry, t)}</td>
                                <td className="real-prices__num">{formatYen(entry.price_jpy)}</td>
                                {hasSeller && <td>{entrySeller(entry, lang) ?? '–'}</td>}
                                {hasSitePrice && (
                                    <td className="real-prices__num">
                                        {entry.airline_site_price_jpy != null ? formatYen(entry.airline_site_price_jpy) : '–'}
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </details>
    );
}

// "Skyscanner(スクレイパーAPI・一部手動確認)" as its name and the method in the brackets; the method is
// null when the source has none. The name is a brand; the method is looked up by its exact text for the screen.
function splitSource(source) {
    const match = /^(.*?)[(（](.*)[)）]$/.exec(source ?? '');
    return match ? { name: match[1], method: match[2] } : { name: source, method: null };
}

// Reference prices checked by hand. Rendered apart from the offer cards and never mixed into them.
// `state` comes from useRealPrices; `search` is the normalised { origin, destination, departureDate };
// `trust` is the airline trust document (useAirlineTrust), optional.
function RealPricesPanel({ state, search, trust }) {
    const t = useT();
    const { lang } = useLanguage();
    if (!isPanelVisible(state, search)) return null;

    if (state.status !== 'found') {
        return (
            <section className="real-prices real-prices--empty" aria-label={t('prices.titleSkyscanner')}>
                <p className="real-prices__empty-text">{t('prices.emptyText')}</p>
                <a
                    className="real-prices__link"
                    href={skyscannerUrl(search)}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    {t('prices.emptyLink')}
                </a>
            </section>
        );
    }

    const { data } = state;
    const summary = data.summary ?? {};
    const pairs = Array.isArray(summary.codeshare_pairs) ? summary.codeshare_pairs : [];
    // One trust block per operating flight or pair: a cheapest line whose flight is already
    // covered by a pair's block (or by the line above it) gets none of its own.
    const covered = new Set(
        pairs
            .filter((pair) => pairOperatingCode(pair, data.entries))
            .flatMap((pair) => [pair.cheaper.flight_number, pair.pricier.flight_number]),
    );
    const lineTrust = (entry) => (entry && !covered.has(entry.flight_number) ? trust : null);
    const pairItems = pairs.map((pair) => {
        const operatingCode = pairOperatingCode(pair, data.entries);
        const view = realPairView({
            pair,
            entries: data.entries,
            search,
            date: data.flight_date,
            operatingCode,
            trust,
            lang,
        });
        return { key: `${pair.cheaper.flight_number}-${pair.pricier.flight_number}`, flightKey: realPairFlightKey(pair), operatingCode, view };
    });
    // With no Skyscanner seller among the shown prices, the heading and the line under it name
    // neither Skyscanner nor its date.
    const ownSitesOnly = allOwnSiteSellers(
        pairItems.map((item) => item.view),
        [summary.cheapest_lcc, summary.cheapest_full_service],
    );
    const source = splitSource(data.source);
    const checkedOn = formatMonthDayIn(data.captured_on, lang) ?? data.captured_on;
    return (
        <section className="real-prices" aria-labelledby="real-prices-title">
            <h2 id="real-prices-title" className="real-prices__title">
                {ownSitesOnly ? t('prices.titleOwn') : t('prices.titleSkyscanner')}
            </h2>
            <p className="real-prices__intro">
                {ownSitesOnly ? t('prices.introOwn') : withDate(t('prices.introChecked'), checkedOn)}
            </p>
            {/* The name is a brand; the method is translated through a lookup on its exact text (dataText.js). */}
            <p className="real-prices__source">
                {t(ownSitesOnly ? 'prices.sourceOwn' : 'prices.source', { name: source.name })}
            </p>
            {source.method && (
                <details className="real-prices__about">
                    <summary className="real-prices__about-summary">{t('prices.aboutSummary')}</summary>
                    <p className="real-prices__about-body">{t('prices.aboutMethod', { method: sourceMethodLabel(source.method, lang) })}</p>
                </details>
            )}

            {(summary.cheapest_lcc || summary.cheapest_full_service) && (
                <>
                    {/* Same rule as the header: no Skyscanner wording when every seller is the airline itself. */}
                    {!ownSitesOnly && <p className="real-prices__caption">{t('prices.caption')}</p>}
                    <ul className="real-prices__lines">
                        <SummaryLine label={t('prices.cheapestLcc')} entry={summary.cheapest_lcc} trust={lineTrust(summary.cheapest_lcc)} />
                        <SummaryLine
                            label={t('prices.cheapestFull')}
                            entry={summary.cheapest_full_service}
                            trust={lineTrust(summary.cheapest_full_service)}
                        />
                    </ul>
                </>
            )}

            {pairs.length > 0 && (
                <div className="real-prices__pairs">
                    <h3 className="real-prices__subtitle">{t('prices.pairsTitle')}</h3>
                    <ul className="real-prices__pair-list">
                        {pairItems.map(({ key, flightKey, operatingCode, view }) => (
                            <li key={key} className="real-prices__pair">
                                <PairSummary
                                    {...view}
                                    flightKey={flightKey}
                                    operatingCode={operatingCode}
                                    trust={trust}
                                    checkedOn={view.ownSiteSellersOnly ? null : checkedOn}
                                />
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {/* One link for the whole panel: it searches the route and date, not a pair. */}
            <div className="real-prices__search">
                <SkyscannerLink href={skyscannerUrl(search)} />
            </div>

            <EntriesTable entries={data.entries} />
        </section>
    );
}

export default RealPricesPanel;
