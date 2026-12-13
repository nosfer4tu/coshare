import { useId, useState } from 'react';
import './SearchBar.css'
import AirportInput from './AirportInput';
import { useT } from '../../i18n/context.js';
import { passengerSummary } from '../../utils/passengerSummary.js';

const CABINS = ['economy', 'premium_economy', 'business', 'first'];

function Counter({ value, onChange, min, lessLabel, moreLabel }) {
    return (
        <div className="search-bar__counter">
            <button className="search-bar__counter-btn" aria-label={lessLabel} onClick={() => value > min ? onChange(value - 1) : null}>−</button>
            <span className="search-bar__counter-value">{value}</span>
            <button className="search-bar__counter-btn" aria-label={moreLabel} onClick={() => onChange(value + 1)}>+</button>
        </div>
    )
}

// The search form. variant="home" is the top page's: the search button beside the date, and the
// passengers and cabin class folded into one line that opens them in place. Without it the form is
// the results page's, unchanged.
function SearchBar({origin, setOrigin, destination, setDestination, departureDate, setDepartureDate, adults, setAdults, children, setChildren, cabinClass, setCabinClass, onSearch, variant}){
    const t = useT();
    const [passengersOpen, setPassengersOpen] = useState(false);
    const panelId = useId();
    const home = variant === 'home';

    const originField = (
        <div className="search-bar__field">
            <AirportInput
                label={t('search.origin')}
                value={origin}
                onChange={setOrigin}
                placeholder={t('search.originPlaceholder')}
            />
        </div>
    );
    const destinationField = (
        <div className="search-bar__field">
            <AirportInput
                label={t('search.destination')}
                value={destination}
                onChange={setDestination}
                placeholder={t('search.destinationPlaceholder')}
            />
        </div>
    );
    const dateField = (
        <div className="search-bar__field">
            <label className="search-bar__label">{t('search.date')}</label>
            <input
                className="search-bar__input"
                type="date"
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
            />
        </div>
    );
    const adultsField = (
        <div className="search-bar__field">
            <label className="search-bar__label">{t('search.adults')}</label>
            <Counter value={adults} onChange={setAdults} min={1} lessLabel={t('search.adultsLess')} moreLabel={t('search.adultsMore')} />
        </div>
    );
    const childrenField = (
        <div className="search-bar__field">
            <label className="search-bar__label">{t('search.children')}</label>
            <Counter value={children} onChange={setChildren} min={0} lessLabel={t('search.childrenLess')} moreLabel={t('search.childrenMore')} />
        </div>
    );
    const cabinField = (
        <div className="search-bar__field">
            <label className="search-bar__label">{t('search.cabin')}</label>
            <select className="search-bar__select" value={cabinClass} onChange={(e) => setCabinClass(e.target.value)}>
                {CABINS.map((id) => <option key={id} value={id}>{t(`cabin.${id}`)}</option>)}
            </select>
        </div>
    );
    const submit = <button className="search-bar__submit" onClick={onSearch}>{t('search.submit')}</button>;

    if (home) {
        return (
            <div className="search-bar search-bar--home">
                <div className="search-bar__row search-bar__row--main">
                    {originField}
                    {destinationField}
                    {dateField}
                    {submit}
                </div>
                <p className="search-bar__passengers">
                    <span className="search-bar__passengers-summary">
                        {passengerSummary({ adults, children, cabinClass }, t)}
                    </span>
                    <span className="search-bar__passengers-sep" aria-hidden="true">{t('home.summarySeparator')}</span>
                    <button
                        type="button"
                        className="search-bar__passengers-toggle"
                        aria-expanded={passengersOpen}
                        aria-controls={panelId}
                        onClick={() => setPassengersOpen((open) => !open)}
                    >
                        {passengersOpen ? t('home.changeClose') : t('home.change')}
                    </button>
                </p>
                <div id={panelId} className="search-bar__row" hidden={!passengersOpen}>
                    {adultsField}
                    {childrenField}
                    {cabinField}
                </div>
            </div>
        )
    }

    return (
        <div className="search-bar">
            <div className="search-bar__row">
                {originField}
                {destinationField}
                {dateField}
            </div>
            <div className="search-bar__row">
                {adultsField}
                {childrenField}
                {cabinField}
                {submit}
            </div>
        </div>
    )
}

export default SearchBar;
