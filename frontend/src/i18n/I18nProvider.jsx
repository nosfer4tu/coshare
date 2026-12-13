import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { LanguageContext } from './context.js';
import {
    currentSearch, htmlLang, isLanguage, languageFromSearch, readSavedLanguage, resolveLanguage, saveLanguage,
    syncLanguageInUrl,
} from './language.js';

function I18nProvider({ children }) {
    // Resolved before the first render, so no other language is painted first.
    const [lang, setLangState] = useState(
        () => resolveLanguage({ search: currentSearch(), saved: readSavedLanguage() }),
    );

    // A valid ?lang= is remembered. On load the URL is left alone; a later switch updates it (setLang).
    useEffect(() => {
        const fromUrl = languageFromSearch(currentSearch());
        if (fromUrl) saveLanguage(fromUrl);
    }, []);

    // Before paint: the :lang(ja) typography rules depend on it.
    useLayoutEffect(() => {
        document.documentElement.lang = htmlLang(lang);
    }, [lang]);

    const setLang = useCallback((next) => {
        if (!isLanguage(next)) return;
        setLangState(next);
        saveLanguage(next);
        syncLanguageInUrl(next);
    }, []);

    const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
    return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export default I18nProvider;
