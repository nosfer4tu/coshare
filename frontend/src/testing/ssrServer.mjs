// The Vite server the component tests render through (ssrLoadModule). Run the tests from frontend/.
import { createServer } from 'vite';

// configLoader 'native' imports vite.config.js with Node itself. The default loader bundles it
// first, and createServer() then sometimes never returns.
export function createSsrServer() {
    return createServer({
        server: { middlewareMode: true },
        appType: 'custom',
        logLevel: 'silent',
        configLoader: 'native',
    });
}
