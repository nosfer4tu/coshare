import { useEffect, useMemo, useState } from 'react';
import GapBar from './GapBar';
import AirlineTrustBlock from './AirlineTrustBlock';
import SkyscannerLink from './SkyscannerLink';
import { formatYen } from '../../utils/realPrices';
import {
    airportLabel, arrivalMarker, clipboardAvailable, createCopyConfirmation, formatDateWithWeekday, searchMemo,
    SEPARATOR,
} from '../../utils/pairSummary';
import { airlineDisplayName } from '../../constants/airlineNames';
import './PairSummary.css';

// One fare as a row: code badge | name, flight number and the small lines | price | official-site
// button. The badge is the airline's own two-letter code from the data, decoration only (the name
// beside it says the same), so it is hidden from screen readers.
function FareBox({ fare, isCheaper }) {
    const name = airlineDisplayName(fare.airlineCode, fare.airline);
    return (
        <li className="pair-summary__fare">
            {fare.airlineCode && <span className="mono pair-summary__code" aria-hidden="true">{fare.airlineCode}</span>}
            <div className="pair-summary__fare-main">
                <div className="pair-summary__fare-head">
                    <p className="pair-summary__fare-name">
                        {[name, fare.flightNumber].filter(Boolean).join(' ')}
                    </p>
                    {isCheaper && <span className="pair-summary__tag">安い</span>}
                </div>
                {fare.priceSource && <p className="pair-summary__seller">{fare.priceSource}</p>}
                {fare.badge}
                {fare.sitePrice != null && (
                    <p className="pair-summary__other-price">
                        {`${fare.siteLabel}: `}<span className="mono">{formatYen(fare.sitePrice)}</span>
                    </p>
                )}
                {fare.sellerPrice != null && (
                    <p className="pair-summary__other-price">
                        Skyscanner上の最安: <span className="mono">{formatYen(fare.sellerPrice)}</span>({fare.seller})
                    </p>
                )}
            </div>
            <p className={`mono pair-summary__price${isCheaper ? ' pair-summary__price--cheaper' : ''}`}>
                {formatYen(fare.price)}
            </p>
            <div className="pair-summary__action">
                {fare.officialUrl ? (
                    <a
                        className="pair-summary__button"
                        href={fare.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${name}公式サイトで探す`}
                    >
                        公式サイトで探す ↗
                    </a>
                ) : (
                    <p className="pair-summary__no-site">公式サイトで検索してください</p>
                )}
            </div>
        </li>
    );
}

// One end of the route: the time large, the airport under it. Renders nothing when both are unknown.
function RouteEnd({ time, airport, marker }) {
    if (!time && !airport) return null;
    return (
        <div className="pair-summary__end">
            {time && (
                <p className="mono pair-summary__time">
                    {time}
                    {marker && <span className="pair-summary__marker">{marker}</span>}
                </p>
            )}
            {airport && <p className="pair-summary__airport">{airportLabel(airport)}</p>}
        </div>
    );
}

// The top scan row: departure | thin line carrying the date and "直行" | arrival, and the gap
// headline at its right (under it on narrow screens). No duration: the data has none.
function ScanRow({ flight, hasGap, gap }) {
    const { origin, destination, departure, arrival, stops } = flight;
    const line = [formatDateWithWeekday(flight.date), stops].filter(Boolean).join(SEPARATOR);
    const hasRoute = Boolean(departure || arrival || origin || destination);
    return (
        <div className="pair-summary__scan">
            {(hasRoute || line) && (
                <div className="pair-summary__route">
                    <RouteEnd time={departure} airport={origin} />
                    <div className="pair-summary__path">
                        {line && <p className="pair-summary__path-text">{line}</p>}
                        <span className="pair-summary__path-line" aria-hidden="true" />
                    </div>
                    <RouteEnd time={arrival} airport={destination} marker={arrival ? arrivalMarker(flight) : ''} />
                </div>
            )}
            {hasGap ? (
                <p className="pair-summary__headline">
                    <span className="mono">{formatYen(gap)}</span> 安い
                </p>
            ) : (
                <p className="pair-summary__headline pair-summary__headline--tie">どちらも同じ価格です</p>
            )}
        </div>
    );
}

// The copy button exists only while the clipboard can be used; a failed copy removes it. A
// successful copy shows 「コピーしました」 on the button for about two seconds, announced politely.
function SearchMemo({ memo }) {
    const [copyFailed, setCopyFailed] = useState(false);
    const [copied, setCopied] = useState(false);
    const confirmation = useMemo(() => createCopyConfirmation({ show: setCopied }), []);
    useEffect(() => () => confirmation.cancel(), [confirmation]);
    const copy = async () => {
        if (!(await confirmation.copy(memo.copyText))) setCopyFailed(true);
    };
    return (
        <div className="pair-summary__memo">
            <p className="pair-summary__memo-text">{memo.text}</p>
            {!copyFailed && clipboardAvailable() && (
                <span aria-live="polite">
                    <button type="button" className="pair-summary__copy" onClick={copy}>
                        {copied ? 'コピーしました' : 'コピー'}
                    </button>
                </span>
            )}
        </div>
    );
}

// One flight sold as two fares, in two levels: what to buy where (always visible), and why
// (closed under くわしく見る). Used by both the Duffel pair card and the real-price panel.
//   flight / fares: the shapes built in utils/pairSummary.js; fares are [cheaper, pricier].
//   gap: pricier minus cheaper; 0 is a tie.
//   showSellerNote: say that the shown prices are sellers' prices (real prices only).
//   operatorName / operatorCode: the operating carrier's name in the data and its IATA code, or null
//     when unknown. Airlines are shown by their Japanese display name where the code has one.
//   operatingCode / trustName / trust: passed on to the airline trust block.
//   searchHref: a Skyscanner link inside this summary (optional).
//   checkedOn: the date the Skyscanner prices were checked (optional). Official-site prices
//     carry their own date in the fare boxes.
//   children: further level-2 content.
function PairSummary({
    flight, fares, gap, showSellerNote, operatorName, operatorCode, operatingCode, trustName, trust, searchHref,
    checkedOn, comparisonNote, children,
}) {
    const [cheaper, pricier] = fares;
    const hasGap = gap > 0;
    const memo = searchMemo(flight, fares.map((fare) => fare.flightNumber));
    const [cheaperName, pricierName] = fares.map((fare) => airlineDisplayName(fare.airlineCode, fare.airline));
    const operator = operatorName ? airlineDisplayName(operatorCode, operatorName) : null;

    return (
        <div className="pair-summary">
            <div className="pair-summary__top">
                <ScanRow flight={flight} hasGap={hasGap} gap={gap} />
                {hasGap && <p className="pair-summary__sub">同じ飛行機に、安く乗れる売り場があります。</p>}
                {operator && <p className="pair-summary__sub">{`どちらも${operator}の便です`}</p>}

                <ul className="pair-summary__fares">
                    <FareBox fare={cheaper} isCheaper={hasGap} />
                    <FareBox fare={pricier} isCheaper={false} />
                </ul>
                {showSellerNote && (
                    <p className="pair-summary__price-note">
                        表示価格はSkyscannerで見つかった販売サイトの価格です。公式サイトでは価格が異なる場合があります。
                    </p>
                )}

                {searchHref && (
                    <div className="pair-summary__search">
                        <SkyscannerLink href={searchHref} />
                    </div>
                )}
            </div>
            {memo && <SearchMemo memo={memo} />}
            <div className="pair-summary__trust">
                <AirlineTrustBlock operatingCode={operatingCode} airlineName={trustName} trust={trust} />
            </div>

            <details className="pair-summary__more">
                <summary className="pair-summary__more-summary">くわしく見る</summary>
                <div className="pair-summary__more-body">
                    {hasGap ? (
                        <GapBar
                            cheaperLabel={cheaper.flightNumber ?? cheaperName}
                            cheaperPrice={cheaper.price}
                            pricierLabel={pricier.flightNumber ?? pricierName}
                            pricierPrice={pricier.price}
                        />
                    ) : (
                        <p className="pair-summary__note">コードシェア間の価格差はありません</p>
                    )}
                    {operator && (
                        <p className="pair-summary__note">
                            {`この便は${operator}が運航しています。${cheaperName}と${pricierName}がそれぞれ別の便名で販売しています(コードシェア便)。`}
                        </p>
                    )}
                    {comparisonNote && <p className="pair-summary__note">{comparisonNote}</p>}
                    <p className="pair-summary__note">運賃の種類(手荷物・変更条件)は異なる場合があります。</p>
                    {checkedOn && (
                        <p className="pair-summary__note">
                            Skyscannerの価格の確認日 <span className="mono">{checkedOn}</span>
                        </p>
                    )}
                    {children}
                </div>
            </details>
        </div>
    );
}

export default PairSummary;
