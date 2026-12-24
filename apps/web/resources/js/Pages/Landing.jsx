import { useEffect, useRef, useState } from 'react';
import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    CheckCheck,
    ChevronLeft,
    Download,
    Kanban,
    LayoutDashboard,
    MapPin,
    MessageSquareText,
    Phone,
    Search,
    Settings2,
    Sparkles,
    Wand2,
} from 'lucide-react';
import BrandLogo from '../Components/BrandLogo';
import IPhoneFrame from '../Components/IPhoneFrame';
import LanguageSwitch from '../Components/LanguageSwitch';
import { LiquidGlassLink } from '../Components/LiquidGlassButton';
import MorphHeadline from '../Components/MorphHeadline';
import ProviderLogo from '../Components/ProviderLogo';
import ThemeSwitch from '../Components/ThemeSwitch';
import { useLocale } from '../i18n/LocaleContext';
import {
    CLOSING_ICONS,
    CONTINUITY_ICONS,
    HERO_ICONS,
    NICHE_ICONS,
} from '../config/icons';

const SHOWCASE_VIEWS = [
    {
        id: 'discover',
        icon: Sparkles,
        image: '/images/showcase/discover-desktop.jpg',
        alt: 'ToufuLeads AI Discovery Hub finding Jakarta digital marketing agencies with contact details',
    },
    {
        id: 'contacts',
        icon: LayoutDashboard,
        image: '/images/showcase/dashboard-desktop-v2.jpg',
        alt: 'ToufuLeads All Contacts dashboard with right Inspector panel and AI personalization',
    },
    {
        id: 'pipeline',
        icon: Kanban,
        image: '/images/showcase/pipeline-desktop.png',
        alt: 'ToufuLeads Kanban pipeline across Cold, Warm, and Hot stages',
    },
    {
        id: 'settings',
        icon: Settings2,
        image: '/images/showcase/settings-byok-desktop.png',
        alt: 'ToufuLeads BYOK AI & Integrations settings with provider logos',
    },
    {
        id: 'maps',
        icon: MapPin,
        image: '/images/showcase/maps-desktop.png',
        alt: 'ToufuLeads Chrome extension extracting leads from Google Maps',
    },
];

const BYOK_AI_LOGOS = [
    { id: 'gemini', label: 'Gemini' },
    { id: 'openai', label: 'OpenAI' },
    { id: 'anthropic', label: 'Claude' },
    { id: 'openrouter', label: 'OpenRouter' },
    { id: 'groq', label: 'Groq' },
    { id: 'deepseek', label: 'DeepSeek' },
    { id: 'custom', label: 'Ollama / Custom' },
];

const BYOK_SEARCH_LOGOS = [
    { id: 'serper', label: 'Serper' },
    { id: 'tavily', label: 'Tavily' },
    { id: 'brave', label: 'Brave' },
    { id: 'exa', label: 'Exa' },
    { id: 'duckduckgo', label: 'DuckDuckGo' },
    { id: 'custom', label: 'SearXNG / Custom' },
];

export default function Landing() {
    const { props } = usePage();
    const user = props.auth?.user;
    const { locale, t } = useLocale();

    const [activeDeck, setActiveDeck] = useState(1);
    const [deckLeadStages, setDeckLeadStages] = useState({
        0: 'hot',
        1: 'warm',
        2: 'cold',
        3: 'cold',
    });

    const [activeViewIndex, setActiveViewIndex] = useState(0);
    const [viewAutoPlay, setViewAutoPlay] = useState(true);

    const continuityRef = useRef(null);
    const [clipProgress, setClipProgress] = useState(0);

    useEffect(() => {
        if (!viewAutoPlay) return undefined;
        const timer = setInterval(() => {
            setActiveViewIndex((prev) => (prev + 1) % SHOWCASE_VIEWS.length);
        }, 4200);
        return () => clearInterval(timer);
    }, [viewAutoPlay]);

    useEffect(() => {
        let rafId = 0;

        const updateClip = () => {
            const el = continuityRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            const viewportHeight = window.innerHeight || 800;

            if (rect.bottom < viewportHeight) {
                const raw = (viewportHeight - rect.bottom) / Math.max(rect.height * 0.45, 220);
                setClipProgress(Math.min(Math.max(raw, 0), 1));
            } else {
                setClipProgress(0);
            }
        };

        const onScroll = () => {
            cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(updateClip);
        };

        updateClip();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
    }, []);

    const activeView = SHOWCASE_VIEWS[activeViewIndex];

    const tabTrackRef = useRef(null);
    const tabBtnRefs = useRef([]);
    const [pillBox, setPillBox] = useState({ x: 0, y: 0, w: 0, h: 0, ready: false });

    useEffect(() => {
        const updatePill = () => {
            const btn = tabBtnRefs.current[activeViewIndex];
            if (!btn) return;
            setPillBox({
                x: btn.offsetLeft,
                y: btn.offsetTop,
                w: btn.offsetWidth,
                h: btn.offsetHeight,
                ready: true,
            });
        };

        updatePill();
        window.addEventListener('resize', updatePill, { passive: true });
        return () => window.removeEventListener('resize', updatePill);
    }, [activeViewIndex, locale]);

    const getDeckPositionClass = (index) => {
        if (index === activeDeck) return 'is-front';
        if ((index + 1) % 3 === activeDeck) return 'is-left';
        return 'is-right';
    };

    const cycleDeckStage = (idx) => {
        const order = ['cold', 'warm', 'hot'];
        setDeckLeadStages((prev) => {
            const next = order[(order.indexOf(prev[idx]) + 1) % order.length];
            return { ...prev, [idx]: next };
        });
    };

    const stageMeta = {
        cold: {
            label: 'Cold',
            dot: 'bg-zinc-400',
            pill: 'border-zinc-200/90 bg-white text-zinc-600 dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-zinc-300',
        },
        warm: {
            label: 'Warm',
            dot: 'bg-amber-500',
            pill: 'border-amber-200/90 bg-amber-50/70 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/50 dark:text-amber-200',
        },
        hot: {
            label: 'Hot',
            dot: 'bg-rose-500',
            pill: 'border-rose-200/90 bg-rose-50/70 text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-200',
        },
    };

    const featureCards = [
        {
            icon: Search,
            title: t.landing.features.enrichTitle,
            desc: t.landing.features.enrichDesc,
        },
        {
            icon: Wand2,
            title: t.landing.features.tidyTitle,
            desc: t.landing.features.tidyDesc,
        },
        {
            icon: MessageSquareText,
            title: t.landing.features.outreachTitle,
            desc: t.landing.features.outreachDesc,
        },
        {
            icon: Download,
            title: t.landing.features.exportTitle,
            desc: t.landing.features.exportDesc,
        },
    ];

    const insetPx = Math.round(clipProgress * 28);
    const radiusPx = Math.round(clipProgress * 48);

    return (
        <div className="min-h-screen overflow-x-clip bg-white text-[#191919] dark:bg-[#0F1011] dark:text-[#F4F4F2]">
            <Head title={t.landing.pageTitle} />

            {/* Floating Minimal Header */}
            <header className="fixed inset-x-0 top-0 z-50 pointer-events-none bg-gradient-to-b from-white via-white/85 to-transparent dark:from-[#0F1011] dark:via-[#0F1011]/85 dark:to-transparent px-3.5 py-3 sm:px-8 sm:py-6">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
                    <Link
                        href="/"
                        className="pointer-events-auto group inline-flex shrink-0 items-center transition-transform duration-300 ease-[cubic-bezier(0.25,1,0.5,1)] hover:scale-[1.04] origin-left"
                    >
                        <BrandLogo
                            markClassName="h-7 w-7 sm:h-9 sm:w-9"
                            textClassName="text-[19px] sm:text-[26px]"
                            className="transition-opacity duration-300 group-hover:opacity-80"
                        />
                    </Link>

                    <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-4">
                        <nav className="hidden md:flex items-center gap-5 text-sm text-[#6B6B66] dark:text-[#A1A1AA] mr-2">
                            <a href="#showcase" className="transition-colors hover:text-[#191919] dark:hover:text-[#F4F4F2]">
                                {t.landing.navShowcase}
                            </a>
                            <a href="#features" className="transition-colors hover:text-[#191919] dark:hover:text-[#F4F4F2]">
                                {t.landing.navFeatures}
                            </a>
                        </nav>

                        <div className="flex items-center gap-1.5 sm:hidden">
                            <ThemeSwitch compact />
                            <LanguageSwitch compact />
                        </div>
                        <div className="hidden sm:flex items-center gap-3">
                            <ThemeSwitch />
                            <LanguageSwitch />
                        </div>
                        {!user && (
                            <Link
                                href="/login"
                                className="hidden sm:inline-block text-sm font-medium text-[#5B5B5B] transition-colors hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2]"
                            >
                                {t.common.signIn}
                            </Link>
                        )}
                        <LiquidGlassLink
                            href={user ? '/discover' : '/register'}
                            size="sm"
                        >
                            <span>
                                {user ? t.common.openDashboard : t.landing.getStartedHeader}
                            </span>
                        </LiquidGlassLink>
                    </div>
                </div>
            </header>

            {/* Section 1: Hero + Interactive 3-Card Fanned Deck */}
            <section className="px-4 pt-24 pb-14 sm:px-8 sm:pt-40 sm:pb-24">
                <div className="mx-auto max-w-4xl text-center">
                    <div className="blur-in">
                        <MorphHeadline
                            as="h1"
                            lines={t.landing.heroLines}
                            icons={HERO_ICONS}
                            entrancePhrase={t.landing.heroEntrancePhrase}
                            className="font-serif font-normal text-[clamp(36px,5.2vw,68px)] leading-[1.03] tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2]"
                        />
                    </div>

                    <p
                        className="blur-in mx-auto mt-6 max-w-[30em] text-[clamp(17px,15px+0.6vw,22px)] leading-[1.45] tracking-[-0.015em] text-[#6B6B66] dark:text-[#A1A1AA] [text-wrap:balance]"
                        style={{ animationDelay: '90ms' }}
                    >
                        {t.landing.heroSubtitleBefore}
                        <span className="font-mono text-[0.86em] text-[#0EA874]">628...</span>
                        {t.landing.heroSubtitleAfter}
                    </p>

                    <div
                        className="blur-in mt-9 flex flex-wrap items-center justify-center gap-4"
                        style={{ animationDelay: '160ms' }}
                    >
                        <LiquidGlassLink href={user ? '/discover' : '/register'} size="md">
                            <Sparkles className="h-4 w-4 text-[#0EA874]" />
                            <span>
                                {user ? t.common.openDashboard : t.landing.heroCtaPrimary}
                            </span>
                        </LiquidGlassLink>

                        <LiquidGlassLink href="#showcase" size="md">
                            <LayoutDashboard className="h-4 w-4 text-zinc-700 dark:text-zinc-200" />
                            <span>{t.landing.heroCtaSecondary}</span>
                        </LiquidGlassLink>
                    </div>
                </div>

                {/* Fanned 3-Phone Realistic Hardware Deck */}
                <div className="hero-deck-stage relative -mx-4 mt-8 sm:mx-auto sm:mt-10 h-[415px] sm:h-[515px] max-w-[960px] overflow-hidden">
                    {/* Phone 0 (Left): AI Discovery Preview */}
                    <div
                        onClick={() => setActiveDeck(0)}
                        className={`hero-deck-card ${getDeckPositionClass(0)} w-[216px] sm:w-[286px] h-[440px] sm:h-[530px]`}
                    >
                        <IPhoneFrame className="h-full w-full" screenClassName="bg-[#F8F8F6] dark:bg-[#121316]">
                            <div className="px-3.5 pt-2">
                                <div className="flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-[10.5px] text-zinc-700 shadow-2xs dark:border-white/[0.1] dark:bg-[#1B1C20] dark:text-zinc-200">
                                    <Search className="h-3 w-3 shrink-0 text-[#0EA874]" />
                                    <span className="truncate">{t.landing.mockup.aiQuery}</span>
                                </div>

                                <div className="mt-3 flex items-center justify-between px-0.5 text-[10px] font-medium text-[#6B6B66] dark:text-[#A1A1AA]">
                                    <span className="inline-flex items-center gap-1">
                                        <Sparkles className="h-3 w-3 text-[#0EA874]" />
                                        {t.landing.mockup.aiBadge}
                                    </span>
                                    <span className="rounded-full bg-black/[0.04] px-2 py-0.5 dark:bg-white/[0.07]">
                                        Auto (AI)
                                    </span>
                                </div>

                                <div className="mt-2.5 space-y-2">
                                    {[
                                        { name: 'TS Media', score: '95', info: '628132170415 · sales@tsmedia.id' },
                                        { name: 'PT Adtree Digital', score: '98', info: 'info@adtree.co.id' },
                                        { name: 'Crimson Agency', score: '85', info: 'hello@crimson.agency' },
                                    ].map((item) => (
                                        <div
                                            key={item.name}
                                            className="rounded-2xl border border-black/[0.06] bg-white p-2.5 shadow-2xs dark:border-white/[0.08] dark:bg-[#1A1B1F]"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="truncate text-[11.5px] font-medium text-[#191919] dark:text-[#F4F4F2]">
                                                    {item.name}
                                                </span>
                                                <span className="font-mono text-[10px] font-medium text-[#0EA874]">
                                                    {item.score}
                                                </span>
                                            </div>
                                            <div className="mt-1 truncate font-mono text-[9.5px] text-[#6B6B66] dark:text-[#A1A1AA]">
                                                {item.info}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-2.5 py-1 text-[10px] font-medium text-[#191919] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-[#0EA874]" />
                                    {t.landing.mockup.savedBadge}
                                </div>
                            </div>
                        </IPhoneFrame>
                    </div>

                    {/* Phone 1 (Center / Front): WhatsApp Business Conversation */}
                    <div
                        onClick={() => setActiveDeck(1)}
                        className={`hero-deck-card ${getDeckPositionClass(1)} w-[216px] sm:w-[286px] h-[440px] sm:h-[530px]`}
                    >
                        <IPhoneFrame className="h-full w-full" screenClassName="bg-[#EFEAE2] dark:bg-[#0B141A]">
                            {/* WhatsApp Top Bar */}
                            <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#F7F7F7]/95 px-3 py-2 backdrop-blur-sm dark:border-white/[0.08] dark:bg-[#1F2C34]/95">
                                <div className="flex items-center gap-2 min-w-0">
                                    <ChevronLeft className="h-4 w-4 shrink-0 text-zinc-600 dark:text-zinc-300" />
                                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#191919] text-[10px] font-semibold text-white dark:bg-[#0EA874]">
                                        DR
                                    </div>
                                    <div className="min-w-0">
                                        <div className="truncate text-[11.5px] font-semibold text-[#191919] dark:text-[#E9EDEF] leading-tight">
                                            DRBRAND Agency
                                        </div>
                                        <div className="font-mono text-[9.5px] text-emerald-700 dark:text-emerald-400">
                                            6281343262720
                                        </div>
                                    </div>
                                </div>
                                <Phone className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                            </div>

                            {/* Chat Messages */}
                            <div className="space-y-2.5 px-3 py-3 text-[11px] leading-[1.38] text-[#191919] dark:text-[#E9EDEF]">
                                <div className="mx-auto w-fit rounded-full bg-white/80 px-2.5 py-0.5 text-[9.5px] text-zinc-500 shadow-2xs dark:bg-[#182229]/90 dark:text-[#8696A0]">
                                    {t.landing.mockup.today}
                                </div>

                                <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-[#D9FDD3] px-3 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#005C4B]">
                                    <p>{t.landing.mockup.msg1}</p>
                                    <div className="mt-1 flex items-center justify-end gap-1 text-[9px] text-zinc-500 dark:text-white/60">
                                        <span>09:42</span>
                                        <CheckCheck className="h-3 w-3 text-sky-500 dark:text-[#53BDEB]" />
                                    </div>
                                </div>

                                <div className="mr-auto max-w-[84%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#202C33]">
                                    <p>{t.landing.mockup.msg2}</p>
                                    <div className="mt-1 text-right text-[9px] text-zinc-400 dark:text-[#8696A0]">
                                        09:44
                                    </div>
                                </div>

                                <div className="ml-auto max-w-[78%] rounded-2xl rounded-tr-sm bg-[#D9FDD3] px-3 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#005C4B]">
                                    <p>{t.landing.mockup.msg3}</p>
                                    <div className="mt-1 flex items-center justify-end gap-1 text-[9px] text-zinc-500 dark:text-white/60">
                                        <span>09:45</span>
                                        <CheckCheck className="h-3 w-3 text-sky-500 dark:text-[#53BDEB]" />
                                    </div>
                                </div>
                            </div>
                        </IPhoneFrame>
                    </div>

                    {/* Phone 2 (Right): ToufuLeads Mobile Pipeline */}
                    <div
                        onClick={() => setActiveDeck(2)}
                        className={`hero-deck-card ${getDeckPositionClass(2)} w-[216px] sm:w-[286px] h-[440px] sm:h-[530px]`}
                    >
                        <IPhoneFrame className="h-full w-full" screenClassName="bg-[#FBFBFB] dark:bg-[#141517]">
                            <div className="border-b border-zinc-200/70 bg-white px-4 pt-1 pb-2.5 dark:border-white/[0.08] dark:bg-[#18191C]">
                                <div className="flex items-baseline justify-between">
                                    <span className="font-serif text-lg text-[#191919] dark:text-[#F4F4F2]">
                                        {t.landing.mockup.leads}
                                    </span>
                                    <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                                        11 · 8 wa
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-2 p-3">
                                {[
                                    {
                                        name: 'Bramasta Digital Agency',
                                        meta: '6288216392513',
                                        isWa: true,
                                    },
                                    {
                                        name: 'DRBRAND AGENCY',
                                        meta: '6281343262720',
                                        isWa: true,
                                    },
                                    {
                                        name: 'Katarsa Creative',
                                        meta: '6281283858423',
                                        isWa: true,
                                    },
                                    {
                                        name: 'Rayya · Creator',
                                        meta: '@rr.rayya',
                                        isWa: false,
                                    },
                                ].map((row, idx) => {
                                    const st = stageMeta[deckLeadStages[idx] || 'cold'];
                                    return (
                                        <div
                                            key={row.name}
                                            onClick={(e) => {
                                                if (activeDeck === 2) {
                                                    e.stopPropagation();
                                                    cycleDeckStage(idx);
                                                }
                                            }}
                                            className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-200/75 bg-white px-3 py-2.5 shadow-2xs dark:border-white/[0.08] dark:bg-[#1B1C20]"
                                        >
                                            <div className="min-w-0">
                                                <div className="truncate text-[11.5px] font-medium text-[#191919] dark:text-[#F4F4F2]">
                                                    {row.name}
                                                </div>
                                                <div className="mt-0.5 flex items-center gap-1.5">
                                                    {row.isWa ? (
                                                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#0EA874]">
                                                            <span className="h-1.5 w-1.5 rounded-full bg-[#0EA874]" />
                                                            {row.meta}
                                                        </span>
                                                    ) : (
                                                        <span className="font-mono text-[10px] text-[#8D8D8D] dark:text-[#A1A1AA]">
                                                            {row.meta}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium cursor-pointer ${st.pill}`}
                                            >
                                                <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                                                {st.label}
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        </IPhoneFrame>
                    </div>
                </div>
            </section>

            {/* Section 2: Interactive Live Product Showcase Tabs */}
            <section id="showcase" className="px-4 py-16 sm:px-8 sm:py-24">
                <div className="mx-auto max-w-4xl text-center">
                    <MorphHeadline
                        as="h2"
                        lines={t.landing.nichesTitle}
                        icons={NICHE_ICONS}
                        className="font-sans font-normal text-[clamp(28px,4vw,52px)] leading-[1.04] tracking-[-0.04em] text-[#191919] dark:text-[#F4F4F2]"
                    />
                    <p className="mx-auto mt-4 max-w-xl text-[clamp(15.5px,1.35vw,19px)] text-[#5B5B5B] dark:text-[#A1A1AA]">
                        {t.landing.nichesSubtitle}
                    </p>
                </div>

                {/* Sliding Glass Pill Tab Bar */}
                <div className="mx-auto mt-9 flex max-w-4xl justify-center">
                    <div
                        ref={tabTrackRef}
                        className="relative inline-flex flex-wrap items-center justify-center gap-1 rounded-full border border-black/[0.05] bg-[#F8F8F6] p-1 dark:border-white/[0.07] dark:bg-[#161719]"
                    >
                        {pillBox.ready && (
                            <span
                                aria-hidden="true"
                                className="pointer-events-none absolute left-0 top-0 rounded-full border border-black/[0.07] bg-white shadow-[0_4px_14px_rgba(0,0,0,0.06)] dark:border-white/[0.12] dark:bg-[#23252A] dark:shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-[transform,width,height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                style={{
                                    width: `${pillBox.w}px`,
                                    height: `${pillBox.h}px`,
                                    transform: `translate3d(${pillBox.x}px, ${pillBox.y}px, 0)`,
                                }}
                            />
                        )}

                        {SHOWCASE_VIEWS.map((view, idx) => {
                            const active = idx === activeViewIndex;
                            const Icon = view.icon;
                            return (
                                <button
                                    key={view.id}
                                    ref={(el) => {
                                        tabBtnRefs.current[idx] = el;
                                    }}
                                    type="button"
                                    onClick={() => {
                                        setActiveViewIndex(idx);
                                        setViewAutoPlay(false);
                                    }}
                                    className={`relative z-10 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] sm:px-4 sm:py-2 sm:text-[13.5px] tracking-[-0.015em] transition-colors duration-300 cursor-pointer ${
                                        active
                                            ? 'font-medium text-[#191919] dark:text-[#F4F4F2]'
                                            : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                                    }`}
                                >
                                    <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#0EA874]' : ''}`} />
                                    <span>{t.landing.showcaseTabs[view.id]}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Desktop Product Frame with Crossfade */}
                <div className="mx-auto mt-8 max-w-5xl">
                    <div className="rounded-[22px] sm:rounded-[28px] border border-black/[0.08] bg-[#F8F8F6] p-1.5 sm:p-2.5 shadow-[0_24px_70px_rgba(0,0,0,0.08)] dark:border-white/[0.1] dark:bg-[#161719] dark:shadow-[0_28px_80px_rgba(0,0,0,0.6)]">
                        <div className="flex items-center gap-1.5 px-3 pb-2 pt-1">
                            <span className="h-2.5 w-2.5 rounded-full bg-black/[0.09] dark:bg-white/[0.14]" />
                            <span className="h-2.5 w-2.5 rounded-full bg-black/[0.09] dark:bg-white/[0.14]" />
                            <span className="h-2.5 w-2.5 rounded-full bg-black/[0.09] dark:bg-white/[0.14]" />
                            <span className="ml-2 truncate font-mono text-[10.5px] text-[#8D8D8D] dark:text-[#71717A]">
                                toufuleads.vercel.app
                            </span>
                        </div>
                        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[15px] sm:rounded-[18px] border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#111214]">
                            {SHOWCASE_VIEWS.map((view, idx) => {
                                const isActive = idx === activeViewIndex;
                                return (
                                    <img
                                        key={view.id}
                                        src={view.image}
                                        alt={view.alt}
                                        className={`absolute inset-0 block h-full w-full object-cover object-top transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] dark:brightness-[0.86] dark:contrast-[1.04] ${
                                            isActive
                                                ? 'z-10 opacity-100 scale-100 blur-0'
                                                : 'z-0 opacity-0 scale-[0.99] blur-[3px] pointer-events-none'
                                        }`}
                                    />
                                );
                            })}
                        </div>
                    </div>

                    <p className="mx-auto mt-5 max-w-2xl text-center text-xs sm:text-sm text-[#6B6B66] dark:text-[#A1A1AA]">
                        {t.landing.showcaseCaptions[activeView.id]}
                    </p>
                </div>
            </section>

            {/* Section 3: Editorial Workflow Index */}
            <section id="features" className="px-4 py-16 sm:px-8 sm:py-24">
                <div className="mx-auto max-w-5xl">
                    <div className="flex flex-col gap-4 pb-10 sm:flex-row sm:items-end sm:justify-between sm:pb-12">
                        <h2 className="font-serif text-[clamp(30px,4vw,48px)] font-normal leading-[1.06] tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2]">
                            <span className="block">{t.landing.featuresTitle[0]}</span>
                            <span className="block">{t.landing.featuresTitle[1]}</span>
                        </h2>
                        <p className="max-w-sm text-sm leading-relaxed text-[#5B5B5B] dark:text-[#A1A1AA]">
                            {t.landing.featuresSubtitle}
                        </p>
                    </div>

                    <div className="divide-y divide-black/[0.08] border-y border-black/[0.08] dark:divide-white/[0.1] dark:border-white/[0.1]">
                        {featureCards.map((card, idx) => {
                            const Icon = card.icon;
                            return (
                                <div
                                    key={card.title}
                                    className="group grid gap-3 py-6 transition-colors sm:grid-cols-[56px_minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center sm:gap-6 sm:py-7"
                                >
                                    <div className="flex items-center gap-3 sm:block">
                                        <span className="font-mono text-xs text-[#0EA874]">
                                            {String(idx + 1).padStart(2, '0')}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-3">
                                        <Icon className="h-4 w-4 shrink-0 text-[#191919] transition-colors group-hover:text-[#0EA874] dark:text-[#F4F4F2]" />
                                        <h3 className="text-[17px] font-medium tracking-[-0.015em] text-[#191919] dark:text-[#F4F4F2]">
                                            {card.title}
                                        </h3>
                                    </div>

                                    <p className="text-sm leading-relaxed text-[#5B5B5B] dark:text-[#A1A1AA]">
                                        {card.desc}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* Section 4: Multi-Provider BYOK Logo Strip */}
            <section className="px-4 py-12 sm:px-8 sm:py-16">
                <div className="mx-auto max-w-5xl rounded-3xl border border-black/[0.06] bg-white px-6 py-8 sm:px-10 sm:py-10 shadow-[0_8px_30px_rgba(0,0,0,0.03)] dark:border-white/[0.08] dark:bg-[#141518]">
                    <div className="mx-auto max-w-2xl text-center">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.07] bg-[#F8F8F6] px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5B5B5B] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#A1A1AA]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#0EA874]" />
                            {t.landing.byokEyebrow}
                        </span>
                        <h3 className="mt-4 font-serif text-2xl sm:text-3xl font-normal tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2]">
                            {t.landing.byokTitle}
                        </h3>
                        <p className="mt-2 text-xs sm:text-sm text-[#6B6B66] dark:text-[#A1A1AA]">
                            {t.landing.byokSubtitle}
                        </p>
                    </div>

                    <div className="mt-8 space-y-5">
                        <div>
                            <div className="mb-2.5 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-[#8D8D8D] dark:text-[#71717A]">
                                {t.landing.byokAiLabel}
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2">
                                {BYOK_AI_LOGOS.map((item) => (
                                    <span
                                        key={item.id}
                                        className="inline-flex items-center gap-2 rounded-full border border-black/[0.07] bg-[#FAFAFA] px-3.5 py-1.5 text-xs font-medium text-[#191919] dark:border-white/[0.09] dark:bg-[#1B1C20] dark:text-[#E4E4E7]"
                                    >
                                        <ProviderLogo id={item.id} kind="ai" className="h-3.5 w-3.5" />
                                        <span>{item.label}</span>
                                    </span>
                                ))}
                            </div>
                        </div>

                        <div>
                            <div className="mb-2.5 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-[#8D8D8D] dark:text-[#71717A]">
                                {t.landing.byokSearchLabel}
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2">
                                {BYOK_SEARCH_LOGOS.map((item) => (
                                    <span
                                        key={item.id}
                                        className="inline-flex items-center gap-2 rounded-full border border-black/[0.07] bg-[#FAFAFA] px-3.5 py-1.5 text-xs font-medium text-[#191919] dark:border-white/[0.09] dark:bg-[#1B1C20] dark:text-[#E4E4E7]"
                                    >
                                        <ProviderLogo id={item.id} kind="search" className="h-3.5 w-3.5" />
                                        <span>{item.label}</span>
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Section 5: Desktop <-> Mobile Continuity with Fresh Screenshots */}
            <section id="continuity" className="pt-14 pb-20 sm:pt-20 sm:pb-28">
                <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
                    <MorphHeadline
                        as="h2"
                        lines={t.landing.continuityTitle}
                        icons={CONTINUITY_ICONS}
                        className="font-sans font-normal text-[clamp(26px,3.6vw,48px)] leading-[1.04] tracking-[-0.04em] text-[#191919] dark:text-[#F4F4F2]"
                    />
                    <p className="mx-auto mt-4 max-w-xl text-[clamp(15.5px,1.35vw,19px)] text-[#5B5B5B] dark:text-[#A1A1AA]">
                        {t.landing.continuitySubtitle}
                    </p>
                </div>

                <div
                    ref={continuityRef}
                    className="dusk-dawn-bg relative mx-auto mt-12 max-w-[1440px] overflow-hidden px-5 py-14 sm:px-10 sm:py-20 transition-[clip-path] duration-75"
                    style={{
                        clipPath: `inset(0px ${insetPx}px 0px ${insetPx}px round 0px 0px ${radiusPx}px ${radiusPx}px)`,
                    }}
                >
                    <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-8 lg:flex-row lg:items-end">
                        {/* Real Desktop Dashboard v2 Screenshot */}
                        <div className="w-full lg:w-[72%] rounded-[20px] sm:rounded-[24px] border border-white/90 bg-white/85 p-1.5 sm:p-2 shadow-[0_28px_80px_rgba(0,0,0,0.11)] backdrop-blur-md dark:border-white/[0.12] dark:bg-[#161719]/85 dark:shadow-[0_28px_80px_rgba(0,0,0,0.65)]">
                            <div className="relative overflow-hidden rounded-[15px] sm:rounded-[17px] border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#111214]">
                                <img
                                    src="/images/showcase/dashboard-desktop-v2.jpg"
                                    alt="ToufuLeads live dashboard with AI personalization and WhatsApp outreach"
                                    className="block w-full object-cover object-top dark:brightness-[0.86] dark:contrast-[1.04]"
                                />
                            </div>
                        </div>

                        {/* Real Mobile Safari Discover Screenshot (already has iPhone bezel chrome) */}
                        <div className="w-[235px] sm:w-[255px] shrink-0 rounded-[34px] border-[6px] border-[#1A1A1D] bg-[#1A1A1D] p-0.5 shadow-[0_28px_70px_rgba(0,0,0,0.28)] lg:-ml-24 lg:translate-y-4">
                            <div className="overflow-hidden rounded-[27px] bg-white">
                                <img
                                    src="/images/showcase/discover-mobile-v2.jpg"
                                    alt="ToufuLeads AI Discovery running on mobile Safari"
                                    className="block w-full object-cover object-top dark:brightness-[0.88] dark:contrast-[1.04]"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Section 6: Closing CTA */}
            <section className="px-5 py-20 text-center sm:px-8 sm:py-28">
                <div className="mx-auto max-w-3xl">
                    <MorphHeadline
                        as="h2"
                        lines={t.landing.closingLines}
                        icons={CLOSING_ICONS}
                        className="font-sans font-normal text-[clamp(28px,4vw,54px)] leading-[1.03] tracking-[-0.04em] text-[#191919] dark:text-[#F4F4F2]"
                    />
                    <p className="mx-auto mt-5 max-w-md text-[clamp(16px,1.4vw,20px)] text-[#5B5B5B] dark:text-[#A1A1AA]">
                        {t.landing.closingSubtitle}
                    </p>
                    <div className="mt-9 flex justify-center">
                        <LiquidGlassLink href={user ? '/discover' : '/register'} size="lg">
                            <span>{user ? t.common.openDashboard : t.landing.closingCta}</span>
                            <ArrowRight className="h-4 w-4 text-zinc-700 dark:text-zinc-200" />
                        </LiquidGlassLink>
                    </div>
                </div>
            </section>

            {/* Minimal Single-Row Hairline Footer */}
            <footer className="border-t border-zinc-900/[0.07] dark:border-white/[0.08] px-5 py-7 sm:px-8">
                <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 text-center text-[13px] sm:flex-row sm:text-left sm:text-[14px] text-[#737373] dark:text-[#8E8E93]">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                        <span>ToufuLeads © {new Date().getFullYear()}</span>
                        <span>•</span>
                        <span>{t.landing.footerTag1}</span>
                        <span>•</span>
                        <span>{t.landing.footerTag2}</span>
                    </div>

                    <div className="flex items-center gap-5">
                        <Link href="/login" className="transition-colors hover:text-[#191919] dark:hover:text-[#F4F4F2]">
                            {t.common.signIn}
                        </Link>
                        <Link href="/register" className="transition-colors hover:text-[#191919] dark:hover:text-[#F4F4F2]">
                            {t.common.createAccount}
                        </Link>
                        <Link href="/dashboard" className="transition-colors hover:text-[#191919] dark:hover:text-[#F4F4F2]">
                            {t.common.dashboard}
                        </Link>
                    </div>
                </div>
            </footer>
        </div>
    );
}
