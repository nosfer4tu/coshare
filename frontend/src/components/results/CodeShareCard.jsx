import './CodeShareCard.css'
import { getPriceExtremes } from '../../utils/codeshareGap';
import { DetailRow } from './FlightDetails';
import VerifiedBadge from './VerifiedBadge';
import PairSummary from '../common/PairSummary';
import { groupOperator } from '../../utils/airlineTrust';
import { skyscannerUrl } from '../../utils/realPrices';
import { airlineDisplayName } from '../../constants/airlineNames';
import { duffelFare, duffelFlight } from '../../utils/pairSummary';
import { hasDetails, formatFlightNumber, formatPoint, displayDeparture, connectionLabel } from '../../utils/flightDetails';

function CodeShareCard({offers, getVerifiedCheck, trust}){
    const { cheapestOffer, mostExpensiveOffer, priceGap } = getPriceExtremes(offers);
    const operator = groupOperator(offers);
    if (cheapestOffer["Owner Airline"] === mostExpensiveOffer["Owner Airline"]) return null;

    const pair = [cheapestOffer, mostExpensiveOffer];
    const flight = duffelFlight(cheapestOffer);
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
                flight={flight}
                fares={fares}
                gap={priceGap}
                operatorName={operatorName}
                operatorCode={cheapestOffer["Operating IATA"]}
                operatingCode={operator?.code}
                trustName={operator?.name}
                trust={trust}
                searchHref={searchHref}
                comparisonNote="※各社の最安運賃どうしの比較です。"
            >
                {hasDetails(cheapestOffer) && hasDetails(mostExpensiveOffer) && (
                    <dl className="flight-details__panel">
                        <DetailRow label="出発" value={formatPoint(cheapestOffer["Departure Airport"], displayDeparture(cheapestOffer))} />
                        <DetailRow label="到着" value={formatPoint(cheapestOffer["Arrival Airport"], cheapestOffer["Arrival Time"])} />
                        <DetailRow
                            label="運航便名"
                            value={formatFlightNumber(
                                cheapestOffer["Operating IATA"],
                                cheapestOffer["Operating Flight Number"] ?? mostExpensiveOffer["Operating Flight Number"],
                                airlineDisplayName(cheapestOffer["Operating IATA"], cheapestOffer["Operating Carrier"])
                            )}
                        />
                        {pair.map((offer) => (
                            <DetailRow
                                key={offer["Offer ID"]}
                                label={`${airlineDisplayName(offer["Owner Airline IATA"], offer["Owner Airline"])}の便名`}
                                value={formatFlightNumber(offer["Marketing IATA"], offer["Marketing Flight Number"])}
                            />
                        ))}
                    </dl>
                )}
            </PairSummary>
        </div>
    )
}
export default CodeShareCard;
