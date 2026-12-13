import { createContext, useCallback, useContext } from 'react';
import { DEFAULT_LANGUAGE } from './language.js';
import { translate } from './translate.js';

// Without a provider (component tests) everything is Japanese.
export const LanguageContext = createContext({ lang: DEFAULT_LANGUAGE, setLang: () => {} });

export const useLanguage = () => useContext(LanguageContext);

export function useT() {
    const { lang } = useLanguage();
    return useCallback((key, params) => translate(lang, key, params), [lang]);
}
