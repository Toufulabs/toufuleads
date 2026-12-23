import { useEffect, useMemo, useRef, useState } from 'react';
import { usePage } from '@inertiajs/react';
import axios from 'axios';
import { Check, Download, FileSpreadsheet, FileText, Braces, Table2, X } from 'lucide-react';
import useAnimatedPresence from '../hooks/useAnimatedPresence';
import { useLocale } from '../i18n/LocaleContext';

const FORMAT_OPTIONS = [
    { value: 'pdf', label: 'PDF', badge: 'Table & Links', icon: FileText },
    { value: 'xlsx', label: 'Excel', badge: '.xlsx', icon: FileSpreadsheet },
    { value: 'csv', label: 'CSV', badge: '.csv', icon: Table2 },
    { value: 'json', label: 'JSON', badge: '.json', icon: Braces },
];

const STAGE_OPTIONS = ['all', 'cold', 'warm', 'hot'];

export default function ExportModal({ open, onClose, initialFilters = {} }) {
    const { workspace } = usePage().props;
    const { locale, t } = useLocale();
    const { mounted, closing } = useAnimatedPresence(open, 180);
    const campaigns = workspace?.campaigns || [];
    const totalCount = workspace?.totalCount ?? 0;

    const [selectedCampaignIds, setSelectedCampaignIds] = useState([]);
    const [format, setFormat] = useState('pdf');
    const [stage, setStage] = useState('all');
    const [waFilterMode, setWaFilterMode] = useState('all'); // 'all' | 'ready' | 'missing'
    const [previewCount, setPreviewCount] = useState(null);
    const [loadingCount, setLoadingCount] = useState(false);
    const closeTimerRef = useRef(null);

    useEffect(() => {
        return () => {
            if (closeTimerRef.current) {
                clearTimeout(closeTimerRef.current);
            }
        };
    }, []);

    useEffect(() => {
        if (!open) return;

        setSelectedCampaignIds(
            initialFilters.campaign_id ? [Number(initialFilters.campaign_id)] : [],
        );
        setStage(
            ['cold', 'warm', 'hot'].includes(initialFilters.status)
                ? initialFilters.status
                : 'all',
        );
        if (initialFilters.wa_only || initialFilters.wa_filter === 'ready') {
            setWaFilterMode('ready');
        } else if (initialFilters.wa_filter === 'missing') {
            setWaFilterMode('missing');
        } else {
            setWaFilterMode('all');
        }
    }, [open, initialFilters.campaign_id, initialFilters.status, initialFilters.wa_filter, initialFilters.wa_only]);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    const waOnly = waFilterMode === 'ready';

    const queryParams = useMemo(() => {
        const params = new URLSearchParams();
        if (selectedCampaignIds.length > 0) {
            params.set('campaign_ids', selectedCampaignIds.join(','));
        }
        if (stage !== 'all') {
            params.set('status', stage);
        }
        if (waFilterMode !== 'all') {
            params.set('wa_filter', waFilterMode);
        }
        if (initialFilters.website_filter && initialFilters.website_filter !== 'all') {
            params.set('website_filter', initialFilters.website_filter);
        }
        if (initialFilters.follow_up) {
            params.set('follow_up', '1');
        }
        if (initialFilters.search) {
            params.set('search', initialFilters.search);
        }
        if (initialFilters.sort && initialFilters.sort !== 'newest') {
            params.set('sort', initialFilters.sort);
        }
        return params;
    }, [
        selectedCampaignIds,
        stage,
        waFilterMode,
        initialFilters.website_filter,
        initialFilters.follow_up,
        initialFilters.search,
        initialFilters.sort,
    ]);

    useEffect(() => {
        if (!open) return;

        let cancelled = false;
        setLoadingCount(true);

        axios
            .get(`/dashboard/export/preview?${queryParams.toString()}`)
            .then((res) => {
                if (!cancelled) {
                    setPreviewCount(typeof res.data?.count === 'number' ? res.data.count : null);
                }
            })
            .catch(() => {
                if (!cancelled) setPreviewCount(null);
            })
            .finally(() => {
                if (!cancelled) setLoadingCount(false);
            });

        return () => {
            cancelled = true;
        };
    }, [open, queryParams]);

    const downloadUrl = useMemo(() => {
        const params = new URLSearchParams(queryParams.toString());
        params.set('format', format);
        params.set('locale', locale);
        return `/dashboard/export?${params.toString()}`;
    }, [queryParams, format, locale]);

    const toggleCampaign = (id) => {
        setSelectedCampaignIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
        );
    };

    if (!mounted) return null;

    const activeFormatMeta =
        FORMAT_OPTIONS.find((item) => item.value === format) || FORMAT_OPTIONS[0];

    const stageLabels = {
        all: t.dashboard.filterWaAll,
        cold: t.common.cold,
        warm: t.common.warm,
        hot: t.common.hot,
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
                className={`relative z-10 max-h-[90vh] w-full max-w-[480px] overflow-y-auto rounded-[28px] border border-black/[0.06] bg-white p-6 sm:p-7 shadow-[0_30px_90px_rgba(0,0,0,0.14)] dark:border-white/[0.1] dark:bg-[#18191C] dark:shadow-[0_30px_90px_rgba(0,0,0,0.65)] will-change-transform ${
                    closing ? 'animate-modal-out' : 'animate-modal-in'
                }`}
            >
                <div className="flex items-center justify-between">
                    <h2 className="font-serif text-[26px] leading-none text-[#191919] dark:text-[#F4F4F2]">
                        {t.exportModal.title}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t.common.close}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#8D8D8D] hover:bg-[#F5F5F4] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:bg-white/[0.07] dark:hover:text-[#F4F4F2] cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="mt-5 space-y-5">
                    {/* Database Selection */}
                    <div>
                        <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]">
                                {t.exportModal.databaseLabel}
                            </span>
                            {selectedCampaignIds.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setSelectedCampaignIds([])}
                                    className="text-[11px] text-[#8D8D8D] hover:text-[#191919] dark:text-[#71717A] dark:hover:text-[#F4F4F2] cursor-pointer"
                                >
                                    {t.exportModal.allDatabases}
                                </button>
                            )}
                        </div>

                        <div className="wabi-scroll max-h-44 space-y-1 overflow-y-auto rounded-2xl border border-black/[0.06] bg-[#FAFAFA] p-1.5 dark:border-white/[0.08] dark:bg-[#111214]">
                            <button
                                type="button"
                                onClick={() => setSelectedCampaignIds([])}
                                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                                    selectedCampaignIds.length === 0
                                        ? 'bg-white font-medium text-[#191919] shadow-2xs dark:bg-[#1E1F23] dark:text-[#F4F4F2]'
                                        : 'text-[#5B5B5B] hover:bg-white/70 hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F2]'
                                }`}
                            >
                                <span className="flex items-center gap-2.5">
                                    <span
                                        className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                                            selectedCampaignIds.length === 0
                                                ? 'border-[#191919] bg-[#191919] text-white dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#111214]'
                                                : 'border-zinc-300 bg-white dark:border-white/20 dark:bg-transparent'
                                        }`}
                                    >
                                        {selectedCampaignIds.length === 0 && (
                                            <Check className="h-2.5 w-2.5" />
                                        )}
                                    </span>
                                    <span>{t.exportModal.allDatabases}</span>
                                </span>
                                <span className="font-mono text-[11px] text-[#9A9A9A] dark:text-[#71717A]">
                                    {totalCount}
                                </span>
                            </button>

                            {campaigns.map((campaign) => {
                                const checked = selectedCampaignIds.includes(campaign.id);
                                return (
                                    <button
                                        key={campaign.id}
                                        type="button"
                                        onClick={() => toggleCampaign(campaign.id)}
                                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                                            checked
                                                ? 'bg-white font-medium text-[#191919] shadow-2xs dark:bg-[#1E1F23] dark:text-[#F4F4F2]'
                                                : 'text-[#5B5B5B] hover:bg-white/70 hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F2]'
                                        }`}
                                    >
                                        <span className="flex min-w-0 items-center gap-2.5">
                                            <span
                                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                                                    checked
                                                        ? 'border-[#191919] bg-[#191919] text-white dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#111214]'
                                                        : 'border-zinc-300 bg-white dark:border-white/20 dark:bg-transparent'
                                                }`}
                                            >
                                                {checked && <Check className="h-2.5 w-2.5" />}
                                            </span>
                                            <span className="truncate">{campaign.name}</span>
                                        </span>
                                        <span className="shrink-0 font-mono text-[11px] text-[#9A9A9A] dark:text-[#71717A]">
                                            {campaign.leads_count ?? 0}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Format Picker */}
                    <div>
                        <div className="mb-2 text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]">
                            {t.exportModal.formatLabel}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {FORMAT_OPTIONS.map((opt) => {
                                const Icon = opt.icon;
                                const active = format === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => setFormat(opt.value)}
                                        className={`flex flex-col items-start rounded-2xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                                            active
                                                ? 'border-[#191919] bg-[#191919] text-white shadow-[0_8px_20px_rgba(0,0,0,0.12)] dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#111214]'
                                                : 'border-black/[0.08] bg-white text-[#191919] hover:border-black/20 hover:bg-[#FAFAFA] dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:hover:border-white/20 dark:hover:bg-[#1E1F23]'
                                        }`}
                                    >
                                        <Icon
                                            className={`h-3.5 w-3.5 ${
                                                active
                                                    ? 'text-white dark:text-[#111214]'
                                                    : 'text-[#6B6B66] dark:text-[#A1A1AA]'
                                            }`}
                                        />
                                        <span className="mt-2 text-xs font-medium leading-none">
                                            {opt.label}
                                        </span>
                                        <span
                                            className={`mt-1 text-[10px] leading-none ${
                                                active
                                                    ? 'text-white/70 dark:text-[#111214]/70'
                                                    : 'text-[#9A9A9A] dark:text-[#71717A]'
                                            }`}
                                        >
                                            {opt.badge}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Quick Filters */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.05] dark:border-white/[0.08] pt-4">
                        <div className="inline-flex items-center gap-0.5 rounded-full bg-[#F4F5F4] dark:bg-[#111214] p-1">
                            {STAGE_OPTIONS.map((opt) => (
                                <button
                                    key={opt}
                                    type="button"
                                    onClick={() => setStage(opt)}
                                    className={`rounded-full px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                                        stage === opt
                                            ? 'bg-white font-medium text-[#191919] shadow-2xs dark:bg-[#1E1F23] dark:text-[#F4F4F2]'
                                            : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                                    }`}
                                >
                                    {stageLabels[opt]}
                                </button>
                            ))}
                        </div>

                        <button
                            type="button"
                            onClick={() => setWaFilterMode((prev) => (prev === 'ready' ? 'all' : 'ready'))}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] transition-colors cursor-pointer ${
                                waOnly
                                    ? 'border-emerald-200 bg-emerald-50 font-medium text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/50 dark:text-emerald-300'
                                    : 'border-black/[0.08] bg-white text-[#5B5B5B] hover:text-[#191919] dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2]'
                            }`}
                        >
                            <span>{t.dashboard.filterWaReady}</span>
                        </button>
                    </div>
                </div>

                {/* Footer */}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.05] dark:border-white/[0.08] pt-4">
                    <span className="font-mono text-xs text-[#7D7D7D] dark:text-[#A1A1AA]">
                        {loadingCount
                            ? t.exportModal.counting
                            : `${(previewCount ?? 0).toLocaleString()} ${t.exportModal.leadsUnit}`}
                    </span>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="h-10 rounded-full px-4 text-xs text-[#6B6B66] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] cursor-pointer"
                        >
                            {t.common.cancel}
                        </button>

                        <a
                            href={downloadUrl}
                            onClick={(e) => {
                                if (loadingCount || !previewCount) {
                                    e.preventDefault();
                                    return;
                                }
                                closeTimerRef.current = setTimeout(() => onClose(), 250);
                            }}
                            aria-disabled={loadingCount || !previewCount}
                            className={`inline-flex h-10 items-center gap-1.5 rounded-full bg-[#191919] px-5 text-xs font-medium text-white shadow-[0_8px_20px_rgba(0,0,0,0.14)] transition-colors hover:bg-[#262626] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white ${
                                loadingCount || !previewCount ? 'pointer-events-none opacity-40' : ''
                            }`}
                        >
                            <Download className="h-3.5 w-3.5" />
                            <span>
                                {t.exportModal.downloadPrefix} {activeFormatMeta.label}
                            </span>
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
}
