import { useId } from 'react';
import PlanYourStay from '../stay/PlanYourStay';
import { useFlightView } from '../../context/flightView.js';
import { useLanguage, useT } from '../../i18n/context.js';
import { fareId } from '../../utils/flightView';
import { formatYen } from '../../utils/realPrices';
import { airlineDisplayName } from '../../constants/airlineNames';
import './FlightActions.css';

// The end of an open detail view: the official-site link (only where the card does not already
// show it), one booking-flow demo button per fare and "Plan your stay". `official` is
// { name, url }; `fares` are the card's, cheaper first.
function FlightActions({ flightKey, fares, official }) {
    const t = useT();
    const { lang } = useLanguage();
    const view = useFlightView();
    const demoTitleId = useId();
    return (
        <div className="flight-actions">
            {official && (
                <div className="flight-actions__buttons">
                    {official.url ? (
                        <a
                            className="flight-actions__official"
                            href={official.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={t('card.searchOfficialAria', { name: official.name })}
                        >
                            {t('card.searchOfficial')}
                        </a>
                    ) : (
                        <p className="flight-actions__no-site">{t('card.noSite')}</p>
                    )}
                </div>
            )}
            <div className="flight-actions__demos" role="group" aria-labelledby={demoTitleId}>
                <p id={demoTitleId} className="flight-actions__demo-title">{t('booking.try')}</p>
                {fares.map((fare) => (
                    <button
                        key={fareId(fare)}
                        type="button"
                        className="flight-actions__demo"
                        onClick={() => view.startBooking(flightKey, fareId(fare))}
                    >
                        {t('booking.fare', {
                            flight: fare.flightNumber ?? airlineDisplayName(fare.airlineCode, fare.airline, lang),
                            price: formatYen(fare.price),
                        })}
                    </button>
                ))}
            </div>
            <PlanYourStay destination={view.destination} />
        </div>
    );
}

export default FlightActions;
