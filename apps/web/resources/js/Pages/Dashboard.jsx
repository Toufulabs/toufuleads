import { useEffect, useMemo, useRef, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import {
    Check,
    ChevronLeft,
    ChevronRight,
    Copy,
    Globe,
    MessageCircle,
    Search,
    SkipForward,
    SlidersHorizontal,
    Star,
    Trash2,
    X,
} from 'lucide-react';
import AppLayout from '../Layouts/AppLayout';
import LeadDrawer, { LeadInspectorPanel } from '../Components/LeadDrawer';
import { LiquidGlassLink } from '../Components/LiquidGlassButton';
import StagePill, { STAGE_CONFIG } from '../Components/StagePill';
import WaTemplateManager from '../Components/WaTemplateManager';
import {
    buildWhatsAppUrl,
    formatWaMessage,
    resolveActiveTemplate,
} from '../Components/WhatsAppTemplateHelper';
import { useLocale } from '../i18n/LocaleContext';

const pipelineStages = ['cold', 'warm', 'hot'];

function formatDueBadge(iso, locale = 'id') {
    if (!iso) return null;
    try {
        const dueDate = new Date(iso);
        const isOverdue = dueDate <= new Date();
        const label = dueDate.toLocaleDateString(locale === 'en' ? 'en-US' : 'id-ID', {
            day: 'numeric',
            month: 'short',
        });
        return { label, isOverdue };
    } catch {
        return null;
    }
}

export default function Dashboard({
    leads,
    pipelineLeads = [],
    queueLeads = [],
    campaigns,
    waTemplates = [],
    filters,
}) {
    const { locale, t } = useLocale();
    const [search, setSearch] = useState(filters.search || '');
    const [selectedLeadId, setSelectedLeadId] = useState(null);
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [copiedId, setCopiedId] = useState(null);
    const [selectedIds, setSelectedIds] = useState([]);
    const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
    const [filtersOpen, setFiltersOpen] = useState(false);

    const stageTabs = useMemo(
        () => [
            { value: 'all', label: t.dashboard.filterWaAll },
            { value: 'cold', label: t.common.cold, dot: 'bg-zinc-400' },
            { value: 'warm', label: t.common.warm, dot: 'bg-amber-500' },
            { value: 'hot', label: t.common.hot, dot: 'bg-rose-500' },
        ],
        [t],
    );

    const waFilterOptions = useMemo(
        () => [
            { value: 'all', label: t.dashboard.filterWaAll },
            { value: 'ready', label: t.dashboard.filterWaReady },
            { value: 'missing', label: t.dashboard.filterWaMissing },
        ],
        [t],
    );

    const websiteFilterOptions = useMemo(
        () => [
            { value: 'all', label: t.dashboard.filterWebAny },
            { value: 'real', label: t.dashboard.filterWebReal },
            { value: 'social', label: t.dashboard.filterWebSocial },
            { value: 'none', label: t.dashboard.filterWebNone },
        ],
        [t],
    );

    const sortOptions = useMemo(
        () => [
            { value: 'newest', label: t.dashboard.sortNewest },
            { value: 'rating', label: t.dashboard.sortRating },
            { value: 'reviews', label: t.dashboard.sortReviews },
            { value: 'follow_up', label: t.dashboard.sortFollowUp },
        ],
        [t],
    );

    const defaultTpl = useMemo(
        () => waTemplates.find((tpl) => tpl.is_default) || waTemplates[0] || null,
        [waTemplates],
    );
    const [selectedTemplateId, setSelectedTemplateId] = useState(defaultTpl?.id ?? null);
    const [queueIndex, setQueueIndex] = useState(0);
    const [queueMessage, setQueueMessage] = useState('');

    const filtersMenuRef = useRef(null);
    const stageBtnRefs = useRef([]);
    const [stagePill, setStagePill] = useState({ x: 0, w: 0, ready: false });
    const searchTimeoutRef = useRef(null);

    const view = filters.view || 'list';
    const isPipelineView = view === 'pipeline';
    const isQueueView = view === 'queue';
    const currentWaFilter = filters.wa_filter || (filters.wa_only ? 'ready' : 'all');
    const currentWebsiteFilter =
        filters.website_filter || (filters.no_website ? 'no_real' : 'all');
    const currentSort = filters.sort || 'newest';

    useEffect(() => {
        if (!selectedTemplateId && defaultTpl?.id) {
            setSelectedTemplateId(defaultTpl.id);
        }
    }, [defaultTpl?.id, selectedTemplateId]);

    const activeTemplate = useMemo(
        () => resolveActiveTemplate(waTemplates, selectedTemplateId),
        [waTemplates, selectedTemplateId],
    );

    const activeLeadList = useMemo(() => {
        if (isPipelineView) return pipelineLeads;
        if (isQueueView) return queueLeads;
        return leads.data;
    }, [isPipelineView, isQueueView, pipelineLeads, queueLeads, leads.data]);

    const safeQueueIndex =
        queueLeads.length > 0 ? Math.min(queueIndex, queueLeads.length - 1) : 0;
    const currentQueueLead = isQueueView ? queueLeads[safeQueueIndex] || null : null;

    useEffect(() => {
        if (!currentQueueLead) {
            setQueueMessage('');
            return;
        }
        setQueueMessage(formatWaMessage(currentQueueLead, activeTemplate.body));
    }, [currentQueueLead?.id, activeTemplate.body]);

    const desktopInspectorLead = useMemo(() => {
        if (selectedLeadId) {
            const found = activeLeadList.find((item) => item.id === selectedLeadId);
            if (found) return found;
        }
        return !isPipelineView && !isQueueView && activeLeadList.length > 0
            ? activeLeadList[0]
            : null;
    }, [activeLeadList, selectedLeadId, isPipelineView, isQueueView]);

    const inspectorIndex = useMemo(() => {
        if (!desktopInspectorLead) return -1;
        return activeLeadList.findIndex((item) => item.id === desktopInspectorLead.id);
    }, [activeLeadList, desktopInspectorLead]);

    const drawerLead = useMemo(() => {
        if (!mobileDrawerOpen || !selectedLeadId) return null;
        return activeLeadList.find((item) => item.id === selectedLeadId) || null;
    }, [mobileDrawerOpen, selectedLeadId, activeLeadList]);

    const drawerIndex = useMemo(() => {
        if (!drawerLead) return -1;
        return activeLeadList.findIndex((item) => item.id === drawerLead.id);
    }, [activeLeadList, drawerLead]);

    const visibleIds = useMemo(() => leads.data.map((item) => item.id), [leads.data]);
    const allVisibleSelected =
        visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

    const workspaceHeading = useMemo(() => {
        if (filters.campaign_id) {
            const match = campaigns.find((c) => String(c.id) === String(filters.campaign_id));
            if (match) return match.name;
        }
        if (isQueueView) return t.dashboard.headings.queue;
        if (filters.follow_up) return t.dashboard.headings.followUp;
        if (currentWaFilter === 'ready') return t.dashboard.headings.waReady;
        return t.dashboard.headings.all;
    }, [filters.campaign_id, filters.follow_up, campaigns, currentWaFilter, isQueueView, t]);

    const activeFilterCount = useMemo(() => {
        let count = 0;
        if (currentWaFilter !== 'all') count += 1;
        if (currentWebsiteFilter !== 'all') count += 1;
        if (filters.follow_up) count += 1;
        if (currentSort !== 'newest') count += 1;
        return count;
    }, [currentWaFilter, currentWebsiteFilter, filters.follow_up, currentSort]);

    const groupedPipeline = useMemo(() => {
        const groups = { cold: [], warm: [], hot: [] };
        pipelineLeads.forEach((item) => {
            const key = groups[item.status] ? item.status : 'cold';
            groups[key].push(item);
        });
        return groups;
    }, [pipelineLeads]);

    useEffect(() => {
        setSelectedIds((prev) => prev.filter((id) => visibleIds.includes(id)));
        setConfirmBulkDelete(false);
    }, [visibleIds]);

    useEffect(() => {
        if (!filtersOpen) return undefined;
        const onOutside = (event) => {
            if (filtersMenuRef.current && !filtersMenuRef.current.contains(event.target)) {
                setFiltersOpen(false);
            }
        };
        document.addEventListener('mousedown', onOutside);
        return () => document.removeEventListener('mousedown', onOutside);
    }, [filtersOpen]);

    useEffect(() => {
        if (isPipelineView || isQueueView) return undefined;
        const measure = () => {
            const idx = stageTabs.findIndex((tab) => tab.value === (filters.status || 'all'));
            const btn = stageBtnRefs.current[idx >= 0 ? idx : 0];
            if (!btn) return;
            setStagePill({
                x: btn.offsetLeft,
                w: btn.offsetWidth,
                ready: true,
            });
        };
        measure();
        window.addEventListener('resize', measure, { passive: true });
        return () => window.removeEventListener('resize', measure);
    }, [filters.status, isPipelineView, isQueueView, locale, stageTabs]);

    const buildQueryParams = (nextFilters) => {
        const params = {};
        if (nextFilters.search) params.search = nextFilters.search;
        if (nextFilters.campaign_id) params.campaign_id = nextFilters.campaign_id;
        if (nextFilters.status && nextFilters.status !== 'all') params.status = nextFilters.status;
        if (nextFilters.wa_filter && nextFilters.wa_filter !== 'all') {
            params.wa_filter = nextFilters.wa_filter;
        }
        if (nextFilters.website_filter && nextFilters.website_filter !== 'all') {
            params.website_filter = nextFilters.website_filter;
        }
        if (nextFilters.follow_up) params.follow_up = 1;
        if (nextFilters.sort && nextFilters.sort !== 'newest') params.sort = nextFilters.sort;
        if (nextFilters.view && nextFilters.view !== 'list') params.view = nextFilters.view;
        return params;
    };

    const applyFilters = (overrides = {}) => {
        const nextFilters = {
            search,
            campaign_id: filters.campaign_id,
            status: filters.status,
            wa_filter: currentWaFilter,
            website_filter: currentWebsiteFilter,
            follow_up: filters.follow_up,
            sort: currentSort,
            view,
            ...overrides,
        };

        if (overrides.view === 'queue') {
            setQueueIndex(0);
        }

        router.get('/dashboard', buildQueryParams(nextFilters), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSearchChange = (value) => {
        setSearch(value);
        if (searchTimeoutRef.current) {
            clearTimeout(searchTimeoutRef.current);
        }
        searchTimeoutRef.current = setTimeout(() => {
            applyFilters({ search: value });
        }, 250);
    };

    const handleStageChange = (leadId, status) => {
        router.patch(
            `/leads/${leadId}`,
            { status },
            { preserveState: true, preserveScroll: true },
        );
    };

    const handleCopyWa = async (e, lead) => {
        e.stopPropagation();
        if (!lead.phone_wa) return;
        try {
            await navigator.clipboard.writeText(lead.phone_wa);
            setCopiedId(lead.id);
            setTimeout(() => setCopiedId(null), 1500);
        } catch {
            // Clipboard permission may be restricted
        }
    };

    const handleToggleAllVisible = () => {
        setConfirmBulkDelete(false);
        if (allVisibleSelected) {
            setSelectedIds([]);
            return;
        }
        setSelectedIds(visibleIds);
    };

    const handleToggleOne = (leadId) => {
        setConfirmBulkDelete(false);
        setSelectedIds((prev) =>
            prev.includes(leadId) ? prev.filter((id) => id !== leadId) : [...prev, leadId],
        );
    };

    const handleCardClick = (leadId) => {
        setSelectedLeadId(leadId);
        if (isPipelineView || window.innerWidth < 1280) {
            setMobileDrawerOpen(true);
        }
    };

    const handleBulkDelete = () => {
        if (selectedIds.length === 0) return;
        if (!confirmBulkDelete) {
            setConfirmBulkDelete(true);
            return;
        }
        router.post(
            '/leads/bulk-destroy',
            { ids: selectedIds },
            {
                preserveState: true,
                preserveScroll: true,
                onSuccess: () => {
                    if (selectedLeadId && selectedIds.includes(selectedLeadId)) {
                        setSelectedLeadId(null);
                        setMobileDrawerOpen(false);
                    }
                    setSelectedIds([]);
                    setConfirmBulkDelete(false);
                },
            },
        );
    };

    const handleQueueSendAndNext = () => {
        if (!currentQueueLead || !currentQueueLead.phone_wa) return;
        window.open(
            buildWhatsAppUrl(currentQueueLead, activeTemplate.body, queueMessage),
            '_blank',
            'noopener,noreferrer',
        );
        router.patch(
            `/leads/${currentQueueLead.id}`,
            { log_contact: true },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setQueueIndex((prev) => (prev + 1 < queueLeads.length ? prev + 1 : prev));
                },
            },
        );
    };

    const exportUrl = useMemo(() => {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (filters.campaign_id) params.set('campaign_id', filters.campaign_id);
        if (filters.status && filters.status !== 'all') params.set('status', filters.status);
        if (currentWaFilter !== 'all') params.set('wa_filter', currentWaFilter);
        if (currentWebsiteFilter !== 'all') params.set('website_filter', currentWebsiteFilter);
        if (filters.follow_up) params.set('follow_up', '1');
        if (currentSort !== 'newest') params.set('sort', currentSort);
        const qs = params.toString();
        return qs ? `/dashboard/export?${qs}` : '/dashboard/export';
    }, [
        search,
        filters.campaign_id,
        filters.status,
        currentWaFilter,
        currentWebsiteFilter,
        filters.follow_up,
        currentSort,
    ]);

    const previewLead =
        desktopInspectorLead ||
        currentQueueLead ||
        activeLeadList[0] || {
            name: 'Kopi Kenangan',
            category: 'Coffee Shop',
            address: 'Jakarta Selatan',
        };

    return (
        <AppLayout>
            <Head title={workspaceHeading} />

            {/* Clean Header Row */}
            <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                <h1 className="font-serif font-normal text-3xl sm:text-[36px] leading-[1.08] tracking-[-0.02em] text-[#191919]">
                    {workspaceHeading}
                </h1>

                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                    <div className="inline-flex items-center rounded-full border border-black/[0.06] bg-white/80 p-1 backdrop-blur-sm">
                        <button
                            type="button"
                            onClick={() => applyFilters({ view: 'list' })}
                            className={`rounded-full px-3 py-1 text-xs transition-all cursor-pointer ${
                                !isPipelineView && !isQueueView
                                    ? 'bg-white font-medium text-[#191919] shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                                    : 'text-[#8D8D8D] hover:text-[#191919]'
                            }`}
                        >
                            {t.dashboard.views.feed}
                        </button>
                        <button
                            type="button"
                            onClick={() => applyFilters({ view: 'pipeline' })}
                            className={`rounded-full px-3 py-1 text-xs transition-all cursor-pointer ${
                                isPipelineView
                                    ? 'bg-white font-medium text-[#191919] shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                                    : 'text-[#8D8D8D] hover:text-[#191919]'
                            }`}
                        >
                            {t.dashboard.views.pipeline}
                        </button>
                        <button
                            type="button"
                            onClick={() => applyFilters({ view: 'queue' })}
                            className={`rounded-full px-3 py-1 text-xs transition-all cursor-pointer ${
                                isQueueView
                                    ? 'bg-white font-medium text-[#191919] shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                                    : 'text-[#8D8D8D] hover:text-[#191919]'
                            }`}
                        >
                            {t.dashboard.views.queue}
                        </button>
                    </div>

                    <WaTemplateManager
                        waTemplates={waTemplates}
                        selectedTemplateId={selectedTemplateId}
                        onSelectTemplate={setSelectedTemplateId}
                        previewLead={previewLead}
                    />

                    <LiquidGlassLink href={exportUrl} external size="compact">
                        <span>{t.dashboard.exportCsv}</span>
                    </LiquidGlassLink>
                </div>
            </header>

            {/* Single Search & Filters Bar */}
            <div className="relative z-10 mt-5 flex flex-wrap items-center gap-2 rounded-[24px] sm:rounded-full border border-black/[0.07] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.035)]">
                <div className="relative flex-1 basis-full sm:basis-auto sm:min-w-[180px]">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9A9A9A]" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => handleSearchChange(e.target.value)}
                        placeholder={t.dashboard.searchPlaceholder}
                        className="w-full rounded-full bg-transparent pl-9 pr-8 py-1.5 text-xs sm:text-[13px] text-[#191919] placeholder:text-[#9A9A9A] focus:outline-none"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => handleSearchChange('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9A9A9A] hover:text-[#191919] cursor-pointer"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>

                {!isPipelineView && !isQueueView && (
                    <>
                        <span className="hidden sm:block h-4 w-px bg-black/[0.07]" />
                        <div className="relative inline-flex items-center gap-0.5">
                            {stagePill.ready && (
                                <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-full bg-[#F3F4F3] transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    style={{
                                        width: `${stagePill.w}px`,
                                        transform: `translate3d(${stagePill.x}px, 0, 0)`,
                                    }}
                                />
                            )}
                            {stageTabs.map((tab, idx) => {
                                const active = (filters.status || 'all') === tab.value;
                                return (
                                    <button
                                        key={tab.value}
                                        ref={(el) => {
                                            stageBtnRefs.current[idx] = el;
                                        }}
                                        type="button"
                                        onClick={() => applyFilters({ status: tab.value })}
                                        className={`relative z-10 inline-flex items-center rounded-full px-2.5 sm:px-3 py-1 text-xs transition-colors cursor-pointer ${
                                            active
                                                ? 'font-medium text-[#191919]'
                                                : 'text-[#8D8D8D] hover:text-[#191919]'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </>
                )}

                <div ref={filtersMenuRef} className="relative ml-auto">
                    <button
                        type="button"
                        onClick={() => setFiltersOpen((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-all cursor-pointer ${
                            activeFilterCount > 0 || filtersOpen
                                ? 'bg-[#F3F4F3] font-medium text-[#191919]'
                                : 'text-[#6B6B66] hover:bg-[#F7F7F6] hover:text-[#191919]'
                        }`}
                    >
                        <SlidersHorizontal className="h-3 w-3 opacity-75" />
                        <span>{t.dashboard.filtersBtn}</span>
                        {activeFilterCount > 0 && (
                            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#191919] px-1 font-mono text-[10px] text-white">
                                {activeFilterCount}
                            </span>
                        )}
                    </button>

                    {filtersOpen && (
                        <div className="absolute right-0 z-50 mt-2.5 w-[min(18rem,calc(100vw-2rem))] rounded-[24px] border border-black/[0.08] bg-white p-4 shadow-[0_24px_60px_rgba(0,0,0,0.14)] space-y-4">
                            <div>
                                <div className="mb-1.5 text-[11px] text-[#8D8D8D]">
                                    {t.dashboard.filterWaLabel}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {waFilterOptions.map((opt) => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => applyFilters({ wa_filter: opt.value })}
                                            className={`rounded-full px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                                                currentWaFilter === opt.value
                                                    ? 'bg-[#191919] text-white font-medium'
                                                    : 'bg-[#F4F5F4] text-[#5B5B5B] hover:text-[#191919]'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <div className="mb-1.5 text-[11px] text-[#8D8D8D]">
                                    {t.dashboard.filterWebLabel}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {websiteFilterOptions.map((opt) => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() =>
                                                applyFilters({ website_filter: opt.value })
                                            }
                                            className={`rounded-full px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                                                currentWebsiteFilter === opt.value
                                                    ? 'bg-[#191919] text-white font-medium'
                                                    : 'bg-[#F4F5F4] text-[#5B5B5B] hover:text-[#191919]'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <div className="mb-1.5 text-[11px] text-[#8D8D8D]">
                                    {t.dashboard.sortLabel}
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                    {sortOptions.map((opt) => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => applyFilters({ sort: opt.value })}
                                            className={`rounded-xl px-2.5 py-1.5 text-left text-[11px] transition-colors cursor-pointer ${
                                                currentSort === opt.value
                                                    ? 'bg-[#191919] text-white font-medium'
                                                    : 'bg-[#F4F5F4] text-[#5B5B5B] hover:text-[#191919]'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {activeFilterCount > 0 && (
                                <div className="border-t border-black/[0.06] pt-2.5 flex justify-end">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setFiltersOpen(false);
                                            applyFilters({
                                                wa_filter: 'all',
                                                website_filter: 'all',
                                                follow_up: false,
                                                sort: 'newest',
                                            });
                                        }}
                                        className="text-[11px] text-[#7D7D7D] hover:text-[#191919] cursor-pointer"
                                    >
                                        {t.common.reset}
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Workspace Content */}
            {isQueueView ? (
                <section className="mx-auto mt-6 max-w-xl">
                    <div className="rounded-[24px] sm:rounded-[28px] border border-black/[0.05] bg-white p-5 sm:p-8 shadow-[0_24px_70px_rgba(0,0,0,0.06)]">
                        {!currentQueueLead ? (
                            <div className="py-14 text-center text-xs text-[#8D8D8D]">
                                {t.dashboard.emptyQueue}
                            </div>
                        ) : (
                            <>
                                <div className="flex items-center justify-between gap-3">
                                    <span className="font-mono text-xs text-[#9A9A9A]">
                                        {safeQueueIndex + 1} / {queueLeads.length}
                                    </span>

                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            disabled={safeQueueIndex <= 0}
                                            onClick={() =>
                                                setQueueIndex((prev) => Math.max(prev - 1, 0))
                                            }
                                            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#5B5B5B] hover:bg-[#F4F5F4] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                                        >
                                            <ChevronLeft className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            disabled={safeQueueIndex >= queueLeads.length - 1}
                                            onClick={() =>
                                                setQueueIndex((prev) =>
                                                    Math.min(prev + 1, queueLeads.length - 1),
                                                )
                                            }
                                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-[#5B5B5B] hover:bg-[#F4F5F4] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                                        >
                                            <span>{t.dashboard.skip}</span>
                                            <SkipForward className="h-3 w-3" />
                                        </button>
                                    </div>
                                </div>

                                <div className="mt-4 flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h2 className="font-serif text-[24px] sm:text-[28px] leading-[1.1] text-[#191919]">
                                            {currentQueueLead.name}
                                        </h2>
                                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#7D7D7D]">
                                            <span className="font-mono text-emerald-700">
                                                {currentQueueLead.phone_wa}
                                            </span>
                                            {currentQueueLead.category && (
                                                <span>· {currentQueueLead.category}</span>
                                            )}
                                            {currentQueueLead.rating !== null &&
                                                currentQueueLead.rating !== undefined && (
                                                    <span>
                                                        · ★{' '}
                                                        {Number(currentQueueLead.rating).toFixed(1)}
                                                    </span>
                                                )}
                                        </div>
                                        {currentQueueLead.address && (
                                            <p className="mt-1 text-xs text-[#9A9A9A]">
                                                {currentQueueLead.address}
                                            </p>
                                        )}
                                    </div>

                                    <StagePill
                                        value={currentQueueLead.status}
                                        onChange={(status) =>
                                            handleStageChange(currentQueueLead.id, status)
                                        }
                                    />
                                </div>

                                <div className="mt-5 space-y-2.5">
                                    {waTemplates.length > 0 && (
                                        <div className="flex flex-wrap gap-1">
                                            {waTemplates.map((tpl) => {
                                                const active = activeTemplate.id === tpl.id;
                                                return (
                                                    <button
                                                        key={tpl.id}
                                                        type="button"
                                                        onClick={() =>
                                                            setSelectedTemplateId(tpl.id)
                                                        }
                                                        className={`rounded-full px-3 py-1 text-[11px] transition-colors cursor-pointer ${
                                                            active
                                                                ? 'bg-[#F2F3F2] font-medium text-[#191919]'
                                                                : 'text-[#8D8D8D] hover:text-[#191919]'
                                                        }`}
                                                    >
                                                        {tpl.name}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}

                                    <textarea
                                        rows={4}
                                        value={queueMessage}
                                        onChange={(e) => setQueueMessage(e.target.value)}
                                        className="w-full rounded-2xl border border-black/[0.07] bg-[#FBFBFB] px-4 py-3 text-sm leading-relaxed text-[#191919] focus:border-black/20 focus:bg-white focus:outline-none"
                                    />
                                </div>

                                <div className="mt-5">
                                    <button
                                        type="button"
                                        onClick={handleQueueSendAndNext}
                                        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#191919] px-6 text-sm font-medium text-white shadow-[0_10px_24px_rgba(0,0,0,0.15)] transition-all hover:bg-[#262626] active:scale-[0.985] cursor-pointer"
                                    >
                                        <MessageCircle className="h-4 w-4 text-emerald-400" />
                                        <span>
                                            {safeQueueIndex + 1 < queueLeads.length
                                                ? t.dashboard.sendWaAndNext
                                                : t.dashboard.sendWa}
                                        </span>
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </section>
            ) : isPipelineView ? (
                <section className="mt-5 grid gap-5 lg:grid-cols-3">
                    {pipelineStages.map((stageKey) => {
                        const cfg = STAGE_CONFIG[stageKey];
                        const items = groupedPipeline[stageKey] || [];
                        return (
                            <div
                                key={stageKey}
                                className="min-w-0 rounded-[24px] sm:rounded-[28px] border border-black/[0.05] bg-white/90 p-4 shadow-[0_18px_50px_rgba(0,0,0,0.04)]"
                            >
                                <div className="mb-3 flex items-center justify-between px-1">
                                    <div className="flex items-center gap-2">
                                        <span className={`h-2 w-2 rounded-full ${cfg.dotClass}`} />
                                        <span className="font-serif text-lg text-[#191919]">
                                            {cfg.label}
                                        </span>
                                    </div>
                                    <span className="font-mono text-xs text-[#9A9A9A]">
                                        {items.length}
                                    </span>
                                </div>

                                {items.length === 0 ? (
                                    <div className="py-12 text-center text-xs text-[#A0A0A0]">
                                        {t.dashboard.emptyColumn}
                                    </div>
                                ) : (
                                    <div className="divide-y divide-black/[0.045]">
                                        {items.map((lead) => (
                                            <div
                                                key={lead.id}
                                                onClick={() => handleCardClick(lead.id)}
                                                className="py-3 first:pt-1 last:pb-1 cursor-pointer hover:opacity-80 transition-opacity"
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="truncate text-sm font-medium text-[#191919]">
                                                        {lead.name}
                                                    </span>
                                                    {lead.rating !== null &&
                                                        lead.rating !== undefined && (
                                                            <span className="shrink-0 text-[11px] text-[#7D7D7D]">
                                                                ★ {Number(lead.rating).toFixed(1)}
                                                            </span>
                                                        )}
                                                </div>

                                                <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                                                    <span className="font-mono text-emerald-700">
                                                        {lead.phone_wa || ''}
                                                    </span>
                                                    <div
                                                        className="flex items-center gap-2"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <StagePill
                                                            value={lead.status}
                                                            onChange={(status) =>
                                                                handleStageChange(lead.id, status)
                                                            }
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </section>
            ) : (
                <section className="mt-5 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
                    {/* Flat Hairline Rows Sheet */}
                    <div className="min-w-0 rounded-[24px] sm:rounded-[28px] border border-black/[0.06] bg-white px-3 py-2 sm:px-6 shadow-[0_12px_40px_rgba(0,0,0,0.035)]">
                        {selectedIds.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.05] py-3">
                                <button
                                    type="button"
                                    onClick={handleToggleAllVisible}
                                    className="text-xs text-[#6B6B66] hover:text-[#191919] cursor-pointer"
                                >
                                    {allVisibleSelected
                                        ? t.dashboard.deselectPage
                                        : t.dashboard.selectPage}
                                </button>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handleBulkDelete}
                                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                            confirmBulkDelete
                                                ? 'bg-rose-600 text-white'
                                                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                                        }`}
                                    >
                                        <Trash2 className="h-3 w-3" />
                                        <span>
                                            {confirmBulkDelete
                                                ? `${t.common.confirm} (${selectedIds.length})`
                                                : `${t.common.delete} (${selectedIds.length})`}
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedIds([]);
                                            setConfirmBulkDelete(false);
                                        }}
                                        className="text-xs text-[#8D8D8D] hover:text-[#191919] cursor-pointer"
                                    >
                                        {t.common.clear}
                                    </button>
                                </div>
                            </div>
                        )}

                        {leads.data.length === 0 ? (
                            <div className="py-20 text-center text-xs text-[#8D8D8D]">
                                {t.dashboard.emptyContacts}
                            </div>
                        ) : (
                            <div className="divide-y divide-black/[0.045]">
                                {leads.data.map((lead) => {
                                    const isInspected = desktopInspectorLead?.id === lead.id;
                                    const isChecked = selectedIds.includes(lead.id);
                                    const dueBadge = formatDueBadge(
                                        lead.next_follow_up_at,
                                        locale,
                                    );
                                    return (
                                        <div
                                            key={lead.id}
                                            onClick={() => handleCardClick(lead.id)}
                                            className={`group -mx-1.5 sm:-mx-3 flex min-w-0 items-center justify-between gap-2 sm:gap-3 rounded-2xl px-2 sm:px-3 py-3 transition-colors cursor-pointer ${
                                                isInspected
                                                    ? 'bg-zinc-50'
                                                    : 'hover:bg-zinc-50/70'
                                            }`}
                                        >
                                            <div className="flex min-w-0 flex-1 items-start gap-2 sm:gap-3">
                                                <button
                                                    type="button"
                                                    aria-label={`Select ${lead.name}`}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleToggleOne(lead.id);
                                                    }}
                                                    className={`mt-1 h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-all cursor-pointer ${
                                                        isChecked
                                                            ? 'flex border-[#191919] bg-[#191919] text-white opacity-100'
                                                            : selectedIds.length > 0
                                                              ? 'flex border-zinc-300 bg-white opacity-100'
                                                              : 'hidden sm:flex border-zinc-300 bg-white opacity-0 group-hover:opacity-100'
                                                    }`}
                                                >
                                                    {isChecked && <Check className="h-2.5 w-2.5" />}
                                                </button>

                                                <div className="min-w-0 flex-1">
                                                    <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                                                        <span className="min-w-0 max-w-full truncate text-[14.5px] font-medium text-[#191919]">
                                                            {lead.name}
                                                        </span>
                                                        {lead.website_type === 'real' &&
                                                            lead.website && (
                                                                <a
                                                                    href={lead.website}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    onClick={(e) =>
                                                                        e.stopPropagation()
                                                                    }
                                                                    title={lead.website}
                                                                    className="text-[#9A9A9A] hover:text-[#191919]"
                                                                >
                                                                    <Globe className="h-3 w-3" />
                                                                </a>
                                                            )}
                                                        {lead.website_type === 'social' && (
                                                            <span className="text-[11px] text-[#8D8D8D]">
                                                                · {t.dashboard.socialTag}
                                                            </span>
                                                        )}
                                                        {dueBadge && (
                                                            <span
                                                                className={`text-[11px] ${
                                                                    dueBadge.isOverdue
                                                                        ? 'text-amber-700 font-medium'
                                                                        : 'text-[#8D8D8D]'
                                                                }`}
                                                            >
                                                                · {dueBadge.label}
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-[#8D8D8D]">
                                                        {lead.phone_wa && (
                                                            <span className="font-mono text-emerald-700">
                                                                {lead.phone_wa}
                                                            </span>
                                                        )}
                                                        {lead.rating !== null &&
                                                            lead.rating !== undefined && (
                                                                <span className="inline-flex items-center gap-1 text-[#5B5B5B]">
                                                                    <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                                                                    {Number(lead.rating).toFixed(1)}
                                                                    <span className="text-[#A0A0A0]">
                                                                        ({lead.reviews_count ?? 0})
                                                                    </span>
                                                                </span>
                                                            )}
                                                        {lead.category && (
                                                            <span className="min-w-0 max-w-full truncate">
                                                                {lead.category}
                                                            </span>
                                                        )}
                                                        {lead.address && (
                                                            <span className="min-w-0 max-w-full sm:max-w-[240px] truncate">
                                                                {lead.address}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div
                                                className="flex shrink-0 items-center gap-1.5"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                {lead.phone_wa && (
                                                    <div className="hidden sm:inline-flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => handleCopyWa(e, lead)}
                                                            title={t.common.copy}
                                                            className="rounded-full p-1.5 text-[#8D8D8D] hover:bg-white hover:text-[#191919] cursor-pointer"
                                                        >
                                                            {copiedId === lead.id ? (
                                                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                            ) : (
                                                                <Copy className="h-3.5 w-3.5" />
                                                            )}
                                                        </button>
                                                        <a
                                                            href={buildWhatsAppUrl(
                                                                lead,
                                                                activeTemplate.body,
                                                            )}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            title="WhatsApp"
                                                            className="rounded-full p-1.5 text-emerald-600 hover:bg-white"
                                                        >
                                                            <MessageCircle className="h-3.5 w-3.5" />
                                                        </a>
                                                    </div>
                                                )}

                                                <StagePill
                                                    value={lead.status}
                                                    onChange={(status) =>
                                                        handleStageChange(lead.id, status)
                                                    }
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {leads.last_page > 1 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.05] py-3.5 text-xs text-[#8D8D8D]">
                                <span className="font-mono text-[11px]">
                                    {leads.from ?? 0}–{leads.to ?? 0} /{' '}
                                    {leads.total.toLocaleString()}
                                </span>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        disabled={!leads.prev_page_url}
                                        onClick={() =>
                                            leads.prev_page_url &&
                                            router.get(
                                                leads.prev_page_url,
                                                {},
                                                { preserveState: true },
                                            )
                                        }
                                        className="inline-flex items-center gap-1 rounded-full border border-black/[0.07] bg-white px-3 py-1 text-xs text-[#191919] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                                    >
                                        <ChevronLeft className="h-3.5 w-3.5" />
                                        <span>{t.common.prev}</span>
                                    </button>
                                    <button
                                        type="button"
                                        disabled={!leads.next_page_url}
                                        onClick={() =>
                                            leads.next_page_url &&
                                            router.get(
                                                leads.next_page_url,
                                                {},
                                                { preserveState: true },
                                            )
                                        }
                                        className="inline-flex items-center gap-1 rounded-full border border-black/[0.07] bg-white px-3 py-1 text-xs text-[#191919] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                                    >
                                        <span>{t.common.next}</span>
                                        <ChevronRight className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Sticky Studio Inspector */}
                    <aside className="hidden xl:block sticky top-6 rounded-[28px] border border-black/[0.06] bg-white p-6 shadow-[0_12px_40px_rgba(0,0,0,0.035)]">
                        <LeadInspectorPanel
                            lead={desktopInspectorLead}
                            hasPrev={inspectorIndex > 0}
                            hasNext={
                                inspectorIndex >= 0 && inspectorIndex < activeLeadList.length - 1
                            }
                            onPrev={() =>
                                inspectorIndex > 0 &&
                                setSelectedLeadId(activeLeadList[inspectorIndex - 1].id)
                            }
                            onNext={() =>
                                inspectorIndex >= 0 &&
                                inspectorIndex < activeLeadList.length - 1 &&
                                setSelectedLeadId(activeLeadList[inspectorIndex + 1].id)
                            }
                            onDeleted={() => setSelectedLeadId(null)}
                            waTemplates={waTemplates}
                            selectedTemplateId={selectedTemplateId}
                            onSelectTemplate={setSelectedTemplateId}
                        />
                    </aside>
                </section>
            )}

            <LeadDrawer
                lead={drawerLead}
                onClose={() => setMobileDrawerOpen(false)}
                hasPrev={drawerIndex > 0}
                hasNext={drawerIndex >= 0 && drawerIndex < activeLeadList.length - 1}
                onPrev={() =>
                    drawerIndex > 0 && setSelectedLeadId(activeLeadList[drawerIndex - 1].id)
                }
                onNext={() =>
                    drawerIndex >= 0 &&
                    drawerIndex < activeLeadList.length - 1 &&
                    setSelectedLeadId(activeLeadList[drawerIndex + 1].id)
                }
                waTemplates={waTemplates}
                selectedTemplateId={selectedTemplateId}
                onSelectTemplate={setSelectedTemplateId}
            />
        </AppLayout>
    );
}
