import { useId } from 'react';
import { stayLinks } from '../../constants/staySearch';
import { airportName } from '../../constants/airportNames';
import { useLanguage, useT } from '../../i18n/context.js';
import './PlanYourStay.css';

function PlaceRow({ place, links }) {
    const t = useT();
    return (
        <li className="plan-stay__row">
            <span className="plan-stay__place">{place}</span>
            <span className="plan-stay__links">
                {links.map(({ site, url }) => {
                    const name = t(`stay.site.${site}`);
                    return (
                        <a
                            key={site}
                            className="plan-stay__link"
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={t('stay.linkAria', { site: name, place })}
                        >
                            {`${name} ↗`}
                        </a>
                    );
                })}
            </span>
        </li>
    );
}

// Hotel search links for the destination: its areas where they are listed (staySearch.js), then
// the whole city. `destination` is the searched airport code; one with no city name shows nothing.
function PlanYourStay({ destination }) {
    const t = useT();
    const { lang } = useLanguage();
    const headingId = useId();
    const links = stayLinks(destination);
    if (!links) return null;
    const { areas, cityLinks } = links;
    const city = airportName(destination, lang);
    return (
        <section className="plan-stay" aria-labelledby={headingId}>
            <h2 id={headingId} className="plan-stay__title">{t('stay.title')}</h2>
            <ul className="plan-stay__list">
                {areas.map(({ id, links }) => (
                    <PlaceRow key={id} place={t(`stay.area.${id}`)} links={links} />
                ))}
                <PlaceRow place={t('stay.cityWide', { city })} links={cityLinks} />
            </ul>
        </section>
    );
}

export default PlanYourStay;
