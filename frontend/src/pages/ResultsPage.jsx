import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useEffect, useState} from "react";
import FlightCard from "../components/results/FlightCard";
import CodeShareCard from "../components/results/CodeShareCard";
import PriceGapExplainer from "../components/results/PriceGapExplainer";
import Navbar from "../components/common/Navbar";
import TestDataNotice from "../components/common/TestDataNotice";
import SnapshotNotice from "../components/common/SnapshotNotice";
import { snapshotInfo } from "../utils/snapshotNotice";
import "./ResultsPage.css";
import SkeletonLoader from "../components/common/SkeletonLoader";
import { ErrorMessage } from "../components/common/StatusMessage";
import SearchBar from "../components/search/SearchBar";
import SearchModeSelector from "../components/search/SearchModeSelector";
import { groupOffers } from "../utils/groupOffers";
import { findBadgeCheck } from "../utils/verifiedChecks";
import RealPricesPanel from "../components/results/RealPricesPanel";
import ResultsStatusScreen, { EmptyResultsScreen } from "../components/results/ResultsStatusScreen";
import { useRealPrices } from "../hooks/useRealPrices";
import { useAirlineTrust } from "../hooks/useAirlineTrust";
function ResultsPage(){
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
    const passengers = [
        ...Array(adults).fill("adult"),
        ...Array(children).fill("child")
    ];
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
        const mode = searchParams.get("mode");
        if (!mode) return;
        if (mode === "trend") {
            navigate("/trends", {
                state: {
                    origin: searchParams.get("origin"),
                    destination: searchParams.get("destination"),
                    departureDate: searchParams.get("departureDate"),
                    passengers: (searchParams.get("passengers") || "").split(",").filter(Boolean),
                    cabinClass: searchParams.get("cabinClass")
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
            origin: searchParams.get("origin") ?? "",
            destination: searchParams.get("destination") ?? "",
            departureDate: searchParams.get("departureDate") ?? "",
            passengers: searchParams.get("passengers") ?? "",
            cabinClass: searchParams.get("cabinClass") ?? "economy"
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
    }, [searchParams, navigate]);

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
    if (error) return (
        <ResultsStatusScreen realPrices={realPrices}>
            <ErrorMessage message={error} />
        </ResultsStatusScreen>
    );
    const sortedGroups = groupOffers(results, searchMode);
    const getVerifiedCheck = (carrierName, displayedPrice) =>
        findBadgeCheck(verifiedChecks, { route: searchedRoute, flightDate: searchedDate, carrierName, displayedPrice });
    if (sortedGroups.length === 0) return <EmptyResultsScreen realPrices={realPrices} />;
    return (
    <>
        <Navbar />
        <div className="results-page__search">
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
                onSearch={handleSearch}
            />
        </div>
        <div className="results-page">
            <div className="results-page__header">
                <h1 className="results-page__title">{origin} → {destination}</h1>
                <p className="results-page__subtitle">{departureDate} • {passengers?.length}名</p>
            </div>
            <TestDataNotice>
                表示している価格は、Duffel APIのテスト環境のデータです。実際の販売価格ではありません。ご予約の前に、必ず航空会社の公式サイトで価格をご確認ください。
            </TestDataNotice>
            {snapshot && <SnapshotNotice capturedAt={snapshot.capturedAt} />}
            <RealPricesPanel state={realPrices.state} search={realPrices.search} trust={trust} />
            <p className="results-page__section-label">コードシェア便の価格差</p>
            <PriceGapExplainer />
            <div className="results-page__list">
                {sortedGroups.map((group) => (
                    group.length > 1
                        ? <CodeShareCard key={group[0]["Offer ID"]} offers={group} getVerifiedCheck={getVerifiedCheck} trust={trust} />
                        : <FlightCard key={group[0]["Offer ID"]} offer={group[0]} getVerifiedCheck={getVerifiedCheck} trust={trust} />
                ))}
            </div>
        </div>

    </>
)
}

export default ResultsPage;
