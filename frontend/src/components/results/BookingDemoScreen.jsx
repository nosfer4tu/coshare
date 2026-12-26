import { useEffect, useRef } from 'react';
import PlanYourStay from '../stay/PlanYourStay';
import VerifiedBadge from './VerifiedBadge';
import TestDataNotice from '../common/TestDataNotice';
import SnapshotNotice from '../common/SnapshotNotice';
import BreakableText from '../common/BreakableText';
import { activitiesUrl } from '../../constants/staySearch';
import { airportName } from '../../constants/airportNames';
import { airlineDisplayName } from '../../constants/airlineNames';
import { contextLine } from '../../utils/pairSummary';
import { isAirlineOwnSite } from '../../utils/dataText';
import { formatYen } from '../../utils/realPrices';
import { useLanguage, useT } from '../../i18n/context.js';
import './BookingDemoScreen.css';

function Row({ label, children }) {
    return (
        <div className="booking-demo__row">
            <dt>{label}</dt>
            <dd>{children}</dd>
        </div>
    );
}

// The end of the booking-flow demo. It books and charges nothing and asks for nothing. It shows the
// chosen fare only, with what the card says about that price:
//   - a Duffel price (test data): the test-data note, the snapshot date and any verified badge;
//   - a real price: its label (with the date of an official-site price), and for a seller's price
//     also the seller note and the Skyscanner check date.
// `selected` and `fare` come from findSelectedFlight; `destination` is the searched airport code.
function BookingDemoScreen({ selected, fare, destination, snapshot, verifiedCheck, onBack }) {
    const t = useT();
    const { lang } = useLanguage();
    const titleRef = useRef(null);
    useEffect(() => {
        window.scrollTo(0, 0);
        titleRef.current?.focus({ preventScroll: true });
    }, []);

    const { source, flight, operator, basis, checkedOn } = selected;
    const line = contextLine(flight, lang);
    const isTestData = source === 'duffel';
    const isSellerPrice = source === 'real' && basis === 'seller' && !isAirlineOwnSite(fare.seller, fare.airline);
    const activities = activitiesUrl(destination);

    return (
        <main className="booking-demo">
            <div className="booking-demo__card">
                <h1 ref={titleRef} tabIndex={-1} className="booking-demo__title">{t('booking.title')}</h1>
                <p className="booking-demo__notice" role="note">{t('booking.notice')}</p>
                <section className="booking-demo__flight" aria-label={t('booking.summary')}>
                    {line && <p className="booking-demo__line">{line}</p>}
                    <dl className="booking-demo__rows">
                        <Row label={t('booking.airline')}>{airlineDisplayName(fare.airlineCode, fare.airline, lang)}</Row>
                        {fare.flightNumber && <Row label={t('booking.flight')}>{fare.flightNumber}</Row>}
                        {operator && <Row label={t('booking.operator')}>{airlineDisplayName(operator.code, operator.name, lang)}</Row>}
                        <Row label={t('booking.price')}>
                            <span className="booking-demo__price">{formatYen(fare.price)}</span>
                            {fare.priceSource && <span className="booking-demo__basis">{fare.priceSource}</span>}
                            <VerifiedBadge check={verifiedCheck} />
                        </Row>
                    </dl>
                    {isSellerPrice && (
                        <>
                            <p className="booking-demo__basis">{t('card.priceNote')}</p>
                            {checkedOn && <p className="booking-demo__basis">{t('card.checkedOn', { date: checkedOn })}</p>}
                        </>
                    )}
                    {isTestData && (
                        <TestDataNotice variant="card" detail={snapshot && <SnapshotNotice capturedAt={snapshot.capturedAt} />}>
                            <BreakableText text={t('results.testNotice')} />
                        </TestDataNotice>
                    )}
                </section>
                <PlanYourStay destination={destination} />
                {activities && (
                    <a className="booking-demo__activities" href={activities} target="_blank" rel="noopener noreferrer">
                        {t('booking.activities', { city: airportName(destination, lang) })}
                    </a>
                )}
                <button type="button" className="booking-demo__back" onClick={onBack}>{t('booking.back')}</button>
            </div>
        </main>
    );
}

export default BookingDemoScreen;
