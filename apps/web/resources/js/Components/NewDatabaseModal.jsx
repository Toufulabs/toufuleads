import { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import axios from 'axios';
import { ExternalLink, Laptop, X } from 'lucide-react';
import useAnimatedPresence from '../hooks/useAnimatedPresence';
import useMobileDevice from '../hooks/useMobileDevice';
import { useLocale } from '../i18n/LocaleContext';

const EXTENSION_ID_KEY = 'toufuleads_extension_id';

function notifyExtensionSelectCampaign(campaign) {
    return new Promise((resolve) => {
        const extensionId = (window.localStorage.getItem(EXTENSION_ID_KEY) || '').trim();
        const sendMessage = window.chrome?.runtime?.sendMessage;

        if (!extensionId || typeof sendMessage !== 'function' || !campaign?.id) {
            resolve(false);
            return;
        }

        let settled = false;
        const fallbackTimer = setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve(false);
            }
        }, 400);

        try {
            sendMessage(
                extensionId,
                {
                    type: 'SELECT_CAMPAIGN',
                    campaignId: campaign.id,
                    campaign,
                },
                (response) => {
                    void window.chrome?.runtime?.lastError;
                    if (!settled) {
                        settled = true;
                        clearTimeout(fallbackTimer);
                        resolve(Boolean(response?.success));
                    }
                },
            );
        } catch {
            if (!settled) {
                settled = true;
                clearTimeout(fallbackTimer);
                resolve(false);
            }
        }
    });
}

const inputClasses =
    'w-full rounded-2xl border border-black/[0.08] bg-[#F8F8F8] px-4 py-2.5 text-base sm:text-sm text-[#191919] placeholder:text-[#8D8D8D] transition-colors focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:placeholder:text-[#71717A] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]';

export default function NewDatabaseModal({ open, onClose, onCreated = null }) {
    const { locale, t } = useLocale();
    const isId = locale === 'id';
    const isMobileDevice = useMobileDevice();
    const { mounted, closing } = useAnimatedPresence(open, 180);
    const [keyword, setKeyword] = useState('');
    const [location, setLocation] = useState('');
    const [customName, setCustomName] = useState('');
    const [nameTouched, setNameTouched] = useState(false);
    const [offerNiche, setOfferNiche] = useState('');
    const [offerContext, setOfferContext] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open) return undefined;
        setKeyword('');
        setLocation('');
        setCustomName('');
        setNameTouched(false);
        setOfferNiche('');
        setOfferContext('');
        setError('');

        const onKeyDown = (event) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    if (!mounted) return null;

    const suggestedName = [keyword.trim(), location.trim()].filter(Boolean).join(' · ');
    const finalName = nameTouched ? customName.trim() : suggestedName || customName.trim();

    const mapsSearchQuery = [keyword.trim(), location.trim()].filter(Boolean).join(' ');
    const mapsUrl = mapsSearchQuery
        ? `https://www.google.com/maps/search/${encodeURIComponent(mapsSearchQuery)}`
        : 'https://www.google.com/maps';

    const handleSubmit = async (openMapsAfter) => {
        if (!finalName) {
            setError(t.newDbModal.errRequired);
            return;
        }
        setError('');
        setSubmitting(true);

        // Open tab synchronously inside click gesture so browser popup blockers never block it
        const mapsTab = openMapsAfter ? window.open('about:blank', '_blank') : null;
        if (mapsTab) {
            try {
                mapsTab.opener = null;
            } catch {
                // Cross-browser safe guard
            }
        }

        const stayOnDiscover =
            !openMapsAfter &&
            (typeof onCreated === 'function' || window.location.pathname.startsWith('/discover'));

        try {
            const { data } = await axios.post('/campaigns', {
                name: finalName,
                keyword: keyword.trim() || null,
                location: location.trim() || null,
                offer_niche: offerNiche.trim() || null,
                offer_context: offerContext.trim() || null,
                open_in_dashboard: !stayOnDiscover,
            });

            if (data?.campaign) {
                await notifyExtensionSelectCampaign(data.campaign);
                window.dispatchEvent(
                    new CustomEvent('toufuleads:campaign-created', { detail: data.campaign }),
                );
                if (typeof onCreated === 'function') {
                    onCreated(data.campaign);
                }
            }

            if (mapsTab && !mapsTab.closed) {
                mapsTab.location.href = mapsUrl;
            }

            setSubmitting(false);
            onClose();

            if (stayOnDiscover) {
                router.reload({
                    only: ['campaigns', 'workspace'],
                    preserveState: true,
                    preserveScroll: true,
                });
                return;
            }

            if (data?.redirect_url) {
                router.visit(data.redirect_url);
            } else {
                router.reload();
            }
        } catch (err) {
            if (mapsTab && !mapsTab.closed) {
                mapsTab.close();
            }
            setSubmitting(false);
            const validationErr = err?.response?.data?.errors?.name?.[0];
            setError(validationErr || err?.response?.data?.message || t.newDbModal.errCreate);
        }
    };

    return (
        <div
            className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
                closing ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
        >
            <div
                className={`fixed inset-0 bg-zinc-950/20 dark:bg-black/60 backdrop-blur-[2px] ${
                    closing ? 'animate-backdrop-out' : 'animate-backdrop-in'
                }`}
                onClick={onClose}
            />

            <div
                className={`relative z-10 max-h-[90vh] w-full max-w-[420px] overflow-y-auto rounded-[30px] border border-black/[0.06] bg-white p-6 sm:p-7 shadow-[0_30px_90px_rgba(0,0,0,0.14)] dark:border-white/[0.1] dark:bg-[#18191C] dark:shadow-[0_30px_90px_rgba(0,0,0,0.65)] will-change-transform ${
                    closing ? 'animate-modal-out' : 'animate-modal-in'
                }`}
            >
                <div className="flex items-center justify-between gap-3">
                    <h2 className="font-serif text-[26px] leading-tight tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2]">
                        {t.newDbModal.title}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t.common.close}
                        className="rounded-full p-1.5 text-[#8D8D8D] hover:bg-[#F4F5F4] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:bg-white/[0.07] dark:hover:text-[#F4F4F2] transition-colors cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        handleSubmit(!isMobileDevice);
                    }}
                    className="mt-5 space-y-3.5"
                >
                    <div>
                        <label
                            htmlFor="db-keyword"
                            className="mb-1 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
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
                            className="mb-1 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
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
                            className="mb-1 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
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

                    <div className="space-y-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
                        <label
                            htmlFor="db-offer-niche"
                            className="block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                        >
                            {t.newDbModal.offerNicheLabel}
                        </label>
                        <input
                            id="db-offer-niche"
                            type="text"
                            value={offerNiche}
                            onChange={(e) => setOfferNiche(e.target.value)}
                            placeholder={
                                isId
                                    ? 'cth. Jasa Web, Endorse Kreator, Riset Dosen...'
                                    : 'e.g. Web Design, Creator Collab, B2B Services...'
                            }
                            className={inputClasses}
                        />
                        <input
                            type="text"
                            value={offerContext}
                            onChange={(e) => setOfferContext(e.target.value)}
                            placeholder={t.newDbModal.offerContextPlaceholder}
                            className={inputClasses}
                        />
                    </div>

                    {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

                    <div className="pt-2 space-y-2">
                        {isMobileDevice ? (
                            <>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#191919] px-5 text-xs font-medium text-white shadow-[0_10px_24px_rgba(0,0,0,0.14)] transition-all hover:bg-[#262626] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:opacity-50 cursor-pointer"
                                >
                                    <span>
                                        {submitting ? t.common.creating : t.newDbModal.submitMobile}
                                    </span>
                                </button>
                                <p className="flex items-start gap-2 rounded-2xl border border-black/[0.06] bg-[#FAFAFA] px-3 py-2 text-[11px] leading-relaxed text-[#6B6B66] dark:border-white/[0.08] dark:bg-[#111214] dark:text-[#A1A1AA]">
                                    <Laptop className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8D8D8D]" />
                                    <span>{t.newDbModal.mobileHint}</span>
                                </p>
                            </>
                        ) : (
                            <>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#191919] px-5 text-xs font-medium text-white shadow-[0_10px_24px_rgba(0,0,0,0.14)] transition-all hover:bg-[#262626] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:opacity-50 cursor-pointer"
                                >
                                    <span>
                                        {submitting ? t.common.creating : t.newDbModal.submitOpenMaps}
                                    </span>
                                    <ExternalLink className="h-3.5 w-3.5 text-zinc-300 dark:text-zinc-500" />
                                </button>

                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => handleSubmit(false)}
                                    className="flex h-9 w-full items-center justify-center rounded-full text-xs text-[#6B6B66] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] disabled:opacity-50 transition-colors cursor-pointer"
                                >
                                    {t.newDbModal.submitEmpty}
                                </button>
                            </>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
}
