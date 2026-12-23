import { useEffect, useMemo, useRef, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import {
    Check,
    ChevronLeft,
    ChevronRight,
    Copy,
    Download,
    ExternalLink,
    Globe,
    Loader2,
    MessageCircle,
    Search,
    SlidersHorizontal,
    Sparkles,
    Star,
    Trash2,
    Wand2,
    X,
} from 'lucide-react';
import AppLayout from '../Layouts/AppLayout';
import ExportModal from '../Components/ExportModal';
import FocusQueueWorkspace from '../Components/FocusQueueWorkspace';
import LeadDrawer, { LeadInspectorPanel } from '../Components/LeadDrawer';
import { LiquidGlassButton } from '../Components/LiquidGlassButton';
import PipelineBoard from '../Components/PipelineBoard';
import QuickWaComposerModal from '../Components/QuickWaComposerModal';
import StagePill from '../Components/StagePill';
import WaTemplateManager from '../Components/WaTemplateManager';
import useAnimatedPresence from '../hooks/useAnimatedPresence';
import { useLocale } from '../i18n/LocaleContext';
import { normalizeExternalUrl } from '../utils/url';

const DEFAULT_CAMPAIGN_SCHEMA = [
    { key: 'category', label: 'Category', type: 'badge' },
    { key: 'rating', label: 'Rating', type: 'number' },
    { key: 'address', label: 'Address', type: 'text' },
];

function getSchemaValue(lead, key) {
    const meta = lead.meta && typeof lead.meta === 'object' ? lead.meta : {};
    const metaValue = meta[key];

    if (metaValue !== null && metaValue !== undefined && metaValue !== '') {
        return metaValue;
    }

    const legacyMap = {
        category: lead.category,
        rating: lead.rating,
        address: lead.address,
        website: lead.website,
        source_url: lead.google_maps_url || lead.website,
    };

    const legacyValue = legacyMap[key];

    return legacyValue !== null && legacyValue !== undefined && legacyValue !== ''
        ? legacyValue
        : null;
}

function prettyUrl(value) {
    return String(value)
        .replace(/^https?:\/\//i, '')
        .replace(/^www\./i, '')
        .replace(/\/$/, '');
}

function ContactValue({ lead }) {
    const handle =
        typeof lead.meta?.handle === 'string'
            ? lead.meta.handle.trim().replace(/^@/, '')
            : '';
    const email =
        typeof lead.meta?.email === 'string' ? lead.meta.email.trim() : '';

    if (lead.phone_wa) {
        return (
            <span className="font-mono text-[11.5px] text-emerald-700 dark:text-emerald-400">
                {lead.phone_wa}
            </span>
        );
    }

    if (handle !== '') {
        return (
            <span className="block truncate text-[11.5px] text-[#5B5B5B] dark:text-[#A1A1AA]">
                @{handle}
            </span>
        );
    }

    if (email !== '') {
        return (
            <a
                href={`mailto:${email}`}
                onClick={(e) => e.stopPropagation()}
                className="block truncate text-[11.5px] text-[#5B5B5B] underline decoration-black/10 underline-offset-2 hover:text-[#191919] dark:text-[#A1A1AA] dark:decoration-white/15 dark:hover:text-[#F4F4F2]"
            >
                {email}
            </a>
        );
    }

    const contactUrl =
        typeof lead.meta?.contact_url === 'string'
            ? lead.meta.contact_url.trim()
            : '';
    const sourceUrl =
        typeof lead.meta?.source_url === 'string'
            ? lead.meta.source_url.trim()
            : '';
    const distinctWebsite =
        lead.website &&
        lead.website.trim() !== sourceUrl &&
        lead.website.trim() !== (lead.google_maps_url || '').trim()
            ? lead.website
            : contactUrl || null;

    if (distinctWebsite) {
        const href = normalizeExternalUrl(distinctWebsite);

        if (href) {
            return (
                <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="block truncate text-[11.5px] text-[#8D8D8D] underline decoration-black/10 underline-offset-2 hover:text-[#191919] dark:text-[#8E8E93] dark:decoration-white/15 dark:hover:text-[#F4F4F2]"
                >
                    {prettyUrl(distinctWebsite)}
                </a>
            );
        }
    }

    return <span className="text-[11.5px] text-[#C0C0C0] dark:text-[#52525B]">—</span>;
}

function SchemaCell({ lead, column, hiddenOnSplit = false }) {
    const value = getSchemaValue(lead, column.key);
    const hasValue = value !== null && value !== undefined && value !== '';

    let content = <span className="text-[11.5px] text-[#C0C0C0] dark:text-[#52525B]">—</span>;

    if (hasValue) {
        if (column.type === 'badge') {
            content = (
                <span className="inline-flex max-w-full truncate rounded-full border border-black/[0.07] bg-[#FAFAFA] px-2 py-0.5 text-[10px] text-[#5B5B5B] dark:border-white/[0.09] dark:bg-[#1E1F23] dark:text-[#A1A1AA]">
                    {String(value)}
                </span>
            );
        } else if (column.type === 'url') {
            const href = normalizeExternalUrl(value);

            content = href ? (
                <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex max-w-full items-center gap-1 truncate text-[11px] text-[#8D8D8D] underline decoration-black/10 underline-offset-2 hover:text-[#191919] dark:text-[#8E8E93] dark:decoration-white/15 dark:hover:text-[#F4F4F2]"
                >
                    <ExternalLink className="h-3 w-3 shrink-0" />
                    <span className="truncate">{prettyUrl(href)}</span>
                </a>
            ) : (
                <span className="block truncate text-[11.5px] text-[#5B5B5B] dark:text-[#A1A1AA]">
                    {String(value)}
                </span>
            );
        } else if (column.type === 'number') {
            const numeric = Number(value);

            content = (
                <span className="font-mono text-[11.5px] tabular-nums text-[#5B5B5B] dark:text-[#A1A1AA]">
                    {Number.isFinite(numeric)
                        ? column.key === 'rating'
                            ? numeric.toFixed(1)
                            : numeric
                        : String(value)}
                </span>
            );
        } else {
            content = (
                <span className="block truncate text-[11.5px] text-[#5B5B5B] dark:text-[#A1A1AA]">
                    {String(value)}
                </span>
            );
        }
    }

    return (
        <div className={`hidden min-w-0 lg:block ${hiddenOnSplit ? 'xl:hidden' : ''}`}>
            {content}
        </div>
    );
}

function SourceLink({ lead, label }) {
    const raw = getSchemaValue(lead, 'source_url');
    const href = normalizeExternalUrl(raw);

    if (!href) {
        return <span className="text-[11.5px] text-[#C0C0C0] dark:text-[#52525B]">—</span>;
    }

    return (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title={href}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex max-w-full items-center gap-1 text-[11px] text-[#8D8D8D] underline decoration-black/10 underline-offset-2 hover:text-[#191919] dark:text-[#8E8E93] dark:decoration-white/15 dark:hover:text-[#F4F4F2]"
        >
            <ExternalLink className="h-3 w-3 shrink-0" />
            <span className="truncate">{label}</span>
        </a>
    );
}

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
    const [lastCheckedId, setLastCheckedId] = useState(null);
    const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
    const [enrichingBulk, setEnrichingBulk] = useState(false);
    const [cleaningBulk, setCleaningBulk] = useState(false);
    const [enrichFeedback, setEnrichFeedback] = useState(null);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [exportModalOpen, setExportModalOpen] = useState(false);
    const [quickWaLead, setQuickWaLead] = useState(null);
    const { mounted: filtersMounted, closing: filtersClosing } = useAnimatedPresence(
        filtersOpen,
        150,
    );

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

    const [selectedTemplateId, setSelectedTemplateId] = useState(null);

    const filtersMenuRef = useRef(null);
    const stageBtnRefs = useRef([]);
    const [stagePill, setStagePill] = useState({ x: 0, w: 0, ready: false });
    const searchTimeoutRef = useRef(null);

    const view = filters.view || 'list';
    const isPipelineView = view === 'pipeline';
    const isQueueView = view === 'queue';
    const isCampaignView = Boolean(filters.campaign_id);

    const activeCampaign = useMemo(
        () =>
            campaigns.find(
                (campaign) => String(campaign.id) === String(filters.campaign_id),
            ) || null,
        [campaigns, filters.campaign_id],
    );

    useEffect(() => {
        setSelectedTemplateId(activeCampaign?.default_wa_template_id ?? null);
    }, [activeCampaign?.id, activeCampaign?.default_wa_template_id]);

    const campaignSchema = useMemo(() => {
        if (!isCampaignView) return [];

        const schema = Array.isArray(activeCampaign?.schema)
            ? activeCampaign.schema.filter((col) => col?.key && col.key !== 'company_or_org')
            : [];

        return schema.length > 0
            ? schema.slice(0, 4)
            : DEFAULT_CAMPAIGN_SCHEMA;
    }, [activeCampaign, isCampaignView]);

    const listGridStyle = useMemo(() => {
        const statusTrack = 'minmax(136px,auto)';
        const fullTemplate = isCampaignView
            ? `minmax(0,1.5fr) minmax(0,1fr) ${campaignSchema
                  .map(() => 'minmax(0,0.8fr)')
                  .join(' ')} ${statusTrack}`
            : `minmax(0,1.5fr) minmax(0,1fr) minmax(0,0.95fr) minmax(72px,0.48fr) ${statusTrack}`;
        const splitTemplate = `minmax(0,1.65fr) minmax(0,1fr) ${statusTrack}`;

        return {
            '--list-grid': fullTemplate,
            '--list-grid-split': splitTemplate,
        };
    }, [isCampaignView, campaignSchema]);
    const currentWaFilter = filters.wa_filter || (filters.wa_only ? 'ready' : 'all');
    const currentWebsiteFilter =
        filters.website_filter || (filters.no_website ? 'no_real' : 'all');
    const currentSort = filters.sort || 'newest';

    const [localPipelineLeads, setLocalPipelineLeads] = useState(pipelineLeads);

    useEffect(() => {
        setLocalPipelineLeads(pipelineLeads);
    }, [pipelineLeads]);

    const activeLeadList = useMemo(() => {
        if (isPipelineView) return localPipelineLeads;
        if (isQueueView) return queueLeads;
        return leads.data;
    }, [isPipelineView, isQueueView, localPipelineLeads, queueLeads, leads.data]);

    const desktopInspectorLead = useMemo(() => {
        if (!selectedLeadId || isPipelineView || isQueueView) return null;
        return activeLeadList.find((item) => item.id === selectedLeadId) || null;
    }, [activeLeadList, selectedLeadId, isPipelineView, isQueueView]);

    const [renderedInspectorLead, setRenderedInspectorLead] = useState(null);
    const [inspectorVisible, setInspectorVisible] = useState(false);

    useEffect(() => {
        if (desktopInspectorLead) {
            setRenderedInspectorLead(desktopInspectorLead);
            return undefined;
        }

        setInspectorVisible(false);
        const timer = setTimeout(() => setRenderedInspectorLead(null), 400);
        return () => clearTimeout(timer);
    }, [desktopInspectorLead]);

    useEffect(() => {
        if (!renderedInspectorLead || !desktopInspectorLead) return undefined;

        let raf2 = 0;
        const raf1 = requestAnimationFrame(() => {
            raf2 = requestAnimationFrame(() => {
                setInspectorVisible(true);
            });
        });

        return () => {
            cancelAnimationFrame(raf1);
            cancelAnimationFrame(raf2);
        };
    }, [renderedInspectorLead, desktopInspectorLead]);

    const inspectorOpen = inspectorVisible;

    useEffect(() => {
        return () => {
            if (searchTimeoutRef.current) {
                clearTimeout(searchTimeoutRef.current);
            }
        };
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined' || isPipelineView) return undefined;
        const mql = window.matchMedia('(min-width: 1280px)');
        const handleBreakpoint = (event) => {
            if (event.matches) {
                setMobileDrawerOpen(false);
            }
        };
        if (mql.matches && mobileDrawerOpen) {
            setMobileDrawerOpen(false);
        }
        mql.addEventListener?.('change', handleBreakpoint);
        return () => mql.removeEventListener?.('change', handleBreakpoint);
    }, [isPipelineView, mobileDrawerOpen]);

    useEffect(() => {
        if (!desktopInspectorLead || mobileDrawerOpen || exportModalOpen) return undefined;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                setSelectedLeadId(null);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [desktopInspectorLead, mobileDrawerOpen, exportModalOpen]);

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

    const handlePipelineStageChange = (leadId, status) => {
        setLocalPipelineLeads((prev) => {
            const target = prev.find((item) => item.id === leadId);
            if (!target || target.status === status) return prev;
            const remaining = prev.filter((item) => item.id !== leadId);
            return [{ ...target, status, pipeline_position: null }, ...remaining];
        });

        window.axios
            .patch(
                `/leads/${leadId}`,
                { status },
                { headers: { Accept: 'application/json' } },
            )
            .catch(() => {
                router.reload({ only: ['pipelineLeads'], preserveScroll: true });
            });
    };

    const handlePipelineReorder = (leadId, status, orderedIds) => {
        setLocalPipelineLeads((prev) => {
            const byId = new Map(prev.map((item) => [item.id, item]));
            const orderedSet = new Set(orderedIds);
            const untouched = prev.filter((item) => !orderedSet.has(item.id));
            const reordered = orderedIds
                .map((id, idx) => {
                    const row = byId.get(id);
                    if (!row) return null;
                    return {
                        ...row,
                        status: id === leadId ? status : row.status,
                        pipeline_position: idx + 1,
                    };
                })
                .filter(Boolean);

            return [...untouched, ...reordered];
        });

        window.axios
            .post(
                '/leads/reorder',
                { lead_id: leadId, status, ordered_ids: orderedIds },
                { headers: { Accept: 'application/json' } },
            )
            .then(() => {
                if (currentSort !== 'newest') {
                    applyFilters({ sort: 'newest' });
                }
            })
            .catch(() => {
                router.reload({ only: ['pipelineLeads'], preserveScroll: true });
            });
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
            setLastCheckedId(null);
            return;
        }
        setSelectedIds(visibleIds);
        setLastCheckedId(visibleIds[visibleIds.length - 1] ?? null);
    };

    const handleToggleOne = (leadId, event = null) => {
        setConfirmBulkDelete(false);
        const anchorId = lastCheckedId ?? (event?.shiftKey ? selectedLeadId : null);

        if (event?.shiftKey && anchorId !== null) {
            const startIdx = visibleIds.indexOf(anchorId);
            const endIdx = visibleIds.indexOf(leadId);

            if (startIdx !== -1 && endIdx !== -1) {
                const rangeIds = visibleIds.slice(
                    Math.min(startIdx, endIdx),
                    Math.max(startIdx, endIdx) + 1,
                );
                setSelectedIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
                setLastCheckedId(leadId);
                return;
            }
        }

        const exists = selectedIds.includes(leadId);
        const next = exists ? selectedIds.filter((id) => id !== leadId) : [...selectedIds, leadId];
        setSelectedIds(next);
        setLastCheckedId(next.length === 0 ? null : leadId);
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

    const handleBulkEnrich = async () => {
        if (selectedIds.length === 0 || enrichingBulk || cleaningBulk) return;
        const targetIds = selectedIds.slice(0, 10);
        setEnrichingBulk(true);
        setEnrichFeedback(null);
        setConfirmBulkDelete(false);

        try {
            const { data } = await window.axios.post('/leads/enrich', { ids: targetIds });
            const foundCount = Number(data?.found_count ?? 0);
            const processed = Number(data?.processed ?? targetIds.length);
            setEnrichFeedback({
                tone: foundCount > 0 ? 'success' : 'neutral',
                message:
                    foundCount > 0
                        ? `${foundCount}/${processed} ${t.dashboard.enrichFoundSuffix}`
                        : t.dashboard.enrichNone,
            });
            router.reload({
                only: ['leads', 'workspace'],
                preserveState: true,
                preserveScroll: true,
            });
        } catch (error) {
            setEnrichFeedback({
                tone: 'error',
                message: error?.response?.data?.message || t.dashboard.enrichError,
            });
        } finally {
            setEnrichingBulk(false);
        }
    };

    const handleBulkAiClean = async () => {
        if (selectedIds.length === 0 || cleaningBulk || enrichingBulk) return;
        const targetIds = selectedIds.slice(0, 10);
        setCleaningBulk(true);
        setEnrichFeedback(null);
        setConfirmBulkDelete(false);

        try {
            const { data } = await window.axios.post('/leads/ai-clean', {
                ids: targetIds,
                keyword: activeCampaign?.keyword || filters.search || null,
            });
            const updatedCount = Number(data?.updated_count ?? 0);
            const processed = Number(data?.processed ?? targetIds.length);
            setEnrichFeedback({
                tone: updatedCount > 0 ? 'success' : 'neutral',
                message:
                    updatedCount > 0
                        ? `${updatedCount}/${processed} ${t.dashboard.aiCleanSuffix}`
                        : t.dashboard.aiCleanNone,
            });
            router.reload({
                only: ['leads', 'workspace'],
                preserveState: true,
                preserveScroll: true,
            });
        } catch (error) {
            setEnrichFeedback({
                tone: 'error',
                message: error?.response?.data?.message || t.dashboard.aiCleanError,
            });
        } finally {
            setCleaningBulk(false);
        }
    };

    const previewLead =
        desktopInspectorLead ||
        queueLeads[0] ||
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
                <h1 className="font-serif font-normal text-3xl sm:text-[36px] leading-[1.08] tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2]">
                    {workspaceHeading}
                </h1>

                <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end sm:gap-2.5">
                    <div className="inline-flex items-center rounded-full border border-black/[0.06] bg-white/80 p-1 backdrop-blur-sm dark:border-white/[0.09] dark:bg-[#161719]/90">
                        <button
                            type="button"
                            onClick={() => applyFilters({ view: 'list' })}
                            className={`rounded-full px-3 py-1 text-xs transition-all cursor-pointer ${
                                !isPipelineView && !isQueueView
                                    ? 'bg-white font-medium text-[#191919] shadow-[0_2px_8px_rgba(0,0,0,0.06)] dark:bg-[#24262B] dark:text-[#F4F4F2]'
                                    : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                            }`}
                        >
                            {t.dashboard.views.feed}
                        </button>
                        <button
                            type="button"
                            onClick={() => applyFilters({ view: 'pipeline' })}
                            className={`rounded-full px-3 py-1 text-xs transition-all cursor-pointer ${
                                isPipelineView
                                    ? 'bg-white font-medium text-[#191919] shadow-[0_2px_8px_rgba(0,0,0,0.06)] dark:bg-[#24262B] dark:text-[#F4F4F2]'
                                    : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                            }`}
                        >
                            {t.dashboard.views.pipeline}
                        </button>
                        <button
                            type="button"
                            onClick={() => applyFilters({ view: 'queue' })}
                            className={`rounded-full px-3 py-1 text-xs transition-all cursor-pointer ${
                                isQueueView
                                    ? 'bg-white font-medium text-[#191919] shadow-[0_2px_8px_rgba(0,0,0,0.06)] dark:bg-[#24262B] dark:text-[#F4F4F2]'
                                    : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                            }`}
                        >
                            {t.dashboard.views.queue}
                        </button>
                    </div>

                    <WaTemplateManager
                        waTemplates={waTemplates}
                        selectedTemplateId={selectedTemplateId}
                        activeCampaign={activeCampaign}
                        onSelectTemplate={setSelectedTemplateId}
                        previewLead={previewLead}
                    />

                    <LiquidGlassButton
                        type="button"
                        size="compact"
                        onClick={() => setExportModalOpen(true)}
                    >
                        <Download className="h-3.5 w-3.5 text-[#5B5B5B] dark:text-[#A1A1AA]" />
                        <span>{t.dashboard.exportCsv}</span>
                    </LiquidGlassButton>
                </div>
            </header>

            {/* Single Search & Filters Bar */}
            <div className="relative z-10 mt-5 flex flex-wrap items-center gap-2 rounded-[24px] sm:rounded-full border border-black/[0.07] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.035)] dark:border-white/[0.09] dark:bg-[#161719] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
                <div className="relative flex-1 basis-full sm:basis-auto sm:min-w-[180px]">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9A9A9A] dark:text-[#71717A]" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => handleSearchChange(e.target.value)}
                        placeholder={t.dashboard.searchPlaceholder}
                        className="w-full rounded-full bg-transparent pl-9 pr-8 py-1.5 text-base sm:text-[13px] text-[#191919] placeholder:text-[#9A9A9A] focus:outline-none dark:text-[#F4F4F2] dark:placeholder:text-[#71717A]"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => handleSearchChange('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9A9A9A] hover:text-[#191919] dark:text-[#71717A] dark:hover:text-[#F4F4F2] cursor-pointer"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>

                {!isPipelineView && !isQueueView && (
                    <>
                        <span className="hidden sm:block h-4 w-px bg-black/[0.07] dark:bg-white/[0.1]" />
                        <div className="relative inline-flex max-w-full min-w-0 items-center gap-0.5 overflow-x-auto wabi-scroll-hidden">
                            {stagePill.ready && (
                                <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-full bg-[#F3F4F3] dark:bg-[#24262B] transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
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
                                                ? 'font-medium text-[#191919] dark:text-[#F4F4F2]'
                                                : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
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
                                ? 'bg-[#F3F4F3] font-medium text-[#191919] dark:bg-[#24262B] dark:text-[#F4F4F2]'
                                : 'text-[#6B6B66] hover:bg-[#F7F7F6] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F2]'
                        }`}
                    >
                        <SlidersHorizontal className="h-3 w-3 opacity-75" />
                        <span>{t.dashboard.filtersBtn}</span>
                        {activeFilterCount > 0 && (
                            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#191919] px-1 font-mono text-[10px] text-white dark:bg-[#F4F4F2] dark:text-[#111214]">
                                {activeFilterCount}
                            </span>
                        )}
                    </button>

                    {filtersMounted && (
                        <div
                            className={`absolute right-0 z-50 mt-2.5 w-[min(18rem,calc(100vw-2rem))] origin-top-right rounded-[24px] border border-black/[0.08] bg-white p-4 shadow-[0_24px_60px_rgba(0,0,0,0.14)] dark:border-white/[0.1] dark:bg-[#18191C] dark:shadow-[0_24px_60px_rgba(0,0,0,0.65)] space-y-4 will-change-transform ${
                                filtersClosing
                                    ? 'animate-popover-out pointer-events-none'
                                    : 'animate-popover-in pointer-events-auto'
                            }`}
                        >
                            <div>
                                <div className="mb-1.5 text-[11px] text-[#8D8D8D] dark:text-[#8E8E93]">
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
                                                    ? 'bg-[#191919] text-white font-medium dark:bg-[#F4F4F2] dark:text-[#111214]'
                                                    : 'bg-[#F4F5F4] text-[#5B5B5B] hover:text-[#191919] dark:bg-[#111214] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2]'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <div className="mb-1.5 text-[11px] text-[#8D8D8D] dark:text-[#8E8E93]">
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
                                                    ? 'bg-[#191919] text-white font-medium dark:bg-[#F4F4F2] dark:text-[#111214]'
                                                    : 'bg-[#F4F5F4] text-[#5B5B5B] hover:text-[#191919] dark:bg-[#111214] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2]'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <div className="mb-1.5 text-[11px] text-[#8D8D8D] dark:text-[#8E8E93]">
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
                                                    ? 'bg-[#191919] text-white font-medium dark:bg-[#F4F4F2] dark:text-[#111214]'
                                                    : 'bg-[#F4F5F4] text-[#5B5B5B] hover:text-[#191919] dark:bg-[#111214] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2]'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {activeFilterCount > 0 && (
                                <div className="border-t border-black/[0.06] dark:border-white/[0.08] pt-2.5 flex justify-end">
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
                                        className="text-[11px] text-[#7D7D7D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2] cursor-pointer"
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
                <FocusQueueWorkspace
                    key={filters.campaign_id || 'all'}
                    queueLeads={queueLeads}
                    waTemplates={waTemplates}
                    selectedTemplateId={selectedTemplateId}
                    activeCampaign={activeCampaign}
                    onSelectTemplate={setSelectedTemplateId}
                    onStageChange={handleStageChange}
                />
            ) : isPipelineView ? (
                <PipelineBoard
                    pipelineLeads={localPipelineLeads}
                    onCardClick={handleCardClick}
                    onStageChange={handlePipelineStageChange}
                    onReorder={handlePipelineReorder}
                />
            ) : (
                <section
                    className={`mt-5 grid grid-cols-1 items-start transition-[grid-template-columns,gap] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        inspectorOpen
                            ? 'xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-5'
                            : 'xl:grid-cols-[minmax(0,1fr)_0px] xl:gap-0'
                    }`}
                >
                    {/* Flat Hairline Rows Sheet */}
                    <div className="min-w-0 rounded-[24px] sm:rounded-[28px] border border-black/[0.06] bg-white px-3 py-2 sm:px-6 shadow-[0_12px_40px_rgba(0,0,0,0.035)] dark:border-white/[0.08] dark:bg-[#161719] dark:shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
                        {selectedIds.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.05] dark:border-white/[0.07] py-3">
                                <button
                                    type="button"
                                    onClick={handleToggleAllVisible}
                                    className="text-xs text-[#6B6B66] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] cursor-pointer"
                                >
                                    {allVisibleSelected
                                        ? t.dashboard.deselectPage
                                        : t.dashboard.selectPage}
                                </button>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handleBulkEnrich}
                                        disabled={enrichingBulk || cleaningBulk}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-xs font-medium text-[#191919] shadow-[0_2px_8px_rgba(0,0,0,0.03)] transition-colors hover:bg-black/[0.03] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:bg-white/[0.08] disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                                    >
                                        {enrichingBulk ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                        ) : (
                                            <Sparkles className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                        )}
                                        <span>
                                            {enrichingBulk
                                                ? t.dashboard.enriching
                                                : `${t.dashboard.enrichSelected} (${Math.min(selectedIds.length, 10)})`}
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleBulkAiClean}
                                        disabled={cleaningBulk || enrichingBulk}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-xs font-medium text-[#191919] shadow-[0_2px_8px_rgba(0,0,0,0.03)] transition-colors hover:bg-black/[0.03] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:bg-white/[0.08] disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                                    >
                                        {cleaningBulk ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                        ) : (
                                            <Wand2 className="h-3 w-3 text-[#6B6B66] dark:text-[#A1A1AA]" />
                                        )}
                                        <span>
                                            {cleaningBulk
                                                ? t.dashboard.aiCleaning
                                                : `${t.dashboard.aiCleanSelected} (${Math.min(selectedIds.length, 10)})`}
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleBulkDelete}
                                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                            confirmBulkDelete
                                                ? 'bg-rose-600 text-white'
                                                : 'bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950/75'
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
                                            setLastCheckedId(null);
                                            setConfirmBulkDelete(false);
                                        }}
                                        className="text-xs text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2] cursor-pointer"
                                    >
                                        {t.common.clear}
                                    </button>
                                </div>
                            </div>
                        )}

                        {enrichFeedback && (
                            <div
                                role="status"
                                className={`flex items-center justify-between gap-2 border-b border-black/[0.05] px-1 py-2 text-xs dark:border-white/[0.07] ${
                                    enrichFeedback.tone === 'success'
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : enrichFeedback.tone === 'error'
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-[#6B6B66] dark:text-[#A1A1AA]'
                                }`}
                            >
                                <span>{enrichFeedback.message}</span>
                                <button
                                    type="button"
                                    onClick={() => setEnrichFeedback(null)}
                                    aria-label={t.common.close}
                                    className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            </div>
                        )}

                        {leads.data.length === 0 ? (
                            <div className="py-20 text-center text-xs text-[#8D8D8D] dark:text-[#71717A]">
                                {t.dashboard.emptyContacts}
                            </div>
                        ) : (
                            <div>
                                <div
                                    style={listGridStyle}
                                    className={`hidden items-center gap-2 rounded-2xl px-3 py-2 text-[9px] font-medium uppercase tracking-[0.12em] text-[#B0B0B0] dark:text-[#71717A] sm:gap-3 lg:grid ${
                                        inspectorOpen
                                            ? 'lg:[grid-template-columns:var(--list-grid)] xl:[grid-template-columns:var(--list-grid-split)]'
                                            : 'lg:[grid-template-columns:var(--list-grid)]'
                                    }`}
                                >
                                    <span>{t.dashboard.nameColumn}</span>
                                    <span>
                                        {isCampaignView
                                            ? t.dashboard.contactColumn
                                            : t.dashboard.primaryContact}
                                    </span>
                                    {isCampaignView ? (
                                        campaignSchema.map((column) => (
                                            <span
                                                key={column.key}
                                                className={`truncate ${
                                                    inspectorOpen ? 'xl:hidden' : ''
                                                }`}
                                            >
                                                {column.label}
                                            </span>
                                        ))
                                    ) : (
                                        <>
                                            <span className={inspectorOpen ? 'xl:hidden' : ''}>
                                                {t.dashboard.databaseColumn}
                                            </span>
                                            <span className={inspectorOpen ? 'xl:hidden' : ''}>
                                                {t.dashboard.sourceColumn}
                                            </span>
                                        </>
                                    )}
                                    <span className="text-right">
                                        {t.dashboard.statusColumn}
                                    </span>
                                </div>

                                <div className="divide-y divide-black/[0.045] dark:divide-white/[0.06]">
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
                                                onClick={(e) => {
                                                    if (selectedIds.length > 0 || (e.shiftKey && selectedLeadId !== null)) {
                                                        if (e.shiftKey) {
                                                            e.preventDefault();
                                                        }
                                                        handleToggleOne(lead.id, e);
                                                        return;
                                                    }
                                                    handleCardClick(lead.id);
                                                }}
                                                style={listGridStyle}
                                                className={`group -mx-1.5 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl px-2 py-3 transition-colors cursor-pointer sm:-mx-3 sm:gap-3 sm:px-3 ${
                                                    selectedIds.length > 0 ? 'select-none ' : ''
                                                }${
                                                    inspectorOpen
                                                        ? 'lg:[grid-template-columns:var(--list-grid)] xl:[grid-template-columns:var(--list-grid-split)]'
                                                        : 'lg:[grid-template-columns:var(--list-grid)]'
                                                } ${
                                                    isChecked
                                                        ? 'bg-zinc-100/80 dark:bg-white/[0.075]'
                                                        : isInspected
                                                          ? 'bg-zinc-50 dark:bg-white/[0.06]'
                                                          : 'hover:bg-zinc-50/70 dark:hover:bg-white/[0.035]'
                                                }`}
                                            >
                                                <div className="flex min-w-0 items-start gap-2 sm:gap-3">
                                                    <button
                                                        type="button"
                                                        aria-label={`Select ${lead.name}`}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            if (e.shiftKey) {
                                                                e.preventDefault();
                                                            }
                                                            handleToggleOne(lead.id, e);
                                                        }}
                                                        className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-all cursor-pointer ${
                                                            isChecked
                                                                ? 'border-[#191919] bg-[#191919] text-white opacity-100 dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#111214]'
                                                                : selectedIds.length > 0
                                                                  ? 'border-zinc-300 bg-white opacity-100 dark:border-white/25 dark:bg-transparent'
                                                                  : 'border-zinc-300 bg-white opacity-60 sm:opacity-0 sm:group-hover:opacity-100 dark:border-white/25 dark:bg-transparent'
                                                        }`}
                                                    >
                                                        {isChecked && (
                                                            <Check className="h-2.5 w-2.5" />
                                                        )}
                                                    </button>

                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                                                            <span className="min-w-0 max-w-full truncate text-[14.5px] font-medium text-[#191919] dark:text-[#F4F4F2]">
                                                                {lead.name}
                                                            </span>
                                                            {lead.website_type === 'real' &&
                                                                normalizeExternalUrl(lead.website) && (
                                                                    <a
                                                                        href={normalizeExternalUrl(lead.website)}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        onClick={(e) =>
                                                                            e.stopPropagation()
                                                                        }
                                                                        title={lead.website}
                                                                        className="text-[#9A9A9A] hover:text-[#191919] dark:text-[#71717A] dark:hover:text-[#F4F4F2]"
                                                                    >
                                                                        <Globe className="h-3 w-3" />
                                                                    </a>
                                                                )}
                                                            {lead.website_type === 'social' && (
                                                                <span className="text-[11px] text-[#8D8D8D] dark:text-[#8E8E93]">
                                                                    · {t.dashboard.socialTag}
                                                                </span>
                                                            )}
                                                            {dueBadge && (
                                                                <span
                                                                    className={`text-[11px] ${
                                                                        dueBadge.isOverdue
                                                                            ? 'text-amber-700 dark:text-amber-400 font-medium'
                                                                            : 'text-[#8D8D8D] dark:text-[#8E8E93]'
                                                                    }`}
                                                                >
                                                                    · {dueBadge.label}
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div
                                                            className={`mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-[#8D8D8D] dark:text-[#8E8E93] ${
                                                                inspectorOpen
                                                                    ? 'lg:hidden xl:flex'
                                                                    : 'lg:hidden'
                                                            }`}
                                                        >
                                                            <span className="xl:hidden">
                                                                <ContactValue lead={lead} />
                                                            </span>
                                                            {!isCampaignView &&
                                                                lead.rating !== null &&
                                                                lead.rating !== undefined && (
                                                                    <span className="inline-flex items-center gap-1 text-[#5B5B5B] dark:text-[#A1A1AA]">
                                                                        <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                                                                        {Number(
                                                                            lead.rating,
                                                                        ).toFixed(1)}
                                                                    </span>
                                                                )}
                                                            {isCampaignView
                                                                ? campaignSchema
                                                                      .slice(0, 2)
                                                                      .map((column) => {
                                                                          const value =
                                                                              getSchemaValue(
                                                                                  lead,
                                                                                  column.key,
                                                                              );

                                                                          if (
                                                                              value === null ||
                                                                              value ===
                                                                                  undefined ||
                                                                              value === ''
                                                                          ) {
                                                                              return null;
                                                                          }

                                                                          return (
                                                                              <span
                                                                                  key={column.key}
                                                                                  className="min-w-0 max-w-full truncate"
                                                                              >
                                                                                  {String(value)}
                                                                              </span>
                                                                          );
                                                                      })
                                                                : lead.campaign?.name && (
                                                                      <span className="min-w-0 max-w-full truncate">
                                                                          {lead.campaign.name}
                                                                      </span>
                                                                  )}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="hidden min-w-0 lg:block">
                                                    <ContactValue lead={lead} />
                                                </div>

                                                {isCampaignView ? (
                                                    campaignSchema.map((column) => (
                                                        <SchemaCell
                                                            key={column.key}
                                                            lead={lead}
                                                            column={column}
                                                            hiddenOnSplit={inspectorOpen}
                                                        />
                                                    ))
                                                ) : (
                                                    <>
                                                        <div
                                                            className={`hidden min-w-0 lg:block ${
                                                                inspectorOpen ? 'xl:hidden' : ''
                                                            }`}
                                                        >
                                                            {lead.campaign?.name ? (
                                                                <span className="inline-flex max-w-full truncate rounded-full border border-black/[0.07] bg-[#FAFAFA] px-2 py-0.5 text-[10px] text-[#5B5B5B] dark:border-white/[0.09] dark:bg-[#1E1F23] dark:text-[#A1A1AA]">
                                                                    {lead.campaign.name}
                                                                </span>
                                                            ) : (
                                                                <span className="text-[11.5px] text-[#C0C0C0] dark:text-[#52525B]">
                                                                    —
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div
                                                            className={`hidden min-w-0 lg:block ${
                                                                inspectorOpen ? 'xl:hidden' : ''
                                                            }`}
                                                        >
                                                            <SourceLink
                                                                lead={lead}
                                                                label={t.dashboard.sourceColumn}
                                                            />
                                                        </div>
                                                    </>
                                                )}

                                                <div
                                                    className="flex shrink-0 items-center justify-end gap-1 sm:gap-2"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    {lead.phone_wa && (
                                                        <div className="inline-flex items-center gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                                                            <button
                                                                type="button"
                                                                onClick={(e) =>
                                                                    handleCopyWa(e, lead)
                                                                }
                                                                title={t.common.copy}
                                                                className="rounded-full p-1.5 text-[#8D8D8D] hover:bg-white hover:text-[#191919] dark:hover:bg-white/[0.08] dark:hover:text-[#F4F4F2] cursor-pointer"
                                                            >
                                                                {copiedId === lead.id ? (
                                                                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                                                ) : (
                                                                    <Copy className="h-3.5 w-3.5" />
                                                                )}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setQuickWaLead(lead);
                                                                }}
                                                                title="WhatsApp"
                                                                aria-label={`WhatsApp ${lead.name}`}
                                                                className="rounded-full p-1.5 text-emerald-600 hover:bg-white dark:text-emerald-400 dark:hover:bg-white/[0.08] cursor-pointer"
                                                            >
                                                                <MessageCircle className="h-3.5 w-3.5" />
                                                            </button>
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
                            </div>
                        )}

                        {leads.last_page > 1 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.05] dark:border-white/[0.07] py-3.5 text-xs text-[#8D8D8D] dark:text-[#8E8E93]">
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
                                        className="inline-flex items-center gap-1 rounded-full border border-black/[0.07] bg-white px-3 py-1 text-xs text-[#191919] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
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
                                        className="inline-flex items-center gap-1 rounded-full border border-black/[0.07] bg-white px-3 py-1 text-xs text-[#191919] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                                    >
                                        <span>{t.common.next}</span>
                                        <ChevronRight className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Sticky Studio Inspector (On-Demand with Smooth Motion) */}
                    <aside
                        aria-hidden={!inspectorOpen}
                        className={`hidden xl:block sticky top-6 min-w-0 ${
                            inspectorOpen
                                ? 'overflow-visible'
                                : 'overflow-hidden pointer-events-none'
                        }`}
                    >
                        {renderedInspectorLead && (
                            <div
                                className={`flex w-[360px] max-h-[calc(100vh-48px)] flex-col overflow-hidden rounded-[28px] border border-black/[0.06] bg-white px-2 py-4 shadow-[0_12px_40px_rgba(0,0,0,0.035)] dark:border-white/[0.08] dark:bg-[#161719] dark:shadow-[0_12px_40px_rgba(0,0,0,0.45)] transition-[opacity,transform,filter] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                                    inspectorOpen
                                        ? 'opacity-100 translate-x-0 scale-100 blur-0'
                                        : 'opacity-0 translate-x-6 scale-[0.985] blur-[2px]'
                                }`}
                            >
                                <div className="wabi-scroll-hidden flex-1 overflow-y-auto overflow-x-hidden px-4 py-2">
                                    <LeadInspectorPanel
                                        lead={renderedInspectorLead}
                                        onClose={() => setSelectedLeadId(null)}
                                        showCloseButton
                                        hasPrev={inspectorIndex > 0}
                                        hasNext={
                                            inspectorIndex >= 0 &&
                                            inspectorIndex < activeLeadList.length - 1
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
                                        activeCampaign={activeCampaign}
                                        onSelectTemplate={setSelectedTemplateId}
                                    />
                                </div>
                            </div>
                        )}
                    </aside>
                </section>
            )}

            <LeadDrawer
                lead={drawerLead}
                onClose={() => {
                    setMobileDrawerOpen(false);
                    setSelectedLeadId(null);
                }}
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
                activeCampaign={activeCampaign}
                onSelectTemplate={setSelectedTemplateId}
            />

            <QuickWaComposerModal
                lead={quickWaLead}
                onClose={() => setQuickWaLead(null)}
                waTemplates={waTemplates}
                selectedTemplateId={selectedTemplateId}
                activeCampaign={activeCampaign}
                onSelectTemplate={setSelectedTemplateId}
            />

            <ExportModal
                open={exportModalOpen}
                onClose={() => setExportModalOpen(false)}
                initialFilters={filters}
            />
        </AppLayout>
    );
}
