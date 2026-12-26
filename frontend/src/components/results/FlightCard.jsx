import "./FlightCard.css"
import FlightDetails, { DetailRow } from "./FlightDetails";
import { hasDetails, formatFlightNumber, formatPoint, displayDeparture, connectionLabel, connectionAirline, showCodeshareBadge } from "../../utils/flightDetails";
import VerifiedBadge from "./VerifiedBadge";
import AirlineTrustBlock from "../common/AirlineTrustBlock";
import FlightActions from "./FlightActions";
import { useFlightView } from "../../context/flightView.js";
import { singleFlightKey } from "../../utils/flightView";
import { duffelFare, officialSiteUrl } from "../../utils/pairSummary";
import { groupOperator } from "../../utils/airlineTrust";
import { airlineDisplayName } from "../../constants/airlineNames";
import { formatYen } from "../../utils/realPrices";
import { formatDepartureArrival } from "../../utils/formatDate";
import { useLanguage, useT } from "../../i18n/context.js";
function FlightCard({offer, getVerifiedCheck, trust}){
    const t = useT();
    const { lang } = useLanguage();
    const view = useFlightView();
    const flightKey = singleFlightKey(offer);
    const open = view ? view.openKey === flightKey : undefined;
    const connection = connectionLabel(offer, lang);
    const operator = groupOperator([offer]);
    // Shown names only; the comparisons below keep the data's own codes and names.
    const ownerName = airlineDisplayName(offer["Owner Airline IATA"], offer["Owner Airline"], lang);
    const operatingName = airlineDisplayName(offer["Operating IATA"], offer["Operating Carrier"], lang);
    const marketingName = airlineDisplayName(offer["Marketing IATA"], offer["Marketing Carrier"], lang);
    const times = formatDepartureArrival(displayDeparture(offer), offer["Arrival Time"], lang);
    return(
        <div className="flight-card">
            <div className="flight-card__summary">
                <div className="flight-card__airline">
                    {connection ?
                        <p>{airlineDisplayName(offer["Owner Airline IATA"], connectionAirline(offer), lang)} <span className="flight-card__connection">{connection}</span></p>
                        : offer["Owner Airline IATA"] !== offer["Operating IATA"] ?
                        <p>{t('card.ticketedOperated', { owner: ownerName, operating: operatingName })}</p>
                        : offer["Operating Carrier"] !== offer["Marketing Carrier"] ?
                        <p>{t('card.operatedSold', { operating: operatingName, marketing: marketingName })}</p> :
                        <p>{operatingName}</p>}
                    <VerifiedBadge check={getVerifiedCheck?.(offer["Owner Airline"], offer["Total Amount"])} />
                </div>
                <div className="flight-card__times">
                    {times.departure && <span>{times.departure}</span>}
                    {times.departure && times.arrival && <span>→</span>}
                    {times.arrival && <span>{times.arrival}</span>}
                </div>
                <p className="flight-card__price">
                    {formatYen(offer["Total Amount"])}
                </p>
                {showCodeshareBadge(offer) &&
                    <span className="flight-card__codeshare-badge">{t('card.codeshareBadge')}</span>
                }
            </div>
            {operator && (
                <div className="flight-card__trust">
                    <AirlineTrustBlock operatingCode={operator.code} airlineName={operator.name} trust={trust} />
                </div>
            )}
            {/* In the results page every card has a detail view; the flight rows are for direct offers only. */}
            {(hasDetails(offer) || view) && (
                <FlightDetails
                    open={open}
                    onToggle={view ? () => view.toggle(flightKey) : undefined}
                    actions={view && (
                        <FlightActions
                            flightKey={flightKey}
                            fares={[duffelFare(offer)]}
                            official={{ name: ownerName, url: officialSiteUrl(offer["Owner Airline IATA"]) }}
                        />
                    )}
                >
                    {hasDetails(offer) && (
                        <>
                            <DetailRow label={t('details.departure')} value={formatPoint(offer["Departure Airport"], displayDeparture(offer), lang)} />
                            <DetailRow label={t('details.arrival')} value={formatPoint(offer["Arrival Airport"], offer["Arrival Time"], lang)} />
                            <DetailRow label={t('details.marketingFlight')} value={formatFlightNumber(offer["Marketing IATA"], offer["Marketing Flight Number"], marketingName, lang)} />
                            <DetailRow label={t('details.operatingFlight')} value={formatFlightNumber(offer["Operating IATA"], offer["Operating Flight Number"], operatingName, lang)} />
                        </>
                    )}
                </FlightDetails>
            )}
        </div>
    )
}

export default FlightCard;
