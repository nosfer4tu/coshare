import { Fragment, useId, useState } from 'react';
import { useLanguage, useT } from '../../i18n/context.js';
import { searchSummary, titleAirport } from '../../utils/resultsHeader';
import './SearchSummaryBar.css';

// The results page's search, collapsed to two lines with a button that opens the form in place.
// The lines read `searchParams` (the submitted search), never the form fields being edited.
// `children` is a function that gets `collapse` and returns the form; it stays mounted while
// hidden, so what was typed survives closing. `initialExpanded` only sets where the toggle starts
// (for rendering that state without a click); the page leaves it out.
function SearchSummaryBar({ searchParams, children, initialExpanded = false }) {
    const [expanded, setExpanded] = useState(initialExpanded);
    const panelId = useId();
    const t = useT();
    const { lang } = useLanguage();
    const separator = t('summary.separator');
    const passengers = (searchParams.get('passengers') ?? '').split(',');
    const count = (type) => passengers.filter((passenger) => passenger === type).length;
    const { date, details } = searchSummary(
        searchParams.get('departureDate') ?? '',
        // A search without passengers is for one adult.
        count('adult') || 1,
        count('child'),
        searchParams.get('cabinClass') ?? 'economy',
        lang,
    );

    return (
        <section className="search-summary">
            <div className="search-summary__bar">
                <h1 className="search-summary__route">
                    <span className="search-summary__airport">{titleAirport(searchParams.get('origin') ?? '', lang)}</span>
                    {' → '}
                    <span className="search-summary__airport">{titleAirport(searchParams.get('destination') ?? '', lang)}</span>
                </h1>
                <p className="search-summary__facts">
                    {date && (
                        <>
                            <span className="search-summary__item search-summary__date">{date}</span>
                            {/* Hidden on narrow screens, where the date has its own line. */}
                            <span className="search-summary__date-separator">{separator}</span>
                        </>
                    )}
                    <span className="search-summary__details">
                        {details.map((detail, index) => (
                            <Fragment key={detail}>
                                {index > 0 && separator}
                                <span className="search-summary__item">{detail}</span>
                            </Fragment>
                        ))}
                    </span>
                </p>
                <button
                    type="button"
                    className="search-summary__toggle"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => setExpanded((open) => !open)}
                >
                    {expanded ? t('summary.close') : t('summary.change')}
                    <span className="search-summary__chevron" aria-hidden="true" />
                </button>
            </div>
            <div id={panelId} className="search-summary__panel" hidden={!expanded}>
                {children(() => setExpanded(false))}
            </div>
        </section>
    );
}

export default SearchSummaryBar;
