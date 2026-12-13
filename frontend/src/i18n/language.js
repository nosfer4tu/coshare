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
