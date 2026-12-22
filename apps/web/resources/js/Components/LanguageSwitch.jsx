import { useLocale } from '../i18n/LocaleContext';

export default function LanguageSwitch({
    className = '',
    compact = false,
    fullWidth = false,
}) {
    const { locale, setLocale } = useLocale();

    if (compact) {
        const nextLocale = locale === 'id' ? 'en' : 'id';
        return (
            <button
                type="button"
                onClick={() => setLocale(nextLocale)}
                title={`Switch language (${nextLocale.toUpperCase()})`}
                className={`inline-flex h-8 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[11px] font-medium text-[#191919] shadow-[0_2px_8px_rgba(0,0,0,0.03)] hover:border-black/20 active:scale-95 dark:border-white/[0.1] dark:bg-[#1A1B1E] dark:text-[#F4F4F2] dark:hover:border-white/20 transition-all duration-200 cursor-pointer ${className}`}
            >
                {locale.toUpperCase()}
            </button>
        );
    }

    const isEn = locale === 'en';

    return (
        <div
            role="group"
            aria-label="Language switcher"
            className={`relative grid grid-cols-2 items-center rounded-full border border-black/[0.07] bg-white/85 p-0.5 shadow-[0_2px_8px_rgba(0,0,0,0.03)] backdrop-blur-sm dark:border-white/[0.1] dark:bg-[#1A1B1E]/90 ${
                fullWidth ? 'w-full' : 'inline-grid'
            } ${className}`}
        >
            <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-[#191919] shadow-2xs dark:bg-[#F4F4F2] transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isEn ? 'translate-x-full' : 'translate-x-0'
                }`}
            />
            {[
                { code: 'id', label: 'ID' },
                { code: 'en', label: 'EN' },
            ].map((item) => {
                const active = locale === item.code;
                return (
                    <button
                        key={item.code}
                        type="button"
                        onClick={() => setLocale(item.code)}
                        aria-pressed={active}
                        className={`relative z-10 inline-flex h-6 items-center justify-center rounded-full px-2.5 text-[11px] leading-none tracking-wide transition-colors duration-200 cursor-pointer ${
                            active
                                ? 'font-medium text-white dark:text-[#111214]'
                                : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                        }`}
                    >
                        {item.label}
                    </button>
                );
            })}
        </div>
    );
}
