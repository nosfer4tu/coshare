// Which language to show: ?lang= in the URL, then the saved choice, then Japanese.
// The browser's own language is not read. Nothing here touches window until it is called.

export const LANGUAGES = ['ja', 'en', 'pt'];
export const DEFAULT_LANGUAGE = 'ja';
export const STORAGE_KEY = 'coshare.lang';

const HTML_LANG = { ja: 'ja', en: 'en', pt: 'pt-BR' };

export const isLanguage = (value) => LANGUAGES.includes(value);

// The value for <html lang>.
export const htmlLang = (lang) => HTML_LANG[isLanguage(lang) ? lang : DEFAULT_LANGUAGE];

// The ?lang= value of a query string, or null when it is absent or not one of ours.
export function languageFromSearch(search) {
    const value = new URLSearchParams(search ?? '').get('lang');
    return isLanguage(value) ? value : null;
}

export function resolveLanguage({ search, saved } = {}) {
    return languageFromSearch(search) ?? (isLanguage(saved) ? saved : DEFAULT_LANGUAGE);
}

// The query string with ?lang= set to `lang`. Other parameters keep their order and values. A URL
// without ?lang= comes back untouched: the parameter is never added.
export function searchWithLanguage(search, lang) {
    const params = new URLSearchParams(search ?? '');
    if (!params.has('lang')) return search ?? '';
    params.set('lang', lang);
    return `?${params}`;
}

// Storage can be missing (server rendering) or throw (blocked, private mode, full).
export function readSavedLanguage() {
    try {
        return window.localStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
}

export function saveLanguage(lang) {
    try {
        window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
        // The choice then lasts only as long as the page.
    }
}

// The query string of the address bar; empty during server rendering.
export const currentSearch = () => (typeof window === 'undefined' ? '' : window.location.search);

// After a language change: rewrites ?lang= in the address bar when it is there. No navigation and no
// reload; history.state is passed on as it was, so React Router keeps its own bookkeeping.
export function syncLanguageInUrl(lang) {
    try {
        const { pathname, search, hash } = window.location;
        const next = searchWithLanguage(search, lang);
        if (next !== search) window.history.replaceState(window.history.state, '', `${pathname}${next}${hash}`);
    } catch {
        // No window (server rendering) or a browser that refuses: the URL stays as it is.
    }
}
