import { useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    CalendarClock,
    ChevronDown,
    Database,
    LogOut,
    Menu,
    MessageCircle,
    PanelLeftClose,
    PanelLeftOpen,
    Plus,
    Puzzle,
    Users,
    X,
} from 'lucide-react';
import ExtensionSyncButton from '../Components/ExtensionSyncButton';
import ConfirmModal from '../Components/ConfirmModal';
import LanguageSwitch from '../Components/LanguageSwitch';
import { LiquidGlassButton } from '../Components/LiquidGlassButton';
import NewDatabaseModal from '../Components/NewDatabaseModal';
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

    const { mounted: drawerMounted, visible: drawerVisible } = useAnimatedPresence(
        mobileSidebarOpen,
        320,
    );

    const toggleSidebarCollapsed = () => {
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
                ? 'border-black/[0.08] bg-white font-medium text-[#191919] shadow-[0_6px_20px_rgba(0,0,0,0.06)]'
                : 'border-transparent text-[#8D8D8D] hover:text-[#191919]'
        }`;

    const iconPillClass = (active) =>
        `relative inline-flex h-10 w-10 items-center justify-center rounded-full border transition-all duration-200 cursor-pointer ${
            active
                ? 'border-black/[0.08] bg-white text-[#191919] shadow-[0_6px_20px_rgba(0,0,0,0.06)]'
                : 'border-transparent text-[#8D8D8D] hover:bg-black/[0.035] hover:text-[#191919]'
        }`;

    const renderSidebarContent = (isCollapsed = false) => (
        <div className="flex h-full flex-col justify-between">
            <div className="flex min-h-0 flex-1 flex-col">
                {/* Brand + Collapse Toggle */}
                {isCollapsed ? (
                    <div className="flex flex-col items-center gap-2.5 select-none caret-transparent">
                        <Link
                            href="/"
                            title="ToufuLeads"
                            draggable={false}
                            className="inline-flex h-9 w-9 select-none caret-transparent items-center justify-center rounded-full hover:opacity-75 focus:outline-none transition-opacity"
                        >
                            <img
                                src="/images/brand/toufuleads-mark.png"
                                alt="ToufuLeads"
                                draggable={false}
                                className="h-7 w-7 select-none object-contain pointer-events-none"
                            />
                        </Link>
                        <button
                            type="button"
                            onClick={toggleSidebarCollapsed}
                            title={t.sidebar.expandSidebar}
                            aria-label={t.sidebar.expandSidebar}
                            className="inline-flex h-8 w-8 select-none caret-transparent items-center justify-center rounded-full border border-black/[0.06] bg-white text-[#7D7D7D] shadow-2xs hover:border-black/15 hover:text-[#191919] focus:outline-none transition-all cursor-pointer"
                        >
                            <PanelLeftOpen className="h-3.5 w-3.5" />
                        </button>
                    </div>
                ) : (
                    <div className="flex items-center justify-between gap-2 px-1.5 select-none caret-transparent">
                        <Link
                            href="/"
                            draggable={false}
                            className="inline-flex select-none caret-transparent items-center hover:opacity-75 focus:outline-none transition-opacity"
                        >
                            <img
                                src="/images/brand/toufuleads-horizontal.png"
                                alt="ToufuLeads"
                                draggable={false}
                                className="h-9 w-auto select-none object-contain pointer-events-none"
                            />
                        </Link>

                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={toggleSidebarCollapsed}
                                title={t.sidebar.collapseSidebar}
                                aria-label={t.sidebar.collapseSidebar}
                                className="hidden lg:inline-flex h-7 w-7 select-none caret-transparent items-center justify-center rounded-full text-[#9A9A9A] hover:bg-black/[0.04] hover:text-[#191919] focus:outline-none transition-colors cursor-pointer"
                            >
                                <PanelLeftClose className="h-3.5 w-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setMobileSidebarOpen(false)}
                                aria-label={t.sidebar.closeMenu}
                                className="lg:hidden inline-flex h-7 w-7 items-center justify-center rounded-full text-[#8D8D8D]"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                )}

                {/* Find Businesses Action */}
                <div className={`mt-5 ${isCollapsed ? 'flex justify-center' : 'px-1'}`}>
                    {isCollapsed ? (
                        <button
                            type="button"
                            onClick={() => setNewModalOpen(true)}
                            title={t.sidebar.findBusinesses}
                            aria-label={t.sidebar.findBusinesses}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#191919] shadow-[0_6px_18px_rgba(0,0,0,0.06)] hover:border-black/20 hover:scale-[1.03] active:scale-[0.97] transition-all cursor-pointer"
                        >
                            <Plus className="h-4 w-4" />
                        </button>
                    ) : (
                        <LiquidGlassButton
                            type="button"
                            size="compact"
                            onClick={() => {
                                setMobileSidebarOpen(false);
                                setNewModalOpen(true);
                            }}
                        >
                            <Plus className="h-3.5 w-3.5 text-[#5B5B5B]" />
                            <span className="whitespace-nowrap">{t.sidebar.findBusinesses}</span>
                        </LiquidGlassButton>
                    )}
                </div>

                {/* Primary Navigation */}
                {isCollapsed ? (
                    <nav className="mt-6 flex flex-col items-center gap-1.5">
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
                    </nav>
                ) : (
                    <>
                        <nav className="mt-7 space-y-1">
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
                                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#9A9A9A] transition-colors hover:bg-black/[0.04] hover:text-[#191919] cursor-pointer"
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
                                        <div className="mt-1.5 ml-3.5 space-y-0.5 border-l border-black/[0.08] pl-2.5">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    navigateDashboard({ wa_filter: 'ready' })
                                                }
                                                className={`flex w-full items-center justify-between gap-2 rounded-full border px-3 py-1.5 text-[12.5px] tracking-[-0.01em] transition-all duration-200 cursor-pointer ${
                                                    isWaReadyActive
                                                        ? 'border-black/[0.08] bg-white font-medium text-[#191919] shadow-[0_4px_14px_rgba(0,0,0,0.05)]'
                                                        : 'border-transparent text-[#8D8D8D] hover:text-[#191919]'
                                                }`}
                                            >
                                                <span className="whitespace-nowrap">
                                                    {t.sidebar.waReady}
                                                </span>
                                                <span className="font-mono text-[11px] text-[#A0A0A0]">
                                                    {workspace.waCount}
                                                </span>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => navigateDashboard({ follow_up: 1 })}
                                                className={`flex w-full items-center justify-between gap-2 rounded-full border px-3 py-1.5 text-[12.5px] tracking-[-0.01em] transition-all duration-200 cursor-pointer ${
                                                    isFollowUpActive
                                                        ? 'border-black/[0.08] bg-white font-medium text-[#191919] shadow-[0_4px_14px_rgba(0,0,0,0.05)]'
                                                        : 'border-transparent text-[#8D8D8D] hover:text-[#191919]'
                                                }`}
                                            >
                                                <span className="whitespace-nowrap">
                                                    {t.sidebar.followUp}
                                                </span>
                                                {workspace.dueCount > 0 && (
                                                    <span className="font-mono text-[11px] text-[#191919]">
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
                        </nav>

                        {/* Databases List */}
                        <div className="mt-7 flex min-h-0 flex-1 flex-col">
                            <div className="flex items-center justify-between px-3.5 pb-1.5 text-[11px] text-[#A0A0A0]">
                                <span>{t.sidebar.databases}</span>
                                <Link
                                    href="/campaigns"
                                    onClick={() => setMobileSidebarOpen(false)}
                                    className={`transition-colors ${
                                        onCampaigns
                                            ? 'font-medium text-[#191919]'
                                            : 'hover:text-[#191919]'
                                    }`}
                                >
                                    {t.sidebar.manage}
                                </Link>
                            </div>

                            <div className="wabi-scroll flex-1 space-y-1 overflow-y-auto pr-0.5">
                                {workspace.campaigns.length === 0 ? (
                                    <div className="px-3.5 py-2 text-xs text-[#B0B0B0]">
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
                                                <span className="shrink-0 font-mono text-[11px] text-[#A0A0A0]">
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

            {/* Footer: Extension Pill + Language Switch + Bottom Logout */}
            <div className={`pt-4 space-y-2.5 ${isCollapsed ? 'flex flex-col items-center' : 'px-1'}`}>
                <ExtensionSyncButton
                    placement="up"
                    compactPill={!isCollapsed}
                    iconOnly={isCollapsed}
                />

                <div className={isCollapsed ? '' : 'px-0.5'}>
                    <LanguageSwitch compact={isCollapsed} />
                </div>

                {user && (
                    <div
                        className={`border-t border-black/[0.06] pt-2.5 ${
                            isCollapsed
                                ? 'flex w-full justify-center'
                                : 'flex items-center justify-between gap-2 px-1'
                        }`}
                    >
                        {!isCollapsed && (
                            <span
                                title={user.email}
                                className="min-w-0 truncate text-[11.5px] text-[#7D7D7D]"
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
                                    ? 'inline-flex h-9 w-9 items-center justify-center rounded-full text-[#8D8D8D] hover:bg-black/[0.04] hover:text-[#191919] transition-colors cursor-pointer'
                                    : 'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] text-[#7D7D7D] hover:bg-black/[0.04] hover:text-[#191919] transition-colors cursor-pointer'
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
        <div className="min-h-screen overflow-x-clip bg-white text-[#191919]">
            {/* Mobile Header */}
            <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-black/[0.05] bg-white/95 px-4 py-2.5 backdrop-blur-md lg:hidden">
                <div className="flex min-w-0 items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setMobileSidebarOpen(true)}
                        aria-label={t.sidebar.openMenu}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-white"
                    >
                        <Menu className="h-4 w-4" />
                    </button>
                    <Link href="/" className="inline-flex min-w-0 items-center">
                        <img
                            src="/images/brand/toufuleads-horizontal.png"
                            alt="ToufuLeads"
                            className="h-7 sm:h-8 w-auto object-contain"
                        />
                    </Link>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                    <LanguageSwitch />
                    <button
                        type="button"
                        onClick={() => setNewModalOpen(true)}
                        className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#191919] shadow-[0_4px_12px_rgba(0,0,0,0.05)]"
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
                        className={`fixed inset-0 bg-zinc-950/15 backdrop-blur-[2px] transition-opacity duration-300 ease-out ${
                            drawerVisible ? 'opacity-100' : 'opacity-0'
                        }`}
                        onClick={() => setMobileSidebarOpen(false)}
                    />
                    <aside
                        className={`relative z-50 flex h-full w-[252px] flex-col bg-white px-4 py-6 shadow-2xl transition-transform duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                            drawerVisible ? 'translate-x-0' : '-translate-x-full'
                        }`}
                    >
                        {renderSidebarContent(false)}
                    </aside>
                </div>
            )}

            {/* Borderless Pure White Studio Layout */}
            <div className="mx-auto flex max-w-[1440px] items-start gap-6 xl:gap-10 px-4 py-5 sm:px-6 lg:px-8 sm:py-7">
                <aside
                    className={`hidden lg:flex lg:sticky lg:top-7 lg:z-30 lg:h-[calc(100vh-56px)] shrink-0 select-none caret-transparent flex-col transition-[width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        sidebarCollapsed ? 'w-[68px]' : 'w-[208px] xl:w-[224px]'
                    }`}
                >
                    {renderSidebarContent(sidebarCollapsed)}
                </aside>

                <main className="min-w-0 flex-1 pb-8 lg:pb-0">{children}</main>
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
