import { useEffect, useState } from 'react';
import { loadAirlineTrust } from '../utils/airlineTrustData';

// The trust document, or null while it loads and when it is unavailable.
export function useAirlineTrust() {
    const [trust, setTrust] = useState(null);

    useEffect(() => {
        let cancelled = false;
        loadAirlineTrust().then((data) => { if (!cancelled) setTrust(data); });
        return () => { cancelled = true; };
    }, []);

    return trust;
}
