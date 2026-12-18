import { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import { ExternalLink, X } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';

const inputClasses =
    'w-full rounded-2xl border border-black/[0.08] bg-[#F8F8F8] px-4 py-2.5 text-sm text-[#191919] placeholder:text-[#8D8D8D] transition-colors focus:border-black/25 focus:bg-white focus:outline-none';

export default function NewDatabaseModal({ open, onClose }) {
    const { t } = useLocale();
    const [keyword, setKeyword] = useState('');
    const [location, setLocation] = useState('');
    const [customName, setCustomName] = useState('');
    const [nameTouched, setNameTouched] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open) return undefined;
        setKeyword('');
        setLocation('');
        setCustomName('');
        setNameTouched(false);
        setError('');

        const onKeyDown = (event) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    if (!open) return null;

    const suggestedName = [keyword.trim(), location.trim()].filter(Boolean).join(' · ');
    const finalName = nameTouched ? customName.trim() : suggestedName || customName.trim();

    const mapsSearchQuery = [keyword.trim(), location.trim()].filter(Boolean).join(' ');
    const mapsUrl = mapsSearchQuery
        ? `https://www.google.com/maps/search/${encodeURIComponent(mapsSearchQuery)}`
        : 'https://www.google.com/maps';

    const handleSubmit = (openMapsAfter) => {
        if (!finalName) {
            setError(t.newDbModal.errRequired);
            return;
        }
        setError('');
        setSubmitting(true);

        if (openMapsAfter) {
            window.open(mapsUrl, '_blank', 'noopener,noreferrer');
        }

        router.post(
            '/campaigns',
            {
                name: finalName,
                keyword: keyword.trim() || null,
                location: location.trim() || null,
                open_in_dashboard: true,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSubmitting(false);
                    onClose();
                },
                onError: (errors) => {
                    setSubmitting(false);
                    setError(errors?.name || t.newDbModal.errCreate);
                },
            },
        );
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
                className="fixed inset-0 bg-zinc-950/20 backdrop-blur-[3px]"
                onClick={onClose}
            />

            <div className="relative z-10 max-h-[90vh] w-full max-w-[420px] overflow-y-auto rounded-[30px] border border-black/[0.06] bg-white p-6 sm:p-7 shadow-[0_30px_90px_rgba(0,0,0,0.14)]">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="font-serif text-[26px] leading-tight tracking-[-0.02em] text-[#191919]">
                        {t.newDbModal.title}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t.common.close}
                        className="rounded-full p-1.5 text-[#8D8D8D] hover:bg-[#F4F5F4] hover:text-[#191919] transition-colors cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        handleSubmit(true);
                    }}
                    className="mt-5 space-y-3.5"
                >
                    <div>
                        <label
                            htmlFor="db-keyword"
                            className="mb-1 block text-xs font-medium text-[#5B5B5B]"
                        >
                            {t.newDbModal.businessTypeLabel}
                        </label>
                        <input
                            id="db-keyword"
                            type="text"
                            value={keyword}
                            onChange={(e) => setKeyword(e.target.value)}
                            placeholder={t.newDbModal.businessTypePlaceholder}
                            autoFocus
                            className={inputClasses}
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="db-location"
                            className="mb-1 block text-xs font-medium text-[#5B5B5B]"
                        >
                            {t.newDbModal.cityLabel}
                        </label>
                        <input
                            id="db-location"
                            type="text"
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            placeholder={t.newDbModal.cityPlaceholder}
                            className={inputClasses}
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="db-name"
                            className="mb-1 block text-xs font-medium text-[#5B5B5B]"
                        >
                            {t.newDbModal.nameLabel}
                        </label>
                        <input
                            id="db-name"
                            type="text"
                            value={nameTouched ? customName : suggestedName}
                            onChange={(e) => {
                                setNameTouched(true);
                                setCustomName(e.target.value);
                            }}
                            placeholder={t.newDbModal.namePlaceholder}
                            className={inputClasses}
                        />
                    </div>

                    {error && <p className="text-xs text-rose-600">{error}</p>}

                    <div className="pt-2 space-y-2">
                        <button
                            type="submit"
                            disabled={submitting}
                            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#191919] px-5 text-xs font-medium text-white shadow-[0_10px_24px_rgba(0,0,0,0.14)] transition-all hover:bg-[#262626] disabled:opacity-50 cursor-pointer"
                        >
                            <span>
                                {submitting ? t.common.creating : t.newDbModal.submitOpenMaps}
                            </span>
                            <ExternalLink className="h-3.5 w-3.5 text-zinc-300" />
                        </button>

                        <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleSubmit(false)}
                            className="flex h-9 w-full items-center justify-center rounded-full text-xs text-[#6B6B66] hover:text-[#191919] disabled:opacity-50 transition-colors cursor-pointer"
                        >
                            {t.newDbModal.submitEmpty}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
