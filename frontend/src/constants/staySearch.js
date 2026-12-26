import { airportNamesByLanguage } from './airportNames.js';

// "Plan your stay": where to send a traveller for hotels and activities. Search links only, with no
// prices, ratings or claims about a place. Each URL was built here, not supplied by the site, so
// check it by clicking after any change.

// A search is only ever made with a city name (the English one from airportNames.js), never with an
// airport code: an airport without a name there gets no links. Agoda has no search URL for an
// arbitrary place name, so its link exists only where the city page is known.
const AGODA_CITY_PAGES = { KIX: 'osaka-jp', NRT: 'tokyo-jp', TPE: 'taipei-tw', BOM: 'mumbai-in' };

const AREAS = {
    TPE: [
        { id: 'ximending', query: 'Ximending, Taipei' },
        { id: 'zhongshan', query: 'Zhongshan District, Taipei' },
        { id: 'taipeiMain', query: 'Taipei Main Station' },
    ],
};

const bookingUrl = (query) => `https://www.booking.com/searchresults.html?${new URLSearchParams({ ss: query })}`;
const googleHotelsUrl = (query) => `https://www.google.com/travel/search?${new URLSearchParams({ q: `hotels in ${query}` })}`;
const agodaCityUrl = (city) => `https://www.agoda.com/city/${city}.html`;

const searchCity = (code) => (Object.hasOwn(airportNamesByLanguage.en, code) ? airportNamesByLanguage.en[code] : null);

// { areas: [{ id, links }], cityLinks: [{ site, url }] } for an airport code, or null when the
// app has no city name for it.
export function stayLinks(code) {
    const cityName = searchCity(code);
    if (!cityName) return null;
    const searches = (query) => [
        { site: 'booking', url: bookingUrl(query) },
        { site: 'googleHotels', url: googleHotelsUrl(query) },
    ];
    const [booking, googleHotels] = searches(cityName);
    const agoda = Object.hasOwn(AGODA_CITY_PAGES, code) ? [{ site: 'agoda', url: agodaCityUrl(AGODA_CITY_PAGES[code]) }] : [];
    return {
        areas: (Object.hasOwn(AREAS, code) ? AREAS[code] : []).map(({ id, query }) => ({ id, links: searches(query) })),
        cityLinks: [booking, ...agoda, googleHotels],
    };
}

export function activitiesUrl(code) {
    const cityName = searchCity(code);
    return cityName ? `https://www.klook.com/search/result/?${new URLSearchParams({ query: cityName })}` : null;
}
