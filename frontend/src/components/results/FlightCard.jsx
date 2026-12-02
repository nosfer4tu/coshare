import "./FlightCard.css"
import FlightDetails, { DetailRow } from "./FlightDetails";
import { hasDetails, formatFlightNumber, formatPoint, displayDeparture, connectionLabel, connectionAirline, showCodeshareBadge } from "../../utils/flightDetails";
import VerifiedBadge from "./VerifiedBadge";
import AirlineTrustBlock from "../common/AirlineTrustBlock";
import { groupOperator } from "../../utils/airlineTrust";
import { airlineDisplayName } from "../../constants/airlineNames";
import { formatYen } from "../../utils/realPrices";
import { formatDepartureArrival } from "../../utils/formatDate";
function FlightCard({offer, getVerifiedCheck, trust}){
    const connection = connectionLabel(offer);
    const operator = groupOperator([offer]);
    // Shown names only; the comparisons below keep the data's own codes and names.
    const ownerName = airlineDisplayName(offer["Owner Airline IATA"], offer["Owner Airline"]);
    const operatingName = airlineDisplayName(offer["Operating IATA"], offer["Operating Carrier"]);
    const marketingName = airlineDisplayName(offer["Marketing IATA"], offer["Marketing Carrier"]);
    const times = formatDepartureArrival(displayDeparture(offer), offer["Arrival Time"]);
    return(
        <div className="flight-card">
            <div className="flight-card__summary">
                <div className="flight-card__airline">
                    {connection ?
                        <p>{airlineDisplayName(offer["Owner Airline IATA"], connectionAirline(offer))} <span className="flight-card__connection">{connection}</span></p>
                        : offer["Owner Airline IATA"] !== offer["Operating IATA"] ?
                        <p>{ownerName} が発券 / {operatingName} が運航</p>
                        : offer["Operating Carrier"] !== offer["Marketing Carrier"] ?
                        <p>運航: {operatingName} / 販売: {marketingName}</p> :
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
                    <span className="flight-card__codeshare-badge">コードシェア便</span>
                }
            </div>
            {operator && (
                <div className="flight-card__trust">
                    <AirlineTrustBlock operatingCode={operator.code} airlineName={operator.name} trust={trust} />
                </div>
            )}
            {hasDetails(offer) && (
                <FlightDetails>
                    <DetailRow label="出発" value={formatPoint(offer["Departure Airport"], displayDeparture(offer))} />
                    <DetailRow label="到着" value={formatPoint(offer["Arrival Airport"], offer["Arrival Time"])} />
                    <DetailRow label="販売便名" value={formatFlightNumber(offer["Marketing IATA"], offer["Marketing Flight Number"], marketingName)} />
                    <DetailRow label="運航便名" value={formatFlightNumber(offer["Operating IATA"], offer["Operating Flight Number"], operatingName)} />
                </FlightDetails>
            )}
        </div>
    )
}

export default FlightCard;
