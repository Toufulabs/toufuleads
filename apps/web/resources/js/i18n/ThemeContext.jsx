import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

const STORAGE_KEY = 'toufuleads_theme';
const ThemeContext = createContext(null);

function resolveIsDark(mode) {
    if (mode === 'dark') return true;
    if (mode === 'light') return false;
    if (typeof window !== 'undefined' && window.matchMedia) {
        return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
}

function getInitialTheme() {
    if (typeof window === 'undefined') return 'light';
    try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved === 'light' || saved === 'dark') {
            return saved;
        }
    } catch {
        // Ignore storage restrictions
    }
    return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function ThemeProvider({ children }) {
    const [theme, setThemeState] = useState(getInitialTheme);

    const applyThemeToDocument = useCallback((nextTheme) => {
        if (typeof document === 'undefined') return;
        const root = document.documentElement;
        const isDark = resolveIsDark(nextTheme);

        root.classList.toggle('dark', isDark);
        root.style.colorScheme = isDark ? 'dark' : 'light';
    }, []);

    useEffect(() => {
        applyThemeToDocument(theme);
    }, [theme, applyThemeToDocument]);

    const setTheme = useCallback(
        (next) => {
            const normalized = next === 'dark' ? 'dark' : 'light';
            if (normalized === theme) return;

            try {
                window.localStorage.setItem(STORAGE_KEY, normalized);
            } catch {
                // Ignore storage errors
            }

            const reduceMotion =
                typeof window !== 'undefined' &&
                window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

            if (
                typeof document === 'undefined' ||
                typeof document.startViewTransition !== 'function' ||
                reduceMotion
            ) {
                applyThemeToDocument(normalized);
                setThemeState(normalized);
                return;
            }

            const activeThumb = Array.from(
                document.querySelectorAll('[data-theme-thumb="true"]'),
            ).find((el) => !el.closest('[aria-hidden="true"]') && el.offsetParent !== null);

            if (activeThumb) {
                activeThumb.style.viewTransitionName = 'toufu-theme-thumb';
            }

            const transition = document.startViewTransition(() => {
                flushSync(() => {
                    setThemeState(normalized);
                });
                applyThemeToDocument(normalized);
            });

            transition.finished.finally(() => {
                if (activeThumb) {
                    activeThumb.style.viewTransitionName = '';
                }
            });
        },
        [theme, applyThemeToDocument],
    );

    const toggleTheme = useCallback(() => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
    }, [theme, setTheme]);

    return (
        <ThemeContext.Provider
            value={{
                theme,
                isDark: theme === 'dark',
                setTheme,
                toggleTheme,
            }}
        >
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    const ctx = useContext(ThemeContext);
    if (!ctx) {
        return {
            theme: 'light',
            isDark: false,
            setTheme: () => {},
            toggleTheme: () => {},
        };
    }
    return ctx;
}
