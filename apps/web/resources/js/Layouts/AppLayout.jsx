import { useEffect, useRef, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    CalendarClock,
    ChevronDown,
    Compass,
    Database,
    LogOut,
    Menu,
    MessageCircle,
    PanelLeftClose,
    PanelLeftOpen,
    Plus,
    Puzzle,
    Settings,
    Users,
    X,
} from 'lucide-react';
import BrandLogo from '../Components/BrandLogo';
import ExtensionSyncButton from '../Components/ExtensionSyncButton';
import ConfirmModal from '../Components/ConfirmModal';
import LanguageSwitch from '../Components/LanguageSwitch';
import NewDatabaseModal from '../Components/NewDatabaseModal';
import ThemeSwitch from '../Components/ThemeSwitch';
import useAnimatedPresence from '../hooks/useAnimatedPresence';
import { useLocale } from '../i18n/LocaleContext';

const SIDEBAR_COLLAPSE_KEY = 'toufuleads_sidebar_collapsed';

export default function AppLayout({ children }) {
    const { url, props } = usePage();
    const { t } = useLocale();
    const user = props.auth?.user;
    const workspace = props.workspace || {
        campaigns: [],
        totalCount: 0,
        waCount: 0,
        dueCount: 0,
    };

    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
    const [newModalOpen, setNewModalOpen] = useState(false);
    const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
    const [contactsExpanded, setContactsExpanded] = useState(true);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        if (typeof window === 'undefined') return false;
        return window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === '1';
    });
    const [sidebarAnimating, setSidebarAnimating] = useState(false);
    const sidebarAnimTimerRef = useRef(null);

    const { mounted: drawerMounted, visible: drawerVisible } = useAnimatedPresence(
        mobileSidebarOpen,
        320,
    );

    useEffect(() => {
        return () => {
            if (sidebarAnimTimerRef.current) {
                clearTimeout(sidebarAnimTimerRef.current);
            }
        };
    }, []);

    const toggleSidebarCollapsed = () => {
        setSidebarAnimating(true);
        if (sidebarAnimTimerRef.current) {
            clearTimeout(sidebarAnimTimerRef.current);
        }
        sidebarAnimTimerRef.current = setTimeout(() => setSidebarAnimating(false), 340);

        setSidebarCollapsed((prev) => {
            const next = !prev;
            window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, next ? '1' : '0');
            return next;
        });
    };

    const activeFilters = props.filters || {};
    const onDashboard = url.startsWith('/dashboard');
    const onCampaigns = url.startsWith('/campaigns');
    const onExtension = url.startsWith('/extension');
    const onDiscover = url.startsWith('/discover');
    const onSettings = url.startsWith('/settings');

    const activeCampaignId = activeFilters.campaign_id ? String(activeFilters.campaign_id) : '';
    const activeWaFilter = activeFilters.wa_filter || (activeFilters.wa_only ? 'ready' : 'all');
    const activeFollowUp = Boolean(activeFilters.follow_up);
    const activeView = activeFilters.view || 'list';

    const isAllContactsActive =
        onDashboard &&
        !activeCampaignId &&
        activeWaFilter === 'all' &&
        !activeFollowUp;
    const isWaReadyActive = onDashboard && !activeCampaignId && activeWaFilter === 'ready';
    const isFollowUpActive = onDashboard && !activeCampaignId && activeFollowUp;

    const handleLogout = () => {
        router.post('/logout');
    };

    const navigateDashboard = (params = {}) => {
        setMobileSidebarOpen(false);
        router.get('/dashboard', params, { preserveScroll: true });
    };

    const pillItemClass = (active) =>
        `flex w-full items-center justify-between gap-2 rounded-full border px-3.5 py-2 text-[13px] tracking-[-0.01em] transition-all duration-200 cursor-pointer ${
            active
                ? 'border-black/[0.08] bg-white font-medium text-[#191919] shadow-[0_6px_20px_rgba(0,0,0,0.06)] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:shadow-[0_6px_20px_rgba(0,0,0,0.35)]'
                : 'border-transparent text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
        }`;

    const iconPillClass = (active) =>
        `relative inline-flex h-10 w-10 items-center justify-center rounded-full border transition-all duration-200 cursor-pointer ${
            active
                ? 'border-black/[0.08] bg-white text-[#191919] shadow-[0_6px_20px_rgba(0,0,0,0.06)] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:shadow-[0_6px_20px_rgba(0,0,0,0.35)]'
                : 'border-transparent text-[#8D8D8D] hover:bg-black/[0.035] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F2]'
        }`;

    const renderSidebarContent = (isCollapsed = false) => (
        <div className="flex h-full flex-col justify-between">
            <div className="flex min-h-0 flex-1 flex-col">
                {/* Brand + Collapse Toggle */}
                {isCollapsed ? (
                    <div className="flex flex-col items-center select-none caret-transparent">
                        <button
                            type="button"
                            onClick={toggleSidebarCollapsed}
                            title={t.sidebar.expandSidebar}
                            aria-label={t.sidebar.expandSidebar}
                            className="group relative inline-flex h-9 w-9 shrink-0 select-none caret-transparent items-center justify-center rounded-full transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.06] focus:outline-none cursor-pointer"
                        >
                            <BrandLogo
                                variant="mark"
                                className="h-7 w-7 pointer-events-none transition-opacity duration-200 group-hover:opacity-0 group-focus-visible:opacity-0"
                            />
                            <PanelLeftOpen className="pointer-events-none absolute h-4 w-4 text-[#7D7D7D] dark:text-[#A1A1AA] opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100" />
                        </button>
                    </div>
                ) : (
                    <div className="flex items-center justify-between gap-2 px-1.5 select-none caret-transparent">
                        <Link
                            href="/"
                            draggable={false}
                            className="inline-flex select-none caret-transparent items-center hover:opacity-75 focus:outline-none transition-opacity"
                        >
                            <BrandLogo
                                markClassName="h-6 w-6"
                                textClassName="text-[20px]"
                            />
                        </Link>

                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={toggleSidebarCollapsed}
                                title={t.sidebar.collapseSidebar}
                                aria-label={t.sidebar.collapseSidebar}
                                className="hidden lg:inline-flex h-7 w-7 select-none caret-transparent items-center justify-center rounded-full text-[#9A9A9A] hover:bg-black/[0.04] hover:text-[#191919] dark:text-[#71717A] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F2] focus:outline-none transition-colors cursor-pointer"
                            >
                                <PanelLeftClose className="h-3.5 w-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setMobileSidebarOpen(false)}
                                aria-label={t.sidebar.closeMenu}
                                className="lg:hidden inline-flex h-7 w-7 items-center justify-center rounded-full text-[#8D8D8D] dark:text-[#A1A1AA]"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                )}

                {/* Primary Navigation */}
                {isCollapsed ? (
                    <nav className="mt-5 flex flex-col items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => router.get('/discover')}
                            title={t.sidebar.findBusinesses}
                            aria-label={t.sidebar.findBusinesses}
                            className={iconPillClass(onDiscover)}
                        >
                            <Compass className="h-4 w-4" />
                        </button>

                        <button
                            type="button"
                            onClick={() => navigateDashboard({})}
                            title={`${t.sidebar.allContacts} (${workspace.totalCount})`}
                            aria-label={t.sidebar.allContacts}
                            className={iconPillClass(isAllContactsActive)}
                        >
                            <Users className="h-4 w-4" />
                        </button>

                        <button
                            type="button"
                            onClick={() => navigateDashboard({ wa_filter: 'ready' })}
                            title={`${t.sidebar.waReady} (${workspace.waCount})`}
                            aria-label={t.sidebar.waReady}
                            className={iconPillClass(isWaReadyActive)}
                        >
                            <MessageCircle className="h-4 w-4" />
                        </button>

                        <button
                            type="button"
                            onClick={() => navigateDashboard({ follow_up: 1 })}
                            title={t.sidebar.followUp}
                            aria-label={t.sidebar.followUp}
                            className={iconPillClass(isFollowUpActive)}
                        >
                            <CalendarClock className="h-4 w-4" />
                            {workspace.dueCount > 0 && (
                                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-amber-500" />
                            )}
                        </button>

                        <Link
                            href="/campaigns"
                            title={t.sidebar.databases}
                            aria-label={t.sidebar.databases}
                            className={iconPillClass(onCampaigns || Boolean(activeCampaignId))}
                        >
                            <Database className="h-4 w-4" />
                        </Link>

                        <Link
                            href="/extension"
                            title={t.sidebar.extension}
                            aria-label={t.sidebar.extension}
                            className={iconPillClass(onExtension)}
                        >
                            <Puzzle className="h-4 w-4" />
                        </Link>

                        <Link
                            href="/settings/ai"
                            title={t.sidebar.settings}
                            aria-label={t.sidebar.settings}
                            className={iconPillClass(onSettings)}
                        >
                            <Settings className="h-4 w-4" />
                        </Link>
                    </nav>
                ) : (
                    <>
                        <nav className="mt-5 space-y-1">
                            <button
                                type="button"
                                onClick={() => {
                                    setMobileSidebarOpen(false);
                                    router.get('/discover');
                                }}
                                className={pillItemClass(onDiscover)}
                            >
                                <span className="flex items-center gap-2 whitespace-nowrap">
                                    <Compass className="h-3.5 w-3.5 shrink-0 opacity-75" />
                                    <span>{t.sidebar.findBusinesses}</span>
                                </span>
                            </button>

                            <div>
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setContactsExpanded(true);
                                            navigateDashboard({});
                                        }}
                                        className={pillItemClass(isAllContactsActive)}
                                    >
                                        <span className="flex items-center gap-2 whitespace-nowrap">
                                            <Users className="h-3.5 w-3.5 shrink-0 opacity-75" />
                                            <span>{t.sidebar.allContacts}</span>
                                        </span>
                                        <span className="font-mono text-[11px] text-[#A0A0A0]">
                                            {workspace.totalCount}
                                        </span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setContactsExpanded((prev) => !prev)}
                                        aria-label="Toggle contact filters"
                                        aria-expanded={contactsExpanded}
                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#9A9A9A] transition-colors hover:bg-black/[0.04] hover:text-[#191919] dark:text-[#71717A] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F2] cursor-pointer"
                                    >
                                        <ChevronDown
                                            className={`h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                                contactsExpanded ? 'rotate-180' : ''
                                            }`}
                                        />
                                    </button>
                                </div>

                                <div
                                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                        contactsExpanded
                                            ? 'grid-rows-[1fr] opacity-100'
                                            : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                                    }`}
                                >
                                    <div className="overflow-hidden">
                                        <div className="mt-1.5 ml-3.5 space-y-0.5 border-l border-black/[0.08] dark:border-white/[0.08] pl-2.5">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    navigateDashboard({ wa_filter: 'ready' })
                                                }
                                                className={`flex w-full items-center justify-between gap-2 rounded-full border px-3 py-1.5 text-[12.5px] tracking-[-0.01em] transition-all duration-200 cursor-pointer ${
                                                    isWaReadyActive
                                                        ? 'border-black/[0.08] bg-white font-medium text-[#191919] shadow-[0_4px_14px_rgba(0,0,0,0.05)] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:shadow-[0_4px_14px_rgba(0,0,0,0.35)]'
                                                        : 'border-transparent text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                                                }`}
                                            >
                                                <span className="whitespace-nowrap">
                                                    {t.sidebar.waReady}
                                                </span>
                                                <span className="font-mono text-[11px] text-[#A0A0A0] dark:text-[#71717A]">
                                                    {workspace.waCount}
                                                </span>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => navigateDashboard({ follow_up: 1 })}
                                                className={`flex w-full items-center justify-between gap-2 rounded-full border px-3 py-1.5 text-[12.5px] tracking-[-0.01em] transition-all duration-200 cursor-pointer ${
                                                    isFollowUpActive
                                                        ? 'border-black/[0.08] bg-white font-medium text-[#191919] shadow-[0_4px_14px_rgba(0,0,0,0.05)] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:shadow-[0_4px_14px_rgba(0,0,0,0.35)]'
                                                        : 'border-transparent text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                                                }`}
                                            >
                                                <span className="whitespace-nowrap">
                                                    {t.sidebar.followUp}
                                                </span>
                                                {workspace.dueCount > 0 && (
                                                    <span className="font-mono text-[11px] text-[#191919] dark:text-[#F4F4F2]">
                                                        {workspace.dueCount}
                                                    </span>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <Link
                                href="/extension"
                                onClick={() => setMobileSidebarOpen(false)}
                                className={pillItemClass(onExtension)}
                            >
                                <span className="flex items-center gap-2 whitespace-nowrap">
                                    <Puzzle className="h-3.5 w-3.5 shrink-0 opacity-75" />
                                    <span>{t.sidebar.extension}</span>
                                </span>
                            </Link>

                            <Link
                                href="/settings/ai"
                                onClick={() => setMobileSidebarOpen(false)}
                                className={pillItemClass(onSettings)}
                            >
                                <span className="flex items-center gap-2 whitespace-nowrap">
                                    <Settings className="h-3.5 w-3.5 shrink-0 opacity-75" />
                                    <span>{t.sidebar.settings}</span>
                                </span>
                            </Link>
                        </nav>

                        {/* Databases List */}
                        <div className="mt-7 flex min-h-0 flex-1 flex-col">
                            <div className="flex items-center justify-between px-3.5 pb-1.5 text-[11px] text-[#A0A0A0] dark:text-[#71717A]">
                                <span>{t.sidebar.databases}</span>
                                <Link
                                    href="/campaigns"
                                    onClick={() => setMobileSidebarOpen(false)}
                                    className={`transition-colors ${
                                        onCampaigns
                                            ? 'font-medium text-[#191919] dark:text-[#F4F4F2]'
                                            : 'hover:text-[#191919] dark:hover:text-[#F4F4F2]'
                                    }`}
                                >
                                    {t.sidebar.manage}
                                </Link>
                            </div>

                            <div className="wabi-scroll flex-1 space-y-1 overflow-y-auto pr-0.5">
                                {workspace.campaigns.length === 0 ? (
                                    <div className="px-3.5 py-2 text-xs text-[#B0B0B0] dark:text-[#71717A]">
                                        {t.sidebar.noneYet}
                                    </div>
                                ) : (
                                    workspace.campaigns.map((campaign) => {
                                        const active =
                                            onDashboard &&
                                            activeCampaignId === String(campaign.id);
                                        return (
                                            <button
                                                key={campaign.id}
                                                type="button"
                                                onClick={() =>
                                                    navigateDashboard({
                                                        campaign_id: campaign.id,
                                                        ...(activeView === 'pipeline' ||
                                                        activeView === 'queue'
                                                            ? { view: activeView }
                                                            : {}),
                                                    })
                                                }
                                                className={pillItemClass(active)}
                                            >
                                                <span className="truncate">{campaign.name}</span>
                                                <span className="shrink-0 font-mono text-[11px] text-[#A0A0A0] dark:text-[#71717A]">
                                                    {campaign.leads_count ?? 0}
                                                </span>
                                            </button>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    </>
                )}
            </div>

            {/* Footer: Extension Pill + Language & Theme Switches + Account */}
            <div className={`pt-4 space-y-2.5 ${isCollapsed ? 'flex flex-col items-center' : ''}`}>
                <ExtensionSyncButton
                    placement="up"
                    compactPill={!isCollapsed}
                    iconOnly={isCollapsed}
                />

                <div
                    className={
                        isCollapsed
                            ? 'flex flex-col items-center gap-2'
                            : 'grid w-full grid-cols-2 gap-1.5'
                    }
                >
                    <LanguageSwitch compact={isCollapsed} fullWidth={!isCollapsed} />
                    <ThemeSwitch compact={isCollapsed} fullWidth={!isCollapsed} />
                </div>

                {user && (
                    <div
                        className={`border-t border-black/[0.06] dark:border-white/[0.08] pt-2.5 ${
                            isCollapsed
                                ? 'flex w-full justify-center'
                                : 'flex items-center justify-between gap-2 pl-2.5 pr-0.5'
                        }`}
                    >
                        {!isCollapsed && (
                            <span
                                title={user.email}
                                className="min-w-0 truncate text-[11.5px] font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                            >
                                {user.name}
                            </span>
                        )}

                        <button
                            type="button"
                            onClick={() => setLogoutConfirmOpen(true)}
                            title={`${t.sidebar.signOut} (${user.name})`}
                            aria-label={t.sidebar.signOut}
                            className={
                                isCollapsed
                                    ? 'inline-flex h-9 w-9 items-center justify-center rounded-full text-[#8D8D8D] hover:bg-black/[0.04] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F2] transition-colors cursor-pointer'
                                    : 'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11.5px] text-[#7D7D7D] hover:bg-black/[0.04] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F2] transition-colors cursor-pointer'
                            }
                        >
                            <LogOut className="h-3.5 w-3.5" />
                            {!isCollapsed && <span>{t.sidebar.signOut}</span>}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );

    return (
        <div className="min-h-screen overflow-x-clip bg-white text-[#191919] dark:bg-[#0F1011] dark:text-[#F4F4F2]">
            {/* Mobile Header */}
            <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-black/[0.05] bg-white/95 px-4 py-2.5 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#111214]/95 lg:hidden">
                <div className="flex min-w-0 items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setMobileSidebarOpen(true)}
                        aria-label={t.sidebar.openMenu}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#1A1B1E]"
                    >
                        <Menu className="h-4 w-4" />
                    </button>
                    <Link href="/" className="inline-flex min-w-0 items-center">
                        <BrandLogo markClassName="h-5 w-5" textClassName="text-[18px]" />
                    </Link>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                    <ThemeSwitch compact />
                    <LanguageSwitch compact />
                    <button
                        type="button"
                        onClick={() => router.get('/discover')}
                        className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#191919] shadow-[0_4px_12px_rgba(0,0,0,0.05)] dark:border-white/[0.1] dark:bg-[#1A1B1E] dark:text-[#F4F4F2]"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t.sidebar.findShort}</span>
                    </button>
                </div>
            </header>

            {drawerMounted && (
                <div
                    className={`fixed inset-0 z-50 flex lg:hidden ${
                        drawerVisible ? 'pointer-events-auto' : 'pointer-events-none'
                    }`}
                >
                    <div
                        className={`fixed inset-0 bg-zinc-950/15 dark:bg-black/55 backdrop-blur-[2px] transition-opacity duration-300 ease-out ${
                            drawerVisible ? 'opacity-100' : 'opacity-0'
                        }`}
                        onClick={() => setMobileSidebarOpen(false)}
                    />
                    <aside
                        className={`relative z-50 flex h-full w-[252px] flex-col bg-white px-4 py-6 shadow-2xl dark:bg-[#131416] dark:border-r dark:border-white/[0.08] transition-transform duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                            drawerVisible ? 'translate-x-0' : '-translate-x-full'
                        }`}
                    >
                        {renderSidebarContent(false)}
                    </aside>
                </div>
            )}

            {/* Borderless Studio Layout */}
            <div className="flex w-full items-start">
                <aside
                    className={`hidden lg:flex lg:sticky lg:top-0 lg:z-30 lg:h-screen shrink-0 select-none caret-transparent flex-col border-r border-black/[0.06] bg-white/95 backdrop-blur-sm dark:border-white/[0.07] dark:bg-[#111214]/95 transition-[width] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] ${
                        sidebarAnimating ? 'overflow-hidden' : 'overflow-visible'
                    } ${sidebarCollapsed ? 'w-[68px]' : 'w-[208px] xl:w-[224px]'}`}
                >
                    <div className="relative h-full w-full">
                        <div
                            aria-hidden={sidebarCollapsed}
                            className={`h-full w-[207px] xl:w-[223px] pl-4 pr-5 pt-5 pb-4 transition-[opacity,transform,visibility] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                sidebarCollapsed
                                    ? 'invisible -translate-x-2.5 opacity-0 pointer-events-none'
                                    : 'visible translate-x-0 opacity-100 delay-[60ms]'
                            }`}
                        >
                            {renderSidebarContent(false)}
                        </div>

                        <div
                            aria-hidden={!sidebarCollapsed}
                            className={`absolute inset-y-0 left-0 w-[67px] px-2 pt-5 pb-4 transition-[opacity,transform,visibility] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                sidebarCollapsed
                                    ? 'visible scale-100 opacity-100 delay-[70ms]'
                                    : 'invisible scale-95 opacity-0 pointer-events-none'
                            }`}
                        >
                            {renderSidebarContent(true)}
                        </div>
                    </div>
                </aside>

                <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-7 lg:px-10 lg:py-7">
                    <div className="mx-auto w-full max-w-[1120px]">{children}</div>
                </main>
            </div>

            <NewDatabaseModal open={newModalOpen} onClose={() => setNewModalOpen(false)} />

            <ConfirmModal
                open={logoutConfirmOpen}
                onClose={() => setLogoutConfirmOpen(false)}
                onConfirm={handleLogout}
                title={t.sidebar.logoutConfirmTitle}
                body={
                    user?.email
                        ? `${user.email} — ${t.sidebar.logoutConfirmBody}`
                        : t.sidebar.logoutConfirmBody
                }
                confirmLabel={t.sidebar.signOut}
                cancelLabel={t.common.cancel}
                tone="dark"
            />
        </div>
    );
}
