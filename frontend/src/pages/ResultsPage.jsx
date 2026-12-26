import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useEffect, useState} from "react";
import ResultsList from "../components/results/ResultsList";
import PriceGapExplainer from "../components/results/PriceGapExplainer";
import Navbar from "../components/common/Navbar";
import TestDataNotice from "../components/common/TestDataNotice";
import SnapshotNotice from "../components/common/SnapshotNotice";
import BreakableText from "../components/common/BreakableText";
import { useT } from "../i18n/context.js";
import { snapshotInfo } from "../utils/snapshotNotice";
import "./ResultsPage.css";
import SkeletonLoader from "../components/common/SkeletonLoader";
import { ErrorMessage } from "../components/common/StatusMessage";
import SearchBar from "../components/search/SearchBar";
import SearchModeSelector from "../components/search/SearchModeSelector";
import SearchSummaryBar from "../components/search/SearchSummaryBar";
import { groupOffers } from "../utils/groupOffers";
import { findBadgeCheck } from "../utils/verifiedChecks";
import RealPricesPanel from "../components/results/RealPricesPanel";
import ResultsStatusScreen, { EmptyResultsScreen } from "../components/results/ResultsStatusScreen";
import { useRealPrices } from "../hooks/useRealPrices";
import { useAirlineTrust } from "../hooks/useAirlineTrust";
import BookingDemoScreen from "../components/results/BookingDemoScreen";
import { FlightViewContext } from "../context/flightView.js";
import {
    BOOKING_STEP, FLIGHT_PARAM, STEP_PARAM, bookedFare, closeFlight, findSelectedFlight, leaveBooking, openFlight,
    searchKeyOf, startBooking,
} from "../utils/flightView";
import { useLanguage } from "../i18n/context.js";
// A booking step that names no known fare: drop it from the URL, so the flight's detail stays.
function LeaveBookingStep({ onLeave }) {
    useEffect(() => { onLeave(); }, [onLeave]);
    return null;
}
function ResultsPage(){
    const t = useT();
    const { lang } = useLanguage();
    const location = useLocation();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const initialPassengers = (searchParams.get("passengers") || "").split(",").filter(Boolean).length
        ? searchParams.get("passengers").split(",")
        : location.state?.passengers ?? [];

    const [origin, setOrigin] = useState(searchParams.get("origin") ?? location.state?.origin ?? "");
    const [destination, setDestination] = useState(searchParams.get("destination") ?? location.state?.destination ?? "");
    const [departureDate, setDepartureDate] = useState(searchParams.get("departureDate") ?? location.state?.departureDate ?? "");
    const [adults, setAdults] = useState(initialPassengers.filter(p => p === "adult").length || 1);
    const [children, setChildren] = useState(initialPassengers.filter(p => p === "child").length);
    const [cabinClass, setCabinClass] = useState(searchParams.get("cabinClass") ?? location.state?.cabinClass ?? "economy");
    const [searchMode, setSearchMode] = useState(searchParams.get("mode") ?? location.state?.mode ?? "codeshare");
    const [ results, setResults] = useState([]);
    const [snapshot, setSnapshot] = useState(null);
    const [ loading, setLoading] = useState(true);
    const [ error, setError] = useState(null);
    const [verifiedChecks, setVerifiedChecks] = useState([]);
    // Badges follow the committed search (URL params), not the form fields being edited.
    const searchedRoute = `${searchParams.get("origin") ?? ""}-${searchParams.get("destination") ?? ""}`;
    const searchedDate = searchParams.get("departureDate") ?? "";
    // The search without the open flight and step: only a change here fetches the offers again.
    const searchKey = searchKeyOf(searchParams);

    const handleSearch = () => {
        const newPassengers = [
            ...Array(adults).fill("adult"),
            ...Array(children).fill("child")
        ];
        setSearchParams({
            origin,
            destination,
            departureDate,
            passengers: newPassengers.join(","),
            cabinClass,
            mode: searchMode
        });
    };

    // First navigation from HomePage arrives via router state; promote it into the
    // URL so every subsequent search is driven by searchParams alone.
    useEffect(() => {
        if (!searchParams.get("origin") && location.state) {
            const { origin: stateOrigin, destination: stateDestination, departureDate: stateDepartureDate, passengers: statePassengers, cabinClass: stateCabinClass, mode: stateMode } = location.state;
            setSearchParams({
                origin: stateOrigin ?? "",
                destination: stateDestination ?? "",
                departureDate: stateDepartureDate ?? "",
                passengers: (statePassengers ?? []).join(","),
                cabinClass: stateCabinClass ?? "economy",
                mode: stateMode ?? "codeshare"
            }, { replace: true });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const search = new URLSearchParams(searchKey);
        const mode = search.get("mode");
        if (!mode) return;
        if (mode === "trend") {
            navigate("/trends", {
                state: {
                    origin: search.get("origin"),
                    destination: search.get("destination"),
                    departureDate: search.get("departureDate"),
                    passengers: (search.get("passengers") || "").split(",").filter(Boolean),
                    cabinClass: search.get("cabinClass")
                }
            });
            return;
        }
        let endpoint;
        switch(mode){
            case "codeshare":
                endpoint = "/api/codeshare/detect";
                break;
            case "both":
                endpoint = "/api/flights/search";
                break;
            default:
                return;
        }
        const params = new URLSearchParams({
            origin: search.get("origin") ?? "",
            destination: search.get("destination") ?? "",
            departureDate: search.get("departureDate") ?? "",
            passengers: search.get("passengers") ?? "",
            cabinClass: search.get("cabinClass") ?? "economy"
        });
        const url = endpoint + "?" + params.toString();
        const fetchData = async () =>{
            setLoading(true);
            setError(null);
            setSnapshot(null);
            try {
                const response = await fetch(url);
                if (!response.ok) throw new Error(`Request failed: ${response.status}`);
                const data = await response.json();
                setResults(data.data);
                setSnapshot(snapshotInfo(data));
            } catch (error) {
                setError(error.message);
            } finally{
                setLoading(false);
            }
        };
        fetchData();
    }, [searchKey, navigate]);

    // One request per search (not per card). A failure just means no badges.
    useEffect(() => {
        let cancelled = false;
        const params = new URLSearchParams({ route: searchedRoute, flightDate: searchedDate });
        fetch("/api/verified-checks?" + params.toString())
            .then((response) => (response.ok ? response.json() : Promise.reject(new Error(response.status))))
            .then((data) => { if (!cancelled) setVerifiedChecks(Array.isArray(data.data) ? data.data : []); })
            .catch(() => { if (!cancelled) setVerifiedChecks([]); });
        return () => { cancelled = true; };
    }, [searchedRoute, searchedDate]);

    // Hooks before the early returns. Real prices follow the committed search like the badges;
    // the trust data is the same for every search.
    const trust = useAirlineTrust();
    const realPrices = { ...useRealPrices(searchParams.get("origin"), searchParams.get("destination"), searchedDate), trust };

    if (loading) return (
        <div>
            <Navbar />
            <SkeletonLoader />
        </div>
    );
    const openKey = searchParams.get(FLIGHT_PARAM);
    const sortedGroups = error ? [] : groupOffers(results, searchMode);
    const destinationCode = (searchParams.get("destination") ?? "").toUpperCase();
    const getVerifiedCheck = (carrierName, displayedPrice) =>
        findBadgeCheck(verifiedChecks, { route: searchedRoute, flightDate: searchedDate, carrierName, displayedPrice });
    // Opening and closing replace the history entry; the booking demo adds one, so Back returns
    // to the flight.
    const flightView = {
        openKey,
        destination: destinationCode,
        toggle: (key) => setSearchParams(
            key === openKey ? closeFlight(searchParams) : openFlight(searchParams, key),
            { replace: true },
        ),
        startBooking: (key, fare) => setSearchParams(startBooking(searchParams, key, fare), { state: { fromFlight: true } }),
    };
    const booking = searchParams.get(STEP_PARAM) === BOOKING_STEP;
    if (booking) {
        // A real-price fare cannot be judged unknown before its prices have arrived.
        if (openKey?.startsWith("r-") && realPrices.search && realPrices.state.status === "loading") return (
            <div>
                <Navbar />
                <SkeletonLoader />
            </div>
        );
        const selected = findSelectedFlight(openKey, {
            groups: sortedGroups,
            realData: realPrices.state.status === "found" ? realPrices.state.data : null,
            search: {
                origin: (searchParams.get("origin") ?? "").toUpperCase(),
                destination: destinationCode,
                departureDate: searchedDate,
            },
            trust,
            lang,
        });
        const fare = bookedFare(selected, searchParams);
        if (fare) return (
            <>
                <Navbar />
                <BookingDemoScreen
                    selected={selected}
                    fare={fare}
                    destination={destinationCode}
                    snapshot={snapshot}
                    verifiedCheck={selected.source === "duffel" ? getVerifiedCheck(fare.airline, fare.price) : null}
                    onBack={() => (location.state?.fromFlight
                        ? navigate(-1)
                        : setSearchParams(leaveBooking(searchParams), { replace: true }))}
                />
            </>
        );
    }
    const inFlightView = (screen) => (
        <FlightViewContext.Provider value={flightView}>
            {booking && <LeaveBookingStep onLeave={() => setSearchParams(leaveBooking(searchParams), { replace: true })} />}
            {screen}
        </FlightViewContext.Provider>
    );
    if (error) return inFlightView(
        <ResultsStatusScreen realPrices={realPrices}>
            <ErrorMessage message={error} />
        </ResultsStatusScreen>
    );
    if (sortedGroups.length === 0) return inFlightView(<EmptyResultsScreen realPrices={realPrices} />);
    return inFlightView(
    <>
        <Navbar />
        <div className="results-page__search">
            <SearchSummaryBar searchParams={searchParams}>
                {(collapse) => (
                    <>
                        <SearchModeSelector mode={searchMode} onModeChange={setSearchMode} />
                        <SearchBar
                            origin={origin}
                            setOrigin={setOrigin}
                            destination={destination}
                            setDestination={setDestination}
                            departureDate={departureDate}
                            setDepartureDate={setDepartureDate}
                            adults={adults}
                            setAdults={setAdults}
                            children={children}
                            setChildren={setChildren}
                            cabinClass={cabinClass}
                            setCabinClass={setCabinClass}
                            onSearch={() => { handleSearch(); collapse(); }}
                        />
                    </>
                )}
            </SearchSummaryBar>
        </div>
        <div className="results-page">
            <TestDataNotice
                variant="card"
                detail={snapshot && <SnapshotNotice capturedAt={snapshot.capturedAt} />}
            >
                {/* Japanese breaks only at the marks in its text, so no word is split. */}
                <BreakableText text={t('results.testNotice')} />
            </TestDataNotice>
            <RealPricesPanel state={realPrices.state} search={realPrices.search} trust={trust} />
            <p className="results-page__section-label">{t('results.sectionLabel')}</p>
            <PriceGapExplainer />
            <ResultsList key={searchKey} groups={sortedGroups} getVerifiedCheck={getVerifiedCheck} trust={trust} />
        </div>

    </>
)
}

export default ResultsPage;
