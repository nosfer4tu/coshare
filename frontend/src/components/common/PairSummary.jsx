import { useEffect, useMemo, useRef, useState } from 'react';
import GapBar from './GapBar';
import AirlineTrustBlock from './AirlineTrustBlock';
import SkyscannerLink from './SkyscannerLink';
import Slot from './Slot';
import FlightActions from '../results/FlightActions';
import { useFlightView } from '../../context/flightView.js';
import { formatYen } from '../../utils/realPrices';
import {
    airportLabel, arrivalMarker, clipboardAvailable, createCopyConfirmation, formatDateWithWeekday, searchMemo,
} from '../../utils/pairSummary';
import { airlineDisplayName } from '../../constants/airlineNames';
import { sellerLabel } from '../../utils/dataText';
import { useLanguage, useT } from '../../i18n/context.js';
import './PairSummary.css';

// One fare as a row: code badge | name, flight number and the small lines | price | official-site
// button. The badge is the airline's own two-letter code from the data, decoration only (the name
// beside it says the same), so it is hidden from screen readers.
function FareBox({ fare, isCheaper }) {
    const t = useT();
    const { lang } = useLanguage();
    const name = airlineDisplayName(fare.airlineCode, fare.airline, lang);
    // The generic seller is never named: its parenthetical is left out.
    const seller = sellerLabel(fare.seller, { airline: fare.airline, code: fare.airlineCode, lang });
    return (
        <li className="pair-summary__fare">
            {fare.airlineCode && <span className="pair-summary__code" aria-hidden="true">{fare.airlineCode}</span>}
            <div className="pair-summary__fare-main">
                <div className="pair-summary__fare-head">
                    <p className="pair-summary__fare-name">
                        {[name, fare.flightNumber].filter(Boolean).join(' ')}
                    </p>
                    {isCheaper && <span className="pair-summary__tag">{t('card.cheaper')}</span>}
                </div>
                {fare.priceSource && <p className="pair-summary__seller">{fare.priceSource}</p>}
                {fare.badge}
                {fare.sitePrice != null && (
                    <p className="pair-summary__other-price">
                        {`${fare.siteLabel}: `}<span>{formatYen(fare.sitePrice)}</span>
                    </p>
                )}
                {fare.sellerPrice != null && (
                    <p className="pair-summary__other-price">
                        <Slot
                            text={seller === null ? t('fare.cheapestOnSkyscannerNoSeller') : t('fare.cheapestOnSkyscanner', { seller })}
                            name="price"
                        >
                            <span>{formatYen(fare.sellerPrice)}</span>
                        </Slot>
                    </p>
                )}
            </div>
            <p className={`pair-summary__price${isCheaper ? ' pair-summary__price--cheaper' : ''}`}>
                {formatYen(fare.price)}
            </p>
            <div className="pair-summary__action">
                {fare.officialUrl ? (
                    <a
                        className="pair-summary__button"
                        href={fare.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t('card.searchOfficialAria', { name })}
                    >
                        {t('card.searchOfficial')}
                    </a>
                ) : (
                    <p className="pair-summary__no-site">{t('card.noSite')}</p>
                )}
            </div>
        </li>
    );
}

// One end of the route: the time large, the airport under it. Renders nothing when both are unknown.
function RouteEnd({ time, airport, marker }) {
    const { lang } = useLanguage();
    if (!time && !airport) return null;
    return (
        <div className="pair-summary__end">
            {time && (
                <p className="pair-summary__time">
                    {time}
                    {marker && <span className="pair-summary__marker">{marker}</span>}
                </p>
            )}
            {airport && <p className="pair-summary__airport">{airportLabel(airport, lang)}</p>}
        </div>
    );
}

// The top scan row: departure | thin line carrying the date and "直行" ("Nonstop") | arrival, and the gap
// headline at its right (under it on narrow screens). No duration: the data has none.
function ScanRow({ flight, hasGap, gap }) {
    const t = useT();
    const { lang } = useLanguage();
    const { origin, destination, departure, arrival, stops } = flight;
    const line = [formatDateWithWeekday(flight.date, lang), stops].filter(Boolean).join(t('summary.separator'));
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
                    <RouteEnd time={arrival} airport={destination} marker={arrival ? arrivalMarker(flight, lang) : ''} />
                </div>
            )}
            {hasGap ? (
                <p className="pair-summary__headline">
                    <Slot text={t('card.gapHeadline')} name="gap"><span>{formatYen(gap)}</span></Slot>
                </p>
            ) : (
                <p className="pair-summary__headline pair-summary__headline--tie">{t('card.tie')}</p>
            )}
        </div>
    );
}

// The copy button exists only while the clipboard can be used; a failed copy removes it. A
// successful copy shows 「コピーしました」 ("Copied") on the button for about two seconds, announced politely.
function SearchMemo({ memo }) {
    const t = useT();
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
                        {copied ? t('memo.copied') : t('memo.copy')}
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
//     when unknown. Airlines are shown by their Japanese display name where the code has one (in ja only).
//   operatingCode / trustName / trust: passed on to the airline trust block.
//   searchHref: a Skyscanner link inside this summary (optional).
//   checkedOn: the date the Skyscanner prices were checked (optional). Official-site prices
//     carry their own date in the fare boxes.
//   children: further level-2 content.
//   flightKey: names this flight in the URL. With a FlightViewContext, くわしく見る is then the
//     flight's detail view: opened from the URL and ending in the booking demo and "Plan your stay".
function PairSummary({
    flight, fares, gap, showSellerNote, operatorName, operatorCode, operatingCode, trustName, trust, searchHref,
    checkedOn, comparisonNote, flightKey, children,
}) {
    const t = useT();
    const { lang } = useLanguage();
    const [cheaper, pricier] = fares;
    const hasGap = gap > 0;
    const memo = searchMemo(flight, fares.map((fare) => fare.flightNumber), lang);
    const [cheaperName, pricierName] = fares.map((fare) => airlineDisplayName(fare.airlineCode, fare.airline, lang));
    const operator = operatorName ? airlineDisplayName(operatorCode, operatorName, lang) : null;
    const view = useFlightView();
    const linked = Boolean(view && flightKey);
    const open = linked && view.openKey === flightKey;
    const ref = useRef(null);
    // Reload or return from the booking demo: bring the open card back into view.
    const openAtMount = useRef(open);
    useEffect(() => {
        if (openAtMount.current) ref.current?.scrollIntoView({ block: 'start' });
    }, []);
    // The URL holds the state, so the browser must not toggle the element itself.
    const toggle = linked ? (event) => { event.preventDefault(); view.toggle(flightKey); } : undefined;

    return (
        <div className="pair-summary" ref={ref}>
            <div className="pair-summary__top">
                <ScanRow flight={flight} hasGap={hasGap} gap={gap} />
                {hasGap && <p className="pair-summary__sub">{t('card.subGap')}</p>}
                {operator && <p className="pair-summary__sub">{t('card.operatedBoth', { operator })}</p>}

                <ul className="pair-summary__fares">
                    <FareBox fare={cheaper} isCheaper={hasGap} />
                    <FareBox fare={pricier} isCheaper={false} />
                </ul>
                {showSellerNote && (
                    <p className="pair-summary__price-note">
                        {t('card.priceNote')}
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

            <details className="pair-summary__more" open={linked ? open : undefined}>
                <summary className="pair-summary__more-summary" onClick={toggle}>{t('card.more')}</summary>
                <div className="pair-summary__more-body">
                    {hasGap ? (
                        <GapBar
                            cheaperLabel={cheaper.flightNumber ?? cheaperName}
                            cheaperPrice={cheaper.price}
                            pricierLabel={pricier.flightNumber ?? pricierName}
                            pricierPrice={pricier.price}
                        />
                    ) : (
                        <p className="pair-summary__note">{t('card.noGap')}</p>
                    )}
                    {operator && (
                        <p className="pair-summary__note">
                            {t('card.operatorNote', { operator, cheaper: cheaperName, pricier: pricierName })}
                        </p>
                    )}
                    {comparisonNote && <p className="pair-summary__note">{comparisonNote}</p>}
                    <p className="pair-summary__note">{t('card.fareTypes')}</p>
                    {checkedOn && (
                        <p className="pair-summary__note">
                            <Slot text={t('card.checkedOn')} name="date"><span>{checkedOn}</span></Slot>
                        </p>
                    )}
                    {children}
                    {/* The official-site buttons are already in the fare rows above. */}
                    {open && <FlightActions flightKey={flightKey} fares={fares} />}
                </div>
            </details>
        </div>
    );
}

export default PairSummary;
