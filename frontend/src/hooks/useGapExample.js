import { DEMO_SEARCH } from '../constants/demoExample.js';
import { pickGapExample } from '../utils/heroExample.js';
import { useRealPrices } from './useRealPrices';

// The example pair for the top page and the About page, or null while it loads, when the demo route has
// no qualifying pair, and when the request fails (useRealPrices never throws). One request per page.
export function useGapExample() {
    const { state, search } = useRealPrices(DEMO_SEARCH.origin, DEMO_SEARCH.destination, DEMO_SEARCH.departureDate);
    return pickGapExample(state, search);
}
