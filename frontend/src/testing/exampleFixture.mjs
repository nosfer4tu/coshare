// An example as pickGapExample returns it, for the page tests. Shaped like the real KIX-TPE pair
// (EVA Air's own flight and ANA's number on the same plane).
export const example = {
    origin: 'KIX',
    destination: 'TPE',
    date: '2027-02-22',
    operatorCode: 'BR',
    operatorName: 'EVA Air',
    cheaper: { airline: 'EVA Air', airlineCode: 'BR', flightNumber: 'BR131', price: 51100 },
    pricier: { airline: 'ANA', airlineCode: 'NH', flightNumber: 'NH5811', price: 206510 },
    gap: 155410,
    checkedOn: '2026-12-01',
};
