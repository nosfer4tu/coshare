import Navbar from "../components/common/Navbar";
import PriceGapExample from "../components/common/PriceGapExample";
import SearchBar from "../components/search/SearchBar";
import OtherModes from "../components/search/OtherModes";
import { useState } from "react";
import { Link, useNavigate } from 'react-router-dom';
import { DEMO_SEARCH } from "../constants/demoExample.js";
import { useHeroExample } from "../hooks/useGapExample.js";
import { useLanguage, useT } from "../i18n/context.js";
import { exampleParams, resultsUrl } from "../utils/heroExample.js";
import "./HomePage.css";

// `example` replaces the loaded price-gap example (tests, previews): an example, or null for none.
// `phase` forces the hero's phase ('pending' | 'example' | 'fallback'); by default it follows the example.
function HomePage({ example: provided, phase: providedPhase }) {
    const [mode, setMode] = useState("codeshare");
    const navigate = useNavigate();
    const t = useT();
    const { lang } = useLanguage();
    const loaded = useHeroExample();
    const example = provided !== undefined ? provided : loaded.example;
    const phase = providedPhase ?? (provided !== undefined ? (provided ? 'example' : 'fallback') : loaded.phase);
    const [origin, setOrigin] = useState("");
    const [destination, setDestination] = useState("");
    const [departureDate, setDepartureDate] = useState("");
    const [adults, setAdults] = useState(1);
    const [children, setChildren] = useState(0);
    const [cabinClass, setCabinClass] = useState("economy");
    const handleSearch = () => {
        const passengers = [
            ...Array(adults).fill("adult"),
            ...Array(children).fill("child")
        ]
        navigate("/results",{
            state:{ origin, destination, departureDate, passengers, cabinClass, mode}
        })
    }
    const params = example ? exampleParams(example, lang) : null;
    return (
    <div>
        <Navbar />
        <div className="home-page">
            {phase === 'pending' ? (
                // The request is running: empty blocks keep the text's and the card's height, so the form
                // does not move when the example arrives.
                <section className="home-hero home-hero--pending" aria-busy="true">
                    <div className="home-hero__reserve-text" aria-hidden="true" />
                    <div className="home-hero__reserve-card" aria-hidden="true" />
                </section>
            ) : (
            <section className={`home-hero${example ? " home-hero--with-example" : ""}`}>
                <div className="home-hero__text">
                    <h1 className="home-hero__title">
                        {/* The headline is a lead and a part that never breaks inside ("{gap} 違う。", "{gap} apart."),
                            so a line breaks before the gap and never leaves the last word alone. */}
                        {example ? (
                            <>
                                {t('hero.headlineLead')}<wbr /><span className="home-hero__keep">{t('hero.headlineGap', { gap: params.gap })}</span>
                            </>
                        ) : t('hero.headlineFallback')}
                    </h1>
                    {example && (
                        <>
                            <p className="home-hero__sub">{t('hero.sub', params)}</p>
                            {params.checkedOn && <p className="home-hero__checked">{t('hero.checked', { checkedOn: params.checkedOn })}</p>}
                            <Link className="home-hero__cta" to={resultsUrl(DEMO_SEARCH)}>{t('hero.cta')}</Link>
                        </>
                    )}
                </div>
                {example && (
                    <div className="home-hero__example">
                        <PriceGapExample example={example} />
                    </div>
                )}
            </section>
            )}
            <OtherModes mode={mode} onModeChange={setMode} />
            <SearchBar 
                variant="home"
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
    </div>
)
}

export default HomePage;
