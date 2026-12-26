import { createContext, useContext } from 'react';

// Which flight's detail view is open, provided by the results page from the URL:
// { openKey, destination, toggle(key), startBooking(key) }. Null elsewhere, where the cards keep
// their own open state and show no booking demo.
export const FlightViewContext = createContext(null);

export const useFlightView = () => useContext(FlightViewContext);
