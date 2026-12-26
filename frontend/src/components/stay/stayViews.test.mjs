// The flight detail view, the demo confirmation screen and "Plan your stay" as rendered markup
// (Vite's SSR loader, no DOM).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createSsrServer } from '../../testing/ssrServer.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

let server;
const modules = {};

before(async () => {
    server = await createSsrServer();
    const load = (path) => server.ssrLoadModule(path);
    modules.stay = (await load('/src/components/stay/PlanYourStay.jsx')).default;
    modules.booking = (await load('/src/components/results/BookingDemoScreen.jsx')).default;
    modules.list = (await load('/src/components/results/ResultsList.jsx')).default;
    modules.view = await load('/src/context/flightView.js');
    modules.language = await load('/src/i18n/context.js');
    modules.keys = await load('/src/utils/flightView.js');
});

after(async () => {
    await server.close();
});

const inLanguage = (lang, element) => createElement(
    modules.language.LanguageContext.Provider, { value: { lang, setLang: () => {} } }, element,
);
const render = (element, lang = 'ja') => renderToStaticMarkup(inLanguage(lang, element));
const hrefs = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1].replaceAll('&amp;', '&'));
const stay = (destination, lang) => render(createElement(modules.stay, { destination }), lang);

test('TPE: three areas with hotel search links, then city-wide links to the three sites', () => {
    const html = stay('TPE', 'en');
    for (const name of ['Plan your stay', 'Ximending', 'Zhongshan', 'Taipei Main Station']) assert.match(html, new RegExp(name));
    const links = hrefs(html);
    assert.equal(links.length, 9);
    assert.equal(links.filter((href) => href.startsWith('https://www.booking.com/')).length, 4);
    assert.equal(links.filter((href) => href.startsWith('https://www.google.com/travel/')).length, 4);
    assert.equal(links.filter((href) => href.startsWith('https://www.agoda.com/')).length, 1);
    assert.doesNotMatch(html, /[¥$★]/);
});

test('other destinations with a city name: city-wide links only', () => {
    const mumbai = stay('BOM', 'en');
    assert.equal(hrefs(mumbai).length, 3);
    assert.doesNotMatch(mumbai, /Ximending/);
});

test('an airport code with no city name is never searched: no links at all', () => {
    for (const code of ['LAX', 'HND', 'TYO', 'XXX']) assert.equal(stay(code, 'en'), '', code);
    for (const code of ['KIX', 'NRT', 'TPE', 'BOM']) {
        const queries = hrefs(stay(code, 'en')).map((href) => decodeURIComponent(href).replaceAll('+', ' '));
        for (const href of queries) assert.doesNotMatch(href, new RegExp(`\\b${code}\\b`), href);
    }
});

test('every link opens in a new tab and names its site and place', () => {
    const html = stay('TPE', 'ja');
    assert.equal((html.match(/target="_blank" rel="noopener noreferrer"/g) ?? []).length, 9);
    assert.match(html, /aria-label="Booking\.comで西門町のホテルを探す"/);
});

test('no destination, nothing to plan', () => {
    assert.equal(stay('', 'ja'), '');
});

const offer = (overrides = {}) => ({
    "Offer ID": "s1", "Owner Airline": "EVA Air", "Owner Airline IATA": "BR", "Marketing Carrier": "EVA Air",
    "Marketing IATA": "BR", "Operating Carrier": "EVA Air", "Operating IATA": "BR", "Marketing Flight Number": "0177",
    "Total Amount": 38000, "Currency": "JPY", "Departure Airport": "KIX", "Arrival Airport": "TPE",
    "Departure Time": "2027-02-22T11:10:00", "Arrival Time": "2027-02-22T13:05:00", "Segment Count": 1,
    "is Codeshare": false, ...overrides,
});

const listWith = (offers, openKey, lang = 'ja') => render(
    createElement(
        modules.view.FlightViewContext.Provider,
        { value: { openKey, destination: 'TPE', toggle: () => {}, startBooking: () => {} } },
        createElement(modules.list, { groups: offers.map((each) => [each]), trust: {} }),
    ),
    lang,
);

test('an open single card: official-site link first, then one demo button with code and price', () => {
    const one = offer();
    const html = listWith([one], modules.keys.singleFlightKey(one), 'en');
    assert.match(html, /aria-expanded="true"/);
    const official = html.indexOf('class="flight-actions__official"');
    const demo = html.indexOf('BR177 ¥38,000 (demo)');
    assert.ok(official > 0 && official < demo && demo < html.indexOf('Plan your stay'));
    assert.equal((html.match(/class="flight-actions__demo"/g) ?? []).length, 1);
    assert.ok(hrefs(html).includes('https://www.evaair.com/ja-jp/'));
});

test('an open pair card: one demo button per fare, cheaper first', () => {
    const pair = [
        offer({ "Offer ID": "a", "Owner Airline": "ANA", "Owner Airline IATA": "NH", "Marketing IATA": "NH", "Marketing Flight Number": "5833", "Total Amount": 203701 }),
        offer({ "Offer ID": "b" }),
    ];
    const html = render(createElement(
        modules.view.FlightViewContext.Provider,
        { value: { openKey: modules.keys.pairFlightKey(pair), destination: 'TPE', toggle: () => {}, startBooking: () => {} } },
        createElement(modules.list, { groups: [pair], trust: {} }),
    ), 'en');
    const buttons = [...html.matchAll(/class="flight-actions__demo">([^<]+)</g)].map((match) => match[1]);
    assert.deepEqual(buttons, ['BR177 ¥38,000 (demo)', 'NH5833 ¥203,701 (demo)']);
});

test('a closed card has no demo button and no stay links', () => {
    const html = listWith([offer()], null);
    assert.match(html, /詳細を見る/);
    assert.doesNotMatch(html, /flight-actions|plan-stay/);
});

test('a connecting flight named in the URL is shown open, with no last-leg detail rows', () => {
    const connecting = offer({ "Segment Count": 2, "First Departure Time": "2027-02-22T07:00:00" });
    const html = listWith([connecting], modules.keys.singleFlightKey(connecting));
    assert.match(html, /class="flight-card"/);
    assert.match(html, /flight-actions/);
    assert.doesNotMatch(html, /flight-details__row/);
});

test('a flight past the ten-card cap is shown when the URL names it', () => {
    const offers = Array.from({ length: 12 }, (_, i) => offer({
        "Offer ID": `s${i}`, "Departure Time": `2027-02-22T${String(i + 8).padStart(2, '0')}:00:00`, "Total Amount": 30000 + i,
    }));
    const html = listWith(offers, modules.keys.singleFlightKey(offers[11]));
    assert.equal((html.match(/class="flight-card"/g) ?? []).length, 12);
});

const booking = (props, lang = 'en') => renderToStaticMarkup(createElement(MemoryRouter, null, inLanguage(lang, createElement(
    modules.booking, { destination: 'TPE', onBack: () => {}, ...props },
))));
const flight = { date: '2027-02-22', origin: 'KIX', destination: 'TPE', departure: '11:10', arrival: '13:05' };
const duffel = {
    source: 'duffel', flight, operator: { name: 'EVA Air', code: 'BR' },
    fares: [{ airline: 'EVA Air', airlineCode: 'BR', flightNumber: 'BR177', price: 38000 }],
};
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('confirmation screen: notice, flight, stay, activities, back, in that order, and no form', () => {
    const html = booking({ selected: duffel, fare: duffel.fares[0] });
    const at = ['Demo only. No ticket was booked and nothing was charged.', 'BR177', 'Plan your stay', 'klook.com', 'Back to the flight']
        .map((each) => html.indexOf(each));
    assert.ok(at.every((index, i) => index > 0 && (i === 0 || index > at[i - 1])), at.join());
    assert.match(html, /class="booking-demo__notice"/);
    for (const value of ['EVA Air', 'BR177', '¥38,000']) assert.match(text(html), new RegExp(value));
    assert.ok(hrefs(html).includes('https://www.klook.com/search/result/?query=Taipei'));
    assert.doesNotMatch(html, /<form|<input|<select|<textarea/);
});

test('confirmation of a test-data fare keeps the test-data note and the snapshot date', () => {
    const html = booking({ selected: duffel, fare: duffel.fares[0], snapshot: { capturedAt: '2026-11-23T00:00:00Z' } }, 'ja');
    assert.match(html, /test-data-notice/);
    assert.match(html, /保存したデータ\(11月23日取得\)/);
});

const real = (fare) => ({ source: 'real', flight, operator: { name: 'EVA Air', code: 'BR' }, fares: [fare], basis: fare.basis, checkedOn: '12月1日' });

test('confirmation of an official-site price: its own label and date, no other price, no test note', () => {
    const fare = {
        basis: 'official', airline: 'EVA Air', airlineCode: 'BR', flightNumber: 'BR177', price: 40960,
        priceSource: '公式サイトの価格(12月1日確認)', seller: 'trip.com', sellerPrice: 39000,
    };
    const html = booking({ selected: real(fare), fare }, 'ja');
    assert.match(text(html), /¥40,960/);
    assert.match(text(html), /公式サイトの価格\(12月1日確認\)/);
    assert.doesNotMatch(html, /39,000|Skyscanner|test-data-notice/);
});

test('confirmation of a seller price: the seller label, the seller note and the check date; no official price', () => {
    const fare = {
        basis: 'seller', airline: 'EVA Air', airlineCode: 'BR', flightNumber: 'BR177', price: 39000,
        priceSource: 'trip.comでの価格', seller: 'trip.com', sitePrice: 40960,
    };
    const html = booking({ selected: real(fare), fare }, 'ja');
    for (const value of ['¥39,000', 'trip.comでの価格', 'Skyscannerで見つかった', 'Skyscannerの価格の確認日 12月1日']) {
        assert.ok(text(html).includes(value), value);
    }
    assert.doesNotMatch(html, /40,960|test-data-notice/);
});

test('a destination with no city name: no stay or activities links on the confirmation', () => {
    const html = booking({ selected: duffel, fare: duffel.fares[0], destination: 'HND' });
    assert.doesNotMatch(html, /klook|booking\.com|Plan your stay/i);
});
