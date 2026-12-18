import { useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { LogOut, Menu, Plus, X } from 'lucide-react';
import ExtensionSyncButton from '../Components/ExtensionSyncButton';
import LanguageSwitch from '../Components/LanguageSwitch';
import { LiquidGlassButton } from '../Components/LiquidGlassButton';
import NewDatabaseModal from '../Components/NewDatabaseModal';
import { useLocale } from '../i18n/LocaleContext';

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

    const activeFilters = props.filters || {};
    const onDashboard = url.startsWith('/dashboard');
    const onCampaigns = url.startsWith('/campaigns');

    const activeCampaignId = activeFilters.campaign_id ? String(activeFilters.campaign_id) : '';
    const activeWaFilter = activeFilters.wa_filter || (activeFilters.wa_only ? 'ready' : 'all');
    const activeFollowUp = Boolean(activeFilters.follow_up);
    const activeView = activeFilters.view || 'list';

    const isAllContactsActive =
        onDashboard &&
        !activeCampaignId &&
        activeWaFilter === 'all' &&
        !activeFollowUp &&
        activeView !== 'queue';
    const isWaReadyActive = onDashboard && !activeCampaignId && activeWaFilter === 'ready';
    const isFollowUpActive = onDashboard && !activeCampaignId && activeFollowUp;
    const isQueueActive = onDashboard && activeView === 'queue';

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

    const SidebarContent = (
        <div className="flex h-full flex-col justify-between">
            <div className="flex min-h-0 flex-1 flex-col">
                {/* Wordmark + Sign out */}
                <div className="flex items-center justify-between gap-2 px-2">
                    <Link
                        href="/"
                        className="inline-flex items-center hover:opacity-75 transition-opacity"
                    >
                        <img
                            src="/images/brand/toufuleads-horizontal.png"
                            alt="ToufuLeads"
                            className="h-10 w-auto object-contain"
                        />
                    </Link>

                    <div className="flex items-center gap-1">
                        {user && (
                            <button
                                type="button"
                                onClick={handleLogout}
                                title={`${t.sidebar.signOut} (${user.name})`}
                                aria-label={t.sidebar.signOut}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#9A9A9A] hover:bg-black/[0.04] hover:text-[#191919] transition-colors cursor-pointer"
                            >
                                <LogOut className="h-3.5 w-3.5" />
                            </button>
                        )}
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

                {/* Natural Wabi Liquid-Glass Pill Action */}
                <div className="mt-5 px-1">
                    <LiquidGlassButton
                        type="button"
                        size="compact"
                        onClick={() => {
                            setMobileSidebarOpen(false);
                            setNewModalOpen(true);
                        }}
                    >
                        <Plus className="h-3.5 w-3.5 text-[#5B5B5B]" />
                        <span>{t.sidebar.findBusinesses}</span>
                    </LiquidGlassButton>
                </div>

                {/* Borderless Floating Wabi Pills */}
                <nav className="mt-7 space-y-1">
                    <button
                        type="button"
                        onClick={() => navigateDashboard({})}
                        className={pillItemClass(isAllContactsActive)}
                    >
                        <span>{t.sidebar.allContacts}</span>
                        <span className="font-mono text-[11px] text-[#A0A0A0]">
                            {workspace.totalCount}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => navigateDashboard({ wa_filter: 'ready' })}
                        className={pillItemClass(isWaReadyActive)}
                    >
                        <span>{t.sidebar.waReady}</span>
                        <span className="font-mono text-[11px] text-[#A0A0A0]">
                            {workspace.waCount}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => navigateDashboard({ follow_up: 1 })}
                        className={pillItemClass(isFollowUpActive)}
                    >
                        <span>{t.sidebar.followUp}</span>
                        {workspace.dueCount > 0 && (
                            <span className="font-mono text-[11px] text-[#191919]">
                                {workspace.dueCount}
                            </span>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={() => navigateDashboard({ view: 'queue' })}
                        className={pillItemClass(isQueueActive)}
                    >
                        <span>{t.sidebar.queue}</span>
                    </button>
                </nav>

                {/* Databases List */}
                <div className="mt-8 flex min-h-0 flex-1 flex-col">
                    <div className="flex items-center justify-between px-3.5 pb-1.5 text-[11px] text-[#A0A0A0]">
                        <span>{t.sidebar.databases}</span>
                        <Link
                            href="/campaigns"
                            onClick={() => setMobileSidebarOpen(false)}
                            className={`transition-colors ${
                                onCampaigns ? 'font-medium text-[#191919]' : 'hover:text-[#191919]'
                            }`}
                        >
                            {t.sidebar.manage}
                        </Link>
                    </div>

                    <div className="flex-1 space-y-1 overflow-y-auto">
                        {workspace.campaigns.length === 0 ? (
                            <div className="px-3.5 py-2 text-xs text-[#B0B0B0]">
                                {t.sidebar.noneYet}
                            </div>
                        ) : (
                            workspace.campaigns.map((campaign) => {
                                const active =
                                    onDashboard && activeCampaignId === String(campaign.id);
                                return (
                                    <button
                                        key={campaign.id}
                                        type="button"
                                        onClick={() =>
                                            navigateDashboard({
                                                campaign_id: campaign.id,
                                                ...(activeView === 'pipeline'
                                                    ? { view: 'pipeline' }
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
            </div>

            {/* Footer Extension Pill + Language Switch */}
            <div className="pt-4 px-1 space-y-2.5">
                <ExtensionSyncButton placement="up" compactPill />
                <div className="px-0.5">
                    <LanguageSwitch />
                </div>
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

            {mobileSidebarOpen && (
                <div className="fixed inset-0 z-50 flex lg:hidden">
                    <div
                        className="fixed inset-0 bg-zinc-950/15 backdrop-blur-[2px]"
                        onClick={() => setMobileSidebarOpen(false)}
                    />
                    <aside className="relative z-50 flex h-full w-[252px] flex-col bg-white px-4 py-6 shadow-2xl">
                        {SidebarContent}
                    </aside>
                </div>
            )}

            {/* Borderless Pure White Studio Layout */}
            <div className="mx-auto flex max-w-[1440px] items-start gap-6 xl:gap-10 px-4 py-5 sm:px-6 lg:px-8 sm:py-7">
                <aside className="hidden lg:flex lg:sticky lg:top-7 lg:z-30 lg:h-[calc(100vh-56px)] w-[204px] xl:w-[224px] shrink-0 flex-col">
                    {SidebarContent}
                </aside>

                <main className="min-w-0 flex-1 pb-12">{children}</main>
            </div>

            <NewDatabaseModal open={newModalOpen} onClose={() => setNewModalOpen(false)} />
        </div>
    );
}
