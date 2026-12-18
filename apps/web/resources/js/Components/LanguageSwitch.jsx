import { useLocale } from '../i18n/LocaleContext';

export default function LanguageSwitch({ className = '' }) {
    const { locale, setLocale } = useLocale();

    return (
        <div
            role="group"
            aria-label="Language switcher"
            className={`inline-flex items-center rounded-full border border-black/[0.07] bg-white/85 p-0.5 shadow-[0_2px_8px_rgba(0,0,0,0.03)] backdrop-blur-sm ${className}`}
        >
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
                        className={`rounded-full px-2.5 py-0.5 text-[11px] tracking-wide transition-all cursor-pointer ${
                            active
                                ? 'bg-[#191919] font-medium text-white shadow-2xs'
                                : 'text-[#8D8D8D] hover:text-[#191919]'
                        }`}
                    >
                        {item.label}
                    </button>
                );
            })}
        </div>
    );
}
