import './CodeShareCard.css'
import { getPriceExtremes } from '../../utils/codeshareGap';
import { DetailRow } from './FlightDetails';
import VerifiedBadge from './VerifiedBadge';
import PairSummary from '../common/PairSummary';
import { groupOperator } from '../../utils/airlineTrust';
import { skyscannerUrl } from '../../utils/realPrices';
import { airlineDisplayName } from '../../constants/airlineNames';
import { useLanguage, useT } from '../../i18n/context.js';
import { duffelFare, duffelFlight } from '../../utils/pairSummary';
import { pairFlightKey } from '../../utils/flightView';
import { hasDetails, formatFlightNumber, formatPoint, displayDeparture, connectionLabel } from '../../utils/flightDetails';

function CodeShareCard({offers, getVerifiedCheck, trust}){
    const t = useT();
    const { lang } = useLanguage();
    const { cheapestOffer, mostExpensiveOffer, priceGap } = getPriceExtremes(offers);
    const operator = groupOperator(offers);
    if (cheapestOffer["Owner Airline"] === mostExpensiveOffer["Owner Airline"]) return null;

    const pair = [cheapestOffer, mostExpensiveOffer];
    const flight = duffelFlight(cheapestOffer, lang);
    // On a connection the operating keys describe the last leg only.
    const operatorName = connectionLabel(cheapestOffer) ? null : cheapestOffer["Operating Carrier"];
    const fares = pair.map((offer) => ({
        ...duffelFare(offer),
        badge: <VerifiedBadge check={getVerifiedCheck?.(offer["Owner Airline"], offer["Total Amount"])} />,
    }));
    const searchHref = flight.date && flight.origin && flight.destination
        ? skyscannerUrl({ origin: flight.origin, destination: flight.destination, departureDate: flight.date })
        : null;

    return(
        <div className="codeshare-card">
            <PairSummary
                flightKey={pairFlightKey(offers)}
                flight={flight}
                fares={fares}
                gap={priceGap}
                operatorName={operatorName}
                operatorCode={cheapestOffer["Operating IATA"]}
                operatingCode={operator?.code}
                trustName={operator?.name}
                trust={trust}
                searchHref={searchHref}
                comparisonNote={t('card.comparisonNote')}
            >
                {hasDetails(cheapestOffer) && hasDetails(mostExpensiveOffer) && (
                    <dl className="flight-details__panel">
                        <DetailRow label={t('details.departure')} value={formatPoint(cheapestOffer["Departure Airport"], displayDeparture(cheapestOffer), lang)} />
                        <DetailRow label={t('details.arrival')} value={formatPoint(cheapestOffer["Arrival Airport"], cheapestOffer["Arrival Time"], lang)} />
                        <DetailRow
                            label={t('details.operatingFlight')}
                            value={formatFlightNumber(
                                cheapestOffer["Operating IATA"],
                                cheapestOffer["Operating Flight Number"] ?? mostExpensiveOffer["Operating Flight Number"],
                                airlineDisplayName(cheapestOffer["Operating IATA"], cheapestOffer["Operating Carrier"], lang),
                                lang
                            )}
                        />
                        {pair.map((offer) => (
                            <DetailRow
                                key={offer["Offer ID"]}
                                label={t('details.airlineFlight', { airline: airlineDisplayName(offer["Owner Airline IATA"], offer["Owner Airline"], lang) })}
                                value={formatFlightNumber(offer["Marketing IATA"], offer["Marketing Flight Number"], undefined, lang)}
                            />
                        ))}
                    </dl>
                )}
            </PairSummary>
        </div>
    )
}
export default CodeShareCard;
