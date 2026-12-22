import { useEffect, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowRight,
    Briefcase,
    ChevronDown,
    ExternalLink,
    Loader2,
    MapPin,
    Plus,
    Search,
    Sparkles,
    TrendingUp,
    Users,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import NewDatabaseModal from '@/Components/NewDatabaseModal';
import { useLocale } from '@/i18n/LocaleContext';

export default function Discover({ campaigns }) {
    const { t } = useLocale();

    const [source, setSource] = useState('auto');
    const [query, setQuery] = useState('');
    const [newModalOpen, setNewModalOpen] = useState(false);
    const [selectedCampaignId, setSelectedCampaignId] = useState(() =>
        campaigns[0]?.id ? String(campaigns[0].id) : '',
    );
    const [finding, setFinding] = useState(false);
    const [activeAiStep, setActiveAiStep] = useState(0);
    const [searchResult, setSearchResult] = useState(null);
    const [errorMessage, setErrorMessage] = useState(null);
    const [savingKey, setSavingKey] = useState(null);
    const [savedPlaceIds, setSavedPlaceIds] = useState([]);

    useEffect(() => {
        if (!finding) {
            setActiveAiStep(0);
            return undefined;
        }

        setActiveAiStep(0);
        const t1 = setTimeout(() => setActiveAiStep(1), 1400);
        const t2 = setTimeout(() => setActiveAiStep(2), 3800);

        return () => {
            clearTimeout(t1);
            clearTimeout(t2);
        };
    }, [finding]);

    const isMaps = source === 'google_maps';

    const mapsUrl =
        query.trim() !== ''
            ? `https://www.google.com/maps/search/${encodeURIComponent(query.trim())}`
            : 'https://www.google.com/maps';

    const placeholder =
        source === 'google_maps'
            ? t.discover.placeholderMaps
            : source === 'web_social'
              ? t.discover.placeholderWeb
              : t.discover.placeholderAuto;

    const primaryDisabled =
        !query.trim() || finding || (isMaps && !selectedCampaignId);
    const isPrimaryBusy = finding && !isMaps;
    const isPrimaryMuted = primaryDisabled && !isPrimaryBusy;

    const openExternalUrl = (url) => {
        if (!url) return;
        const tab = window.open('about:blank', '_blank');
        if (tab) {
            try {
                tab.opener = null;
            } catch {
                // cross-origin guard
            }
            tab.location.href = url;
        } else {
            window.open(url, '_blank', 'noopener,noreferrer');
        }
    };

    const resetTransient = () => {
        setSearchResult(null);
        setErrorMessage(null);
        setSavedPlaceIds([]);
    };

    const handleOpenMaps = () => {
        if (!isMaps || !query.trim()) return;
        openExternalUrl(mapsUrl);
    };

    const handleFindLeads = async () => {
        if (!query.trim()) return;

        setFinding(true);
        setSearchResult(null);
        setErrorMessage(null);
        setSavedPlaceIds([]);

        try {
            const { data } = await axios.post('/discover/search', {
                prompt: query.trim(),
                source,
                campaign_id: selectedCampaignId
                    ? Number(selectedCampaignId)
                    : null,
            });

            setSearchResult(data);
        } catch (error) {
            const response = error.response?.data;
            const firstValidationError = response?.errors
                ? Object.values(response.errors)?.[0]?.[0]
                : null;

            setErrorMessage(
                response?.message ||
                    firstValidationError ||
                    t.discover.searchError,
            );
        } finally {
            setFinding(false);
        }
    };

    const handlePrimaryAction = () => {
        if (isMaps) {
            handleOpenMaps();
        } else {
            handleFindLeads();
        }
    };

    const handleSourceChange = (nextSource) => {
        setSource(nextSource);
        resetTransient();
    };

    const handleQueryChange = (value) => {
        setQuery(value);
        resetTransient();
    };

    const handleSuggestionClick = (suggestion) => {
        setQuery(suggestion.query);
        setSource(suggestion.source);
        resetTransient();
    };

    const handleOpenRedirectMaps = () => {
        if (searchResult?.maps_url) {
            openExternalUrl(searchResult.maps_url);
        }
    };

    const handleSaveItems = async (items) => {
        if (!items || items.length === 0) return;

        if (!selectedCampaignId) {
            setErrorMessage(t.discover.selectDatabaseFirst);
            return;
        }

        const key = items.length > 1 ? '__all__' : items[0].place_id;
        setSavingKey(key);
        setErrorMessage(null);

        try {
            const { data } = await axios.post('/discover/save', {
                campaign_id: Number(selectedCampaignId),
                items,
            });

            const returned = Array.isArray(data?.saved)
                ? data.saved
                : items.map((item) => item.place_id);

            setSavedPlaceIds((prev) =>
                Array.from(new Set([...prev, ...returned])),
            );

            // Refresh the shared sidebar workspace counts and recent databases.
            router.reload({
                only: ['workspace', 'campaigns'],
                preserveScroll: true,
                preserveState: true,
            });
        } catch (error) {
            const response = error.response?.data;
            const firstValidationError = response?.errors
                ? Object.values(response.errors)?.[0]?.[0]
                : null;

            setErrorMessage(
                response?.message || firstValidationError || t.discover.saveError,
            );
        } finally {
            setSavingKey(null);
        }
    };

    const aiItems = searchResult?.items ?? [];

    return (
        <AppLayout>
            <Head title={t.discover.title} />

            <div className="relative min-h-[calc(100vh-4rem)] w-full">
                {/* Animated Mesh / Aurora Background (full viewport, not clipped by content frame) */}
                <div
                    aria-hidden="true"
                    className="aurora-fade pointer-events-none fixed inset-0 z-0 overflow-hidden"
                >
                    <div
                        className="absolute -left-32 -top-32 h-[460px] w-[460px] rounded-full bg-emerald-500/28 blur-[85px]"
                        style={{
                            animation:
                                'aurora-drift-1 7s ease-in-out infinite alternate',
                        }}
                    />
                    <div
                        className="absolute right-[-12%] top-1/4 h-[520px] w-[520px] rounded-full bg-teal-400/22 blur-[85px]"
                        style={{
                            animation:
                                'aurora-drift-2 9s ease-in-out infinite alternate',
                        }}
                    />
                    <div
                        className="absolute bottom-[-18%] left-1/3 h-[560px] w-[560px] rounded-full bg-zinc-500/18 blur-[80px]"
                        style={{
                            animation:
                                'aurora-drift-3 8s ease-in-out infinite alternate',
                        }}
                    />
                    <div
                        className="absolute right-[-6%] top-[-12%] h-[420px] w-[420px] rounded-full bg-zinc-900/10 blur-[75px]"
                        style={{
                            animation:
                                'aurora-drift-4 6s ease-in-out infinite alternate',
                        }}
                    />
                    {/* Extra feather overlays toward pure canvas edges */}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white via-transparent to-white/60 dark:from-[#0F1011] dark:via-transparent dark:to-[#0F1011]/70" />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/70 via-transparent to-white dark:from-[#0F1011]/75 dark:via-transparent dark:to-[#0F1011]" />
                </div>

                {/* Content */}
                <div className="relative z-10 mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-4xl flex-col justify-center pt-16 pb-12 text-center">
                    {/* Hero Title */}
                    <h1 className="mb-6 font-serif text-4xl tracking-tight text-zinc-900 dark:text-[#F4F4F2] md:text-5xl">
                        {t.discover.heading}
                    </h1>

                    {/* Unified Command Bar */}
                    <div className="relative mx-auto w-full">
                        <div className="rounded-3xl border border-black/[0.06] bg-white/90 p-3 text-left shadow-[0_8px_30px_rgb(0,0,0,0.04)] backdrop-blur-md transition-shadow duration-500 ease-out focus-within:shadow-[0_8px_36px_rgb(0,0,0,0.06)] dark:border-white/[0.1] dark:bg-[#161719]/90 dark:shadow-[0_8px_30px_rgba(0,0,0,0.45)]">
                            {/* Main input */}
                            <div className="flex items-start gap-2 px-1">
                                <Search className="mt-2.5 h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
                                <input
                                    type="text"
                                    value={query}
                                    onChange={(e) =>
                                        handleQueryChange(e.target.value)
                                    }
                                    placeholder={placeholder}
                                    className="w-full border-0 bg-transparent px-2 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-0 dark:text-[#F4F4F2] dark:placeholder:text-[#71717A]"
                                />
                            </div>

                            {/* Toolbar */}
                            <div className="flex items-center justify-between gap-2 border-t border-black/[0.05] dark:border-white/[0.08] pt-2">
                                <div className="flex min-w-0 items-center gap-1.5">
                                    <div className="relative inline-flex min-w-0 items-center">
                                        <select
                                            value={source}
                                            onChange={(e) =>
                                                handleSourceChange(e.target.value)
                                            }
                                            aria-label={t.discover.sourceLabel}
                                            className="max-w-[120px] cursor-pointer appearance-none truncate rounded-full border border-black/[0.08] bg-black/[0.03] py-1.5 pl-3 pr-7 text-xs text-zinc-600 focus:outline-none dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#D4D4D8] sm:max-w-[150px]"
                                        >
                                            <option value="auto">
                                                {t.discover.sourceAuto}
                                            </option>
                                            <option value="google_maps">
                                                {t.discover.sourceGoogleMaps}
                                            </option>
                                            <option value="web_social">
                                                {t.discover.sourceWebSocial}
                                            </option>
                                        </select>
                                        <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-zinc-400" />
                                    </div>

                                    <div className="relative inline-flex min-w-0 items-center">
                                        <select
                                            value={selectedCampaignId}
                                            onChange={(e) =>
                                                setSelectedCampaignId(e.target.value)
                                            }
                                            aria-label={t.discover.targetDatabase}
                                            className="max-w-[150px] cursor-pointer appearance-none truncate rounded-full border border-black/[0.08] bg-black/[0.03] py-1.5 pl-3 pr-7 text-xs text-zinc-600 focus:outline-none dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#D4D4D8] sm:max-w-[200px]"
                                        >
                                            <option value="">
                                                {t.discover.selectCampaign}
                                            </option>
                                            {campaigns.map((c) => (
                                                <option key={c.id} value={c.id}>
                                                    {c.name}
                                                </option>
                                            ))}
                                        </select>
                                        <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-zinc-400" />
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setNewModalOpen(true)}
                                        title={t.discover.createNew}
                                        aria-label={t.discover.createNew}
                                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-white p-0 text-zinc-500 transition-colors hover:bg-black/[0.03] hover:text-zinc-900 dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#A1A1AA] dark:hover:bg-white/[0.08] dark:hover:text-[#F4F4F2] cursor-pointer"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                    </button>
                                </div>

                                <button
                                    type="button"
                                    onClick={handlePrimaryAction}
                                    disabled={primaryDisabled}
                                    className={`group inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium transition-all duration-200 ${
                                        isPrimaryMuted
                                            ? 'border-black/[0.06] bg-[#F3F3F1] text-[#A0A0A0] shadow-none dark:border-white/[0.07] dark:bg-[#222428] dark:text-[#63666D] cursor-not-allowed'
                                            : isPrimaryBusy
                                              ? 'border-black/15 bg-gradient-to-b from-[#2A2A2E] to-[#141416] text-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_6px_18px_rgba(0,0,0,0.16)] dark:border-white/20 dark:bg-gradient-to-b dark:from-[#F4F4F2] dark:to-[#E2E2DC] dark:text-[#111214]/85 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_6px_18px_rgba(0,0,0,0.4)] cursor-wait'
                                              : 'border-black/15 bg-gradient-to-b from-[#2A2A2E] to-[#141416] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_6px_18px_rgba(0,0,0,0.16)] hover:-translate-y-[0.5px] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_10px_24px_rgba(0,0,0,0.22)] active:translate-y-0 active:scale-[0.98] dark:border-white/25 dark:bg-gradient-to-b dark:from-[#FFFFFF] dark:to-[#E9E9E4] dark:text-[#111214] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_6px_18px_rgba(0,0,0,0.45)] dark:hover:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_26px_rgba(255,255,255,0.14)] cursor-pointer'
                                    }`}
                                >
                                    {isPrimaryBusy && (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    )}
                                    <span>
                                        {isPrimaryBusy
                                            ? t.discover.findingLeads
                                            : isMaps
                                              ? t.discover.openMaps
                                              : t.discover.findLeads}
                                    </span>
                                    {!finding && (
                                        <ArrowRight
                                            className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                                isPrimaryMuted
                                                    ? 'opacity-65'
                                                    : 'group-hover:translate-x-0.5'
                                            }`}
                                        />
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Quick Suggestion Chips */}
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                        {t.discover.suggestions.map((suggestion) => (
                            <button
                                key={suggestion.label}
                                type="button"
                                onClick={() => handleSuggestionClick(suggestion)}
                                className="rounded-full border border-black/[0.06] bg-white px-3 py-1.5 text-xs text-zinc-500 shadow-[0_2px_8px_rgb(0,0,0,0.03)] transition-colors hover:border-black/10 hover:bg-black/[0.03] hover:text-zinc-900 dark:border-white/[0.09] dark:bg-[#161719] dark:text-[#A1A1AA] dark:hover:border-white/20 dark:hover:bg-[#1E1F23] dark:hover:text-[#F4F4F2] cursor-pointer"
                            >
                                {suggestion.label}
                            </button>
                        ))}
                    </div>

                    {/* AI Working Animation State (ToufuLeads Palette) */}
                    {finding && (
                        <div className="mx-auto mt-6 w-full max-w-4xl text-left animate-popover-in">
                            <div className="overflow-hidden rounded-2xl border border-black/[0.06] bg-white shadow-[0_2px_12px_rgb(0,0,0,0.03)] dark:border-white/[0.08] dark:bg-[#161719] dark:shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
                                <div className="h-[1.5px] w-full overflow-hidden bg-black/[0.04] dark:bg-white/[0.06]">
                                    <div className="animate-ai-scan h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[#191919]/45 to-emerald-500/45 dark:via-white/45 dark:to-emerald-400/60" />
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.05] dark:border-white/[0.08] px-4 py-3.5">
                                    <div className="flex items-center gap-3">
                                        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-[#FAFAFA] text-[#191919] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2]">
                                            <Sparkles className="h-3.5 w-3.5 text-[#191919] dark:text-[#F4F4F2]" />
                                            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-white dark:border-[#161719] bg-emerald-500 animate-pulse" />
                                        </div>
                                        <div>
                                            <p className="text-[13px] font-medium text-[#191919] dark:text-[#F4F4F2]">
                                                {t.discover.aiWorkingTitle}
                                            </p>
                                            <p className="mt-0.5 text-[11.5px] text-[#8D8D8D] dark:text-[#8E8E93] transition-opacity duration-300">
                                                {t.discover.aiSteps?.[activeAiStep]}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2.5">
                                        <div className="flex items-center gap-1">
                                            {(t.discover.aiSteps || []).map((label, idx) => (
                                                <span
                                                    key={label}
                                                    title={label}
                                                    className={`h-[2px] rounded-full transition-all duration-300 ${
                                                        idx === activeAiStep
                                                            ? 'w-5 bg-[#191919] dark:bg-[#F4F4F2]'
                                                            : idx < activeAiStep
                                                              ? 'w-3 bg-[#191919]/40 dark:bg-white/40'
                                                              : 'w-3 bg-black/[0.08] dark:bg-white/[0.1]'
                                                    }`}
                                                />
                                            ))}
                                        </div>
                                        <span className="font-mono text-[11px] text-[#9A9A9A] dark:text-[#71717A]">
                                            0{activeAiStep + 1} / 0{(t.discover.aiSteps || []).length || 3}
                                        </span>
                                    </div>
                                </div>

                                <div className="divide-y divide-black/[0.045] dark:divide-white/[0.06]">
                                    {[0, 1, 2].map((rowIdx) => (
                                        <div
                                            key={rowIdx}
                                            className="flex items-center gap-3 px-4 py-3.5 animate-pulse"
                                            style={{ animationDelay: `${rowIdx * 160}ms` }}
                                        >
                                            <div className="h-9 w-9 shrink-0 rounded-full bg-black/[0.04] dark:bg-white/[0.06]" />
                                            <div className="min-w-0 flex-1 space-y-2">
                                                <div className="flex items-center gap-2">
                                                    <div className="h-3.5 w-44 max-w-[60%] rounded-full bg-black/[0.06] dark:bg-white/[0.08]" />
                                                    <div className="h-3.5 w-14 rounded-full bg-black/[0.035] dark:bg-white/[0.05]" />
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <div className="h-2.5 w-28 rounded-full bg-black/[0.04] dark:bg-white/[0.06]" />
                                                    <div className="h-2.5 w-36 rounded-full bg-black/[0.03] dark:bg-white/[0.045]" />
                                                </div>
                                            </div>
                                            <div className="h-7 w-24 shrink-0 rounded-full bg-black/[0.04] dark:bg-white/[0.06]" />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Error with Settings link */}
                    {errorMessage && (
                        <div className="mx-auto mt-6 w-full max-w-4xl text-left">
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 px-4 py-3.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/45 dark:text-rose-300">
                                <span className="leading-relaxed">{errorMessage}</span>
                                <Link
                                    href="/settings/ai"
                                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-200 bg-white px-3 py-1.5 text-[11px] font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-500/35 dark:bg-[#1A1B1E] dark:text-rose-300 dark:hover:bg-rose-950/60"
                                >
                                    {t.discover.openSettings} →
                                </Link>
                            </div>
                        </div>
                    )}

                    {/* Maps Redirect Card */}
                    {searchResult?.mode === 'maps_redirect' && (
                        <div className="mx-auto mt-6 w-full max-w-4xl text-left">
                            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-black/[0.06] bg-white px-5 py-4 shadow-[0_2px_12px_rgb(0,0,0,0.03)] dark:border-white/[0.08] dark:bg-[#161719]">
                                <div className="flex min-w-0 items-start gap-3">
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/[0.06] bg-black/[0.03] text-emerald-600 dark:border-white/[0.09] dark:bg-white/[0.06] dark:text-emerald-400">
                                        <MapPin className="h-4 w-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium text-zinc-900 dark:text-[#F4F4F2]">
                                            {t.discover.mapsRedirectTitle}
                                        </p>
                                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-[#A1A1AA]">
                                            {t.discover.mapsRedirectDesc}
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={handleOpenRedirectMaps}
                                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#191919] px-4 py-2 text-xs font-medium text-white shadow-[0_6px_18px_rgba(0,0,0,0.14)] transition-all duration-200 hover:scale-[0.985] hover:bg-[#262626] active:scale-[0.97] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white cursor-pointer"
                                >
                                    <span>{t.discover.openMaps}</span>
                                    <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* AI Results */}
                    {searchResult?.mode === 'ai_results' && (
                        <div className="mx-auto mt-6 w-full max-w-4xl text-left">
                            {aiItems.length === 0 ? (
                                <p className="text-center text-xs text-zinc-400 dark:text-zinc-500">
                                    {t.discover.emptyResults}
                                </p>
                            ) : (
                                <div className="rounded-2xl border border-black/[0.06] bg-white shadow-[0_2px_12px_rgb(0,0,0,0.03)] dark:border-white/[0.08] dark:bg-[#161719]">
                                    <div className="flex items-center justify-between gap-3 border-b border-black/[0.05] dark:border-white/[0.08] px-4 py-3">
                                        <div className="flex items-center gap-2">
                                            <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                            <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500">
                                                {t.discover.aiResultsHeading}
                                            </span>
                                            <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                                                {aiItems.length}
                                            </span>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => handleSaveItems(aiItems)}
                                            disabled={savingKey !== null}
                                            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-[11px] font-medium text-zinc-900 shadow-[0_2px_8px_rgb(0,0,0,0.03)] transition-colors hover:bg-black/[0.03] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:bg-white/[0.08] disabled:pointer-events-none disabled:opacity-40 cursor-pointer"
                                        >
                                            {savingKey === '__all__' && (
                                                <Loader2 className="h-3 w-3 animate-spin" />
                                            )}
                                            <span>
                                                {savingKey === '__all__'
                                                    ? t.common.saving
                                                    : t.discover.saveAll}
                                            </span>
                                        </button>
                                    </div>

                                    <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                                        {aiItems.map((item) => {
                                            const meta = item.meta ?? {};
                                            const isSaved = savedPlaceIds.includes(
                                                item.place_id,
                                            );
                                            const isSaving =
                                                savingKey === item.place_id ||
                                                savingKey === '__all__';
                                            const secondary =
                                                item.entity_type === 'creator'
                                                    ? meta.handle
                                                        ? `@${meta.handle}`
                                                        : meta.platform
                                                    : [
                                                          meta.role_or_type,
                                                          meta.company_or_org,
                                                      ]
                                                          .filter(Boolean)
                                                          .join(' · ');

                                            return (
                                                <div
                                                    key={item.place_id}
                                                    className={`flex flex-wrap items-start gap-3 px-4 py-3.5 transition-colors ${
                                                        isSaved
                                                            ? 'bg-emerald-50/40 dark:bg-emerald-950/30'
                                                            : ''
                                                    }`}
                                                >
                                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/[0.06] bg-black/[0.03] text-zinc-500 dark:border-white/[0.09] dark:bg-white/[0.06] dark:text-[#A1A1AA]">
                                                        {item.entity_type ===
                                                        'creator' ? (
                                                            <TrendingUp className="h-4 w-4" />
                                                        ) : (
                                                            <Briefcase className="h-4 w-4" />
                                                        )}
                                                    </div>

                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="min-w-0 max-w-full truncate text-[13px] font-medium text-zinc-900 dark:text-[#F4F4F2]">
                                                                {item.name}
                                                            </span>
                                                            <span className="rounded-full border border-black/[0.08] bg-white px-1.5 py-0.5 text-[10px] text-zinc-600 dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#A1A1AA]">
                                                                {item.entity_type}
                                                            </span>
                                                            {meta.ai_score !==
                                                                null &&
                                                                meta.ai_score !==
                                                                    undefined && (
                                                                    <span className="ml-auto font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                                                                        {
                                                                            meta.ai_score
                                                                        }
                                                                    </span>
                                                                )}
                                                        </div>

                                                        {(secondary ||
                                                            item.phone_wa ||
                                                            meta.email ||
                                                            meta.platform) && (
                                                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-500 dark:text-[#A1A1AA]">
                                                                {secondary && (
                                                                    <span className="font-mono">
                                                                        {secondary}
                                                                    </span>
                                                                )}
                                                                {item.phone_wa && (
                                                                    <span className="font-mono text-emerald-700 dark:text-emerald-400">
                                                                        {
                                                                            item.phone_wa
                                                                        }
                                                                    </span>
                                                                )}
                                                                {meta.email && (
                                                                    <span className="font-mono text-zinc-700 dark:text-zinc-200">
                                                                        {meta.email}
                                                                    </span>
                                                                )}
                                                                {item.entity_type ===
                                                                    'creator' &&
                                                                    meta.platform && (
                                                                        <span className="rounded-full border border-black/[0.06] dark:border-white/[0.1] px-1.5 py-0.5 text-[10px]">
                                                                            {
                                                                                meta.platform
                                                                            }
                                                                        </span>
                                                                    )}
                                                            </div>
                                                        )}

                                                        {meta.ai_reason && (
                                                            <p className="mt-1.5 text-[11px] leading-snug text-zinc-500 dark:text-[#8E8E93]">
                                                                {meta.ai_reason}
                                                            </p>
                                                        )}

                                                        {(meta.source_url || meta.contact_url) && (
                                                            <div className="mt-1 flex flex-wrap items-center gap-3">
                                                                {meta.source_url && (
                                                                    <a
                                                                        href={meta.source_url}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                        className="inline-flex items-center gap-1 text-[10px] text-zinc-400 underline underline-offset-2 transition-colors hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200"
                                                                    >
                                                                        <ExternalLink className="h-2.5 w-2.5" />
                                                                        {t.discover.viewSource}
                                                                    </a>
                                                                )}
                                                                {meta.contact_url &&
                                                                    meta.contact_url !== meta.source_url && (
                                                                        <a
                                                                            href={meta.contact_url}
                                                                            target="_blank"
                                                                            rel="noreferrer"
                                                                            className="inline-flex items-center gap-1 text-[10px] text-emerald-600 underline underline-offset-2 transition-colors hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300"
                                                                        >
                                                                            <ExternalLink className="h-2.5 w-2.5" />
                                                                            Bio / Contact
                                                                        </a>
                                                                    )}
                                                            </div>
                                                        )}
                                                    </div>

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleSaveItems([item])
                                                        }
                                                        disabled={isSaved || isSaving}
                                                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] transition-colors cursor-pointer ${
                                                            isSaved
                                                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-950/50 dark:text-emerald-300'
                                                                : 'border-black/[0.08] bg-white text-zinc-900 hover:bg-black/[0.03] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:bg-white/[0.08]'
                                                        } disabled:pointer-events-none disabled:opacity-60`}
                                                    >
                                                        {isSaving && !isSaved && (
                                                            <Loader2 className="h-3 w-3 animate-spin" />
                                                        )}
                                                        <span>
                                                            {isSaved
                                                                ? t.discover.saved
                                                                : isSaving
                                                                  ? t.common.saving
                                                                  : t.discover
                                                                        .saveToDatabase}
                                                        </span>
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Recent Databases Strip */}
                    <section className="mx-auto mt-12 w-full max-w-4xl">
                        <div className="mb-3 flex items-center justify-between">
                            <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500">
                                {t.discover.recentDatabases}
                            </span>
                            <button
                                type="button"
                                onClick={() => router.get('/campaigns')}
                                className="text-[11px] text-zinc-500 transition-colors hover:text-zinc-900 dark:text-[#8E8E93] dark:hover:text-[#F4F4F2] cursor-pointer"
                            >
                                {t.sidebar.manage} →
                            </button>
                        </div>

                        {campaigns.length === 0 ? (
                            <p className="text-xs text-zinc-400 dark:text-zinc-500">
                                {t.discover.emptyRecent}
                            </p>
                        ) : (
                            <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06] rounded-2xl border border-black/[0.06] bg-white shadow-[0_2px_12px_rgb(0,0,0,0.03)] dark:border-white/[0.08] dark:bg-[#161719]">
                                {campaigns.map((campaign) => (
                                    <button
                                        key={campaign.id}
                                        type="button"
                                        onClick={() =>
                                            router.get('/dashboard', {
                                                campaign_id: campaign.id,
                                            })
                                        }
                                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-black/[0.02] dark:hover:bg-white/[0.04] cursor-pointer"
                                    >
                                        <Users className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
                                        <span className="min-w-0 flex-1 truncate text-[13px] text-zinc-700 dark:text-[#E4E4E7]">
                                            {campaign.name}
                                        </span>
                                        <span className="shrink-0 font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                                            {campaign.leads_count ?? 0}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
            </div>

            <NewDatabaseModal
                open={newModalOpen}
                onClose={() => setNewModalOpen(false)}
            />
        </AppLayout>
    );
}
