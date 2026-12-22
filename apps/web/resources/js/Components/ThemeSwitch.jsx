import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../i18n/ThemeContext';

export default function ThemeSwitch({
    className = '',
    compact = false,
    fullWidth = false,
}) {
    const { isDark, setTheme, toggleTheme } = useTheme();

    if (compact) {
        return (
            <button
                type="button"
                onClick={toggleTheme}
                title={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
                aria-label={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#191919] shadow-[0_2px_8px_rgba(0,0,0,0.03)] hover:border-black/20 active:scale-95 dark:border-white/[0.1] dark:bg-[#1A1B1E] dark:text-[#F4F4F2] dark:hover:border-white/20 transition-all duration-200 cursor-pointer ${className}`}
            >
                {isDark ? (
                    <Sun className="h-3.5 w-3.5 text-amber-400 transition-transform duration-200" />
                ) : (
                    <Moon className="h-3.5 w-3.5 text-[#5B5B5B] transition-transform duration-200" />
                )}
            </button>
        );
    }

    return (
        <div
            role="group"
            aria-label="Theme switcher"
            className={`relative grid grid-cols-2 items-center rounded-full border border-black/[0.07] bg-white/85 p-0.5 shadow-[0_2px_8px_rgba(0,0,0,0.03)] backdrop-blur-sm dark:border-white/[0.1] dark:bg-[#1A1B1E]/90 ${
                fullWidth ? 'w-full' : 'inline-grid'
            } ${className}`}
        >
            <span
                aria-hidden="true"
                data-theme-thumb="true"
                className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-[#191919] shadow-2xs dark:bg-[#F4F4F2] transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isDark ? 'translate-x-full' : 'translate-x-0'
                }`}
            />
            <button
                type="button"
                onClick={() => setTheme('light')}
                aria-pressed={!isDark}
                title="Light mode"
                aria-label="Light mode"
                className={`relative z-10 inline-flex h-6 items-center justify-center rounded-full transition-colors duration-200 cursor-pointer ${
                    fullWidth ? 'w-full' : 'w-7'
                } ${
                    !isDark
                        ? 'text-white'
                        : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                }`}
            >
                <Sun className="h-3 w-3" />
            </button>
            <button
                type="button"
                onClick={() => setTheme('dark')}
                aria-pressed={isDark}
                title="Dark mode"
                aria-label="Dark mode"
                className={`relative z-10 inline-flex h-6 items-center justify-center rounded-full transition-colors duration-200 cursor-pointer ${
                    fullWidth ? 'w-full' : 'w-7'
                } ${
                    isDark
                        ? 'text-[#111214]'
                        : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                }`}
            >
                <Moon className="h-3 w-3" />
            </button>
        </div>
    );
}
