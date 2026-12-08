import { formatYen, isPanelVisible, skyscannerUrl } from '../../utils/realPrices';
import PairSummary from '../common/PairSummary';
import SkyscannerLink from '../common/SkyscannerLink';
import AirlineTrustBlock from '../common/AirlineTrustBlock';
import { pairOperatingCode } from '../../utils/airlineTrust';
import { allOwnSiteSellers, formatMonthDay, realPairView } from '../../utils/pairSummary';
import { airlineDisplayName } from '../../constants/airlineNames';
import './RealPricesPanel.css';

function times(entry) {
    return `${entry.dep}–${entry.arr}${entry.arr_next_day ? '(翌日)' : ''}`;
}

// The airline as shown; sellers are never translated.
function entryName(entry) {
    return airlineDisplayName(entry.marketing_code, entry.airline);
}

function SummaryLine({ label, entry, trust }) {
    if (!entry) return null;
    return (
        <li className="real-prices__line">
            <span className="real-prices__line-label">{label}</span>
            <span className="real-prices__line-main">
                {entryName(entry)}
                {entry.flight_number ? ` ${entry.flight_number}` : ''}
                <span className="real-prices__line-time">{times(entry)}</span>
            </span>
            <span className="real-prices__price">{formatYen(entry.price_jpy)}</span>
            <span className="real-prices__seller">{entry.seller}</span>
            {trust && (
                <div className="real-prices__line-trust">
                    <AirlineTrustBlock operatingCode={entry.operating_code} trust={trust} />
                </div>
            )}
        </li>
    );
}

function EntriesTable({ entries }) {
    const hasSitePrice = entries.some((e) => e.airline_site_price_jpy != null);
    return (
        <details className="real-prices__details">
            <summary className="real-prices__summary">全{entries.length}件の価格を見る</summary>
            <div className="real-prices__table-wrap">
                <table className="real-prices__table">
                    <thead>
                        <tr>
                            <th scope="col">航空会社</th>
                            <th scope="col">出発–到着</th>
                            <th scope="col" className="real-prices__num">価格</th>
                            <th scope="col">販売元</th>
                            {hasSitePrice && <th scope="col" className="real-prices__num">公式サイト</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {entries.map((entry, index) => (
                            <tr key={`${entry.flight_number ?? entry.airline}-${entry.dep}-${index}`}>
                                <td>
                                    {entryName(entry)}
                                    {entry.flight_number ? ` ${entry.flight_number}` : ''}
                                    {entry.kind === 'lcc' && <span className="real-prices__badge">LCC</span>}
                                    {entry.note && <span className="real-prices__note">{entry.note}</span>}
                                </td>
                                <td>{times(entry)}</td>
                                <td className="real-prices__num">{formatYen(entry.price_jpy)}</td>
                                <td>{entry.seller}</td>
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
// null when the source has none.
function splitSource(source) {
    const match = /^(.*?)[(（](.*)[)）]$/.exec(source ?? '');
    return match ? { name: match[1], method: match[2] } : { name: source, method: null };
}

// Reference prices checked by hand. Rendered apart from the offer cards and never mixed into them.
// `state` comes from useRealPrices; `search` is the normalised { origin, destination, departureDate };
// `trust` is the airline trust document (useAirlineTrust), optional.
function RealPricesPanel({ state, search, trust }) {
    if (!isPanelVisible(state, search)) return null;

    if (state.status !== 'found') {
        return (
            <section className="real-prices real-prices--empty" aria-label="Skyscannerで見つけた価格">
                <p className="real-prices__empty-text">この路線・日付の価格データはまだありません</p>
                <a
                    className="real-prices__link"
                    href={skyscannerUrl(search)}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Skyscannerで同じ路線・日付を見る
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
        });
        return { key: `${pair.cheaper.flight_number}-${pair.pricier.flight_number}`, operatingCode, view };
    });
    // With no Skyscanner seller among the shown prices, the heading and the line under it name
    // neither Skyscanner nor its date.
    const ownSitesOnly = allOwnSiteSellers(
        pairItems.map((item) => item.view),
        [summary.cheapest_lcc, summary.cheapest_full_service],
    );
    const source = splitSource(data.source);
    return (
        <section className="real-prices" aria-labelledby="real-prices-title">
            <h2 id="real-prices-title" className="real-prices__title">
                {ownSitesOnly ? '公式サイトの価格' : 'Skyscannerで見つけた価格'}
            </h2>
            <p className="real-prices__intro">
                {ownSitesOnly ? '価格は取得した時点のものです。' : (
                    <>Skyscannerの価格は<span>{formatMonthDay(data.captured_on) ?? data.captured_on}</span>の確認です。</>
                )}
                現在の価格とは異なる場合があります。
            </p>
            <p className="real-prices__source">
                出典: {source.name}{ownSitesOnly && 'で見つけた公式サイトの価格'}(直行便のみ)
            </p>
            {source.method && (
                <details className="real-prices__about">
                    <summary className="real-prices__about-summary">データについて</summary>
                    <p className="real-prices__about-body">取得方法: {source.method}</p>
                </details>
            )}

            {(summary.cheapest_lcc || summary.cheapest_full_service) && (
                <>
                    {/* Same rule as the header: no Skyscanner wording when every seller is the airline itself. */}
                    {!ownSitesOnly && <p className="real-prices__caption">Skyscanner上の最安</p>}
                    <ul className="real-prices__lines">
                        <SummaryLine label="格安航空の最安" entry={summary.cheapest_lcc} trust={lineTrust(summary.cheapest_lcc)} />
                        <SummaryLine
                            label="大手航空会社の最安"
                            entry={summary.cheapest_full_service}
                            trust={lineTrust(summary.cheapest_full_service)}
                        />
                    </ul>
                </>
            )}

            {pairs.length > 0 && (
                <div className="real-prices__pairs">
                    <h3 className="real-prices__subtitle">同じ便の価格差</h3>
                    <ul className="real-prices__pair-list">
                        {pairItems.map(({ key, operatingCode, view }) => (
                            <li key={key} className="real-prices__pair">
                                <PairSummary
                                    {...view}
                                    operatingCode={operatingCode}
                                    trust={trust}
                                    checkedOn={view.ownSiteSellersOnly ? null : formatMonthDay(data.captured_on) ?? data.captured_on}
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
