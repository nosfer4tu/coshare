import { useMemo, useState } from "react";
import FlightCard from "./FlightCard";
import CodeShareCard from "./CodeShareCard";
import { splitGroups, visibleSingles, SINGLES_CAP } from "../../utils/singleFlights";
import { singleFlightKey } from "../../utils/flightView";
import { useFlightView } from "../../context/flightView.js";
import { useT } from "../../i18n/context.js";

// The cards of one search: the codeshare pairs first, then the single flights. Connecting flights
// stay hidden behind a button under the list, and a long single-flight list is cut with a
// "more" button. `groups` is what groupOffers returned. The two initial* props only set where the
// two toggles start (for rendering a state without a click); the page leaves them out.
function ResultsList({ groups, getVerifiedCheck, trust, initialShowConnecting = false, initialShowAll = false }) {
    const t = useT();
    const { pairs, nonstop, connecting } = useMemo(() => splitGroups(groups), [groups]);
    // A flight named in the URL must be on screen, even behind one of the two toggles.
    const openKey = useFlightView()?.openKey;
    const isOpenFlight = (offer) => singleFlightKey(offer) === openKey;
    const [showConnecting, setShowConnecting] = useState(() => initialShowConnecting || connecting.some(isOpenFlight));
    const [showAll, setShowAll] = useState(
        () => initialShowAll || [...nonstop, ...connecting].findIndex(isOpenFlight) >= SINGLES_CAP,
    );
    const { cards, hiddenCount } = visibleSingles({ nonstop, connecting, showConnecting, showAll });

    return (
        <>
            <div className="results-page__list">
                {pairs.map((group) => (
                    <CodeShareCard key={group[0]["Offer ID"]} offers={group} getVerifiedCheck={getVerifiedCheck} trust={trust} />
                ))}
                {cards.map((offer) => (
                    <FlightCard key={offer["Offer ID"]} offer={offer} getVerifiedCheck={getVerifiedCheck} trust={trust} />
                ))}
                {hiddenCount > 0 && (
                    <button type="button" className="results-page__more" onClick={() => setShowAll(true)}>
                        {t('results.more', { n: hiddenCount })}
                    </button>
                )}
            </div>
            {connecting.length > 0 && (
                <div className="results-page__connecting">
                    <button
                        type="button"
                        className="results-page__more"
                        aria-expanded={showConnecting}
                        onClick={() => setShowConnecting((shown) => !shown)}
                    >
                        {showConnecting ? t('results.connectingHide') : t('results.connectingShow', { n: connecting.length })}
                    </button>
                </div>
            )}
        </>
    );
}

export default ResultsList;
