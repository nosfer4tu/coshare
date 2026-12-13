import { useEffect, useState } from 'react';
import { DEMO_SEARCH } from '../constants/demoExample.js';
import { HERO_PENDING_MS, heroPhase, pickGapExample } from '../utils/heroExample.js';
import { useRealPrices } from './useRealPrices';

// The example pair for the top page and the About page, or null while it loads, when the demo route has
// no qualifying pair, and when the request fails (useRealPrices never throws). One request per page.
export function useGapExample() {
    const { state, search } = useRealPrices(DEMO_SEARCH.origin, DEMO_SEARCH.destination, DEMO_SEARCH.departureDate);
    return pickGapExample(state, search);
}

// The top page's version: the example plus the phase of the hero ('pending' | 'example' | 'fallback',
// see heroPhase). The time-out is counted from the first render.
export function useHeroExample() {
    const { state, search } = useRealPrices(DEMO_SEARCH.origin, DEMO_SEARCH.destination, DEMO_SEARCH.departureDate);
    const [timedOut, setTimedOut] = useState(false);
    useEffect(() => {
        const timer = setTimeout(() => setTimedOut(true), HERO_PENDING_MS);
        return () => clearTimeout(timer);
    }, []);
    const example = pickGapExample(state, search);
    return { example, phase: heroPhase(state.status, example, timedOut) };
}
