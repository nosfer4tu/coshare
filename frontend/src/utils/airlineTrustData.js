// GET /api/airline-trust, requested once per page load. Fail-soft: any error resolves to null
// ("no trust data") with one console warning.

async function fetchTrust(fetchImpl) {
    try {
        const response = await fetchImpl('/api/airline-trust');
        if (!response.ok) throw new Error(`Request failed: ${response.status}`);
        const body = await response.json();
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Unexpected response');
        return body;
    } catch (error) {
        console.warn('Airline trust data is unavailable:', error.message);
        return null;
    }
}

// Returns a loader that keeps its first promise.
export function createTrustLoader(fetchImpl) {
    let pending = null;
    return () => {
        pending ??= fetchTrust(fetchImpl);
        return pending;
    };
}

export const loadAirlineTrust = createTrustLoader((url) => fetch(url));
