// t(key, params): the current language, then Japanese, then the key itself.
import ja from './locales/ja.js';
import en from './locales/en.js';
import pt from './locales/pt.js';
import { DEFAULT_LANGUAGE } from './language.js';

export const DICTIONARIES = { ja, en, pt };

// "{name}" takes params.name; a placeholder with no value stays as written.
function interpolate(text, params) {
    if (!params) return text;
    return text.replace(/\{(\w+)\}/g, (placeholder, name) => (
        Object.hasOwn(params, name) ? String(params[name]) : placeholder
    ));
}

// `dev` turns on one warning per language and key that has no text of its own.
export function createTranslator(dictionaries, { dev = false, warn = console.warn } = {}) {
    const warned = new Set();
    const lookup = (lang, key) => {
        const dictionary = dictionaries[lang];
        return dictionary && Object.hasOwn(dictionary, key) ? dictionary[key] : undefined;
    };

    return function translate(lang, key, params) {
        const own = lookup(lang, key);
        if (own === undefined && dev && !warned.has(`${lang}:${key}`)) {
            warned.add(`${lang}:${key}`);
            warn(`[i18n] missing "${key}" in "${lang}"`);
        }
        return interpolate(own ?? lookup(DEFAULT_LANGUAGE, key) ?? key, params);
    };
}

// import.meta.env exists only under Vite (plain Node has none).
export const translate = createTranslator(DICTIONARIES, { dev: Boolean(import.meta.env?.DEV) });
