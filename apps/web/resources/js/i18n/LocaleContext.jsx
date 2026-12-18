import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, translations } from './translations';

const STORAGE_KEY = 'toufuleads_locale';

function readInitialLocale() {
    if (typeof window === 'undefined') {
        return DEFAULT_LOCALE;
    }
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored && SUPPORTED_LOCALES.includes(stored)) {
            return stored;
        }
    } catch {
        // Ignore storage errors
    }
    return DEFAULT_LOCALE;
}

const LocaleContext = createContext({
    locale: DEFAULT_LOCALE,
    setLocale: () => {},
    t: translations[DEFAULT_LOCALE],
});

export function LocaleProvider({ children }) {
    const [locale, setLocaleState] = useState(readInitialLocale);

    useEffect(() => {
        if (typeof document !== 'undefined') {
            document.documentElement.lang = locale;
        }
        try {
            window.localStorage.setItem(STORAGE_KEY, locale);
        } catch {
            // Ignore storage errors
        }
    }, [locale]);

    const setLocale = useCallback((nextLocale) => {
        if (SUPPORTED_LOCALES.includes(nextLocale)) {
            setLocaleState(nextLocale);
        }
    }, []);

    const value = useMemo(
        () => ({
            locale,
            setLocale,
            t: translations[locale] || translations[DEFAULT_LOCALE],
        }),
        [locale, setLocale],
    );

    return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
    return useContext(LocaleContext);
}
