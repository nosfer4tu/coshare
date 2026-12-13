// Japanese city names for the airports on the demo routes. An airport missing here is shown
// by its code alone.
const airportNames = {
    KIX: '大阪',
    TPE: '台北',
    NRT: '東京',
    BOM: 'ムンバイ',
};

// The same airports in English and Brazilian Portuguese, for the language the page is shown in.
// The default export stays the Japanese map the fare cards read through airportLabel.
const airportNamesByLanguage = {
    ja: airportNames,
    en: { KIX: 'Osaka', TPE: 'Taipei', NRT: 'Tokyo', BOM: 'Mumbai' },
    pt: { KIX: 'Osaka', TPE: 'Taipei', NRT: 'Tóquio', BOM: 'Mumbai' },
};

// The city name in a language; for an airport without one, the Japanese name, else the code.
export function airportName(code, lang = 'ja') {
    const names = airportNamesByLanguage[lang] ?? airportNames;
    if (Object.hasOwn(names, code)) return names[code];
    return Object.hasOwn(airportNames, code) ? airportNames[code] : code;
}

export { airportNamesByLanguage };
export default airportNames;
