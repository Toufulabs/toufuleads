import { useEffect, useRef, useState } from 'react';
import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    CheckCheck,
    ChevronLeft,
    MapPin,
    Phone,
    Search,
    Sparkles,
    Star,
} from 'lucide-react';
import BrandLogo from '../Components/BrandLogo';
import IPhoneFrame from '../Components/IPhoneFrame';
import LanguageSwitch from '../Components/LanguageSwitch';
import { LiquidGlassLink } from '../Components/LiquidGlassButton';
import MorphHeadline from '../Components/MorphHeadline';
import ThemeSwitch from '../Components/ThemeSwitch';
import { useLocale } from '../i18n/LocaleContext';
import {
    CLOSING_ICONS,
    CONTINUITY_ICONS,
    HERO_ICONS,
    NICHE_ICONS,
} from '../config/icons';

const NICHE_VIEWS = [
    {
        id: 'dental',
        label: 'Klinik Gigi',
        icon: '/images/things-studio/heart.png',
        image: '/images/showcase/niche-dental.png',
        alt: 'Real Google Maps search results for dental clinics in South Jakarta',
    },
    {
        id: 'coffee',
        label: 'Coffee Shop',
        icon: '/images/things-studio/coffee.png',
        image: '/images/showcase/niche-coffee.png',
        alt: 'Real Google Maps search results for coffee shops in Bandung',
    },
    {
        id: 'resto',
        label: 'Restoran',
        icon: '/images/things-studio/pin.png',
        image: '/images/showcase/niche-resto.png',
        alt: 'Real Google Maps search results for seafood restaurants in Jakarta',
    },
    {
        id: 'barber',
        label: 'Barbershop',
        icon: '/images/things-studio/compass.png',
        image: '/images/showcase/niche-barber.png',
        alt: 'Real Google Maps search results for barbershops in Surabaya',
    },
    {
        id: 'property',
        label: 'Properti',
        icon: '/images/things-studio/briefcase.png',
        image: '/images/showcase/niche-property.png',
        alt: 'Real Google Maps search results for property agencies in South Tangerang',
    },
    {
        id: 'auto',
        label: 'Bengkel',
        icon: '/images/things-studio/map.png',
        image: '/images/showcase/niche-auto.png',
        alt: 'Real Google Maps search results for auto workshops in Semarang',
    },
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
        if (!viewAutoPlay) return;
        const timer = setInterval(() => {
            setActiveViewIndex((prev) => (prev + 1) % NICHE_VIEWS.length);
        }, 3800);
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

    const activeNiche = NICHE_VIEWS[activeViewIndex];

    const nicheTrackRef = useRef(null);
    const nicheBtnRefs = useRef([]);
    const [pillBox, setPillBox] = useState({ x: 0, y: 0, w: 0, h: 0, ready: false });

    useEffect(() => {
        const updatePill = () => {
            const btn = nicheBtnRefs.current[activeViewIndex];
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

                    <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-3">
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
                        className="blur-in mx-auto mt-6 max-w-[27em] text-[clamp(17px,15px+0.6vw,22px)] leading-[1.45] tracking-[-0.015em] text-[#6B6B66] dark:text-[#A1A1AA] [text-wrap:balance]"
                        style={{ animationDelay: '90ms' }}
                    >
                        {t.landing.heroSubtitleBefore}
                        <span className="font-mono text-[0.86em] text-emerald-700 dark:text-emerald-400">628...</span>
                        {t.landing.heroSubtitleAfter}
                    </p>

                    <div
                        className="blur-in mt-9 flex flex-wrap items-center justify-center gap-4"
                        style={{ animationDelay: '160ms' }}
                    >
                        <LiquidGlassLink href={user ? '/discover' : '/register'} size="md">
                            <Sparkles className="h-4 w-4 text-zinc-700 dark:text-zinc-200" />
                            <span>
                                {user ? t.common.openDashboard : t.landing.heroCtaPrimary}
                            </span>
                        </LiquidGlassLink>

                        <LiquidGlassLink href="#continuity" size="md">
                            <MapPin className="h-4 w-4 text-zinc-700 dark:text-zinc-200" />
                            <span>{t.landing.heroCtaSecondary}</span>
                        </LiquidGlassLink>
                    </div>
                </div>

                {/* Fanned 3-Phone Realistic Hardware Deck */}
                <div className="hero-deck-stage relative -mx-4 mt-8 sm:mx-auto sm:mt-10 h-[415px] sm:h-[515px] max-w-[960px] overflow-hidden">
                    {/* Phone 0 (Left): Google Maps Mobile Place Sheet */}
                    <div
                        onClick={() => setActiveDeck(0)}
                        className={`hero-deck-card ${getDeckPositionClass(0)} w-[216px] sm:w-[286px] h-[440px] sm:h-[530px]`}
                    >
                        <IPhoneFrame className="h-full w-full" screenClassName="bg-[#EEF3ED] dark:bg-[#13171C]">
                            {/* Realistic stylized map canvas */}
                            <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 dark:opacity-20"
                                style={{
                                    backgroundImage:
                                        'linear-gradient(118deg, transparent 28%, rgba(255,255,255,0.92) 28% 32%, transparent 32%), linear-gradient(28deg, transparent 54%, rgba(255,255,255,0.88) 54% 58%, transparent 58%), radial-gradient(circle at 26% 30%, rgba(187,247,208,0.65) 0%, transparent 40%), radial-gradient(circle at 75% 22%, rgba(191,219,254,0.5) 0%, transparent 38%)',
                                }}
                            />

                            {/* Maps Search Bar */}
                            <div className="relative z-10 mx-3.5 mt-1 flex items-center gap-2 rounded-full border border-black/[0.06] bg-white/95 px-3 py-1.5 text-[11px] text-zinc-700 shadow-xs dark:border-white/[0.1] dark:bg-[#1E2228]/95 dark:text-zinc-200">
                                <Search className="h-3 w-3 shrink-0 text-zinc-400 dark:text-zinc-500" />
                                <span className="truncate">klinik gigi jakarta selatan</span>
                            </div>

                            {/* Map Pin */}
                            <div className="relative z-10 mt-10 flex flex-col items-center">
                                <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-medium text-[#191919] shadow-sm dark:bg-[#1E2228] dark:text-[#F4F4F2]">
                                    Klinik Senyum
                                </span>
                                <span className="mt-1 flex h-6 w-6 items-center justify-center rounded-full bg-rose-500 text-white shadow-md ring-2 ring-white dark:ring-[#181B20]">
                                    <MapPin className="h-3.5 w-3.5" />
                                </span>
                            </div>

                            {/* Google Maps Bottom Place Sheet */}
                            <div className="absolute inset-x-0 bottom-0 z-10 rounded-t-[24px] border-t border-black/[0.06] bg-white px-4 pt-3 pb-10 shadow-[0_-8px_24px_rgba(0,0,0,0.06)] dark:border-white/[0.08] dark:bg-[#181B20] dark:shadow-[0_-8px_24px_rgba(0,0,0,0.45)]">
                                <div className="mx-auto mb-2.5 h-1 w-8 rounded-full bg-zinc-200 dark:bg-white/15" />
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <div className="text-[13px] font-semibold text-[#191919] dark:text-[#F4F4F2] leading-tight">
                                            Klinik Senyum Dharmawangsa
                                        </div>
                                        <div className="mt-1 flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                                            <span className="font-medium text-zinc-800 dark:text-zinc-200">4.9</span>
                                            <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                                            <span>(184) · Dental clinic</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-3 space-y-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                                    <div className="truncate">Jl. Dharmawangsa Raya No. 14</div>
                                    <div className="font-mono text-emerald-700 dark:text-emerald-400">+62 812-3456-7890</div>
                                </div>

                                <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/70 px-3 py-1 text-[10.5px] font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                    {t.landing.mockup.savedBadge}
                                </div>
                            </div>
                        </IPhoneFrame>
                    </div>

                    {/* Phone 1 (Center / Front): Real WhatsApp Business Conversation */}
                    <div
                        onClick={() => setActiveDeck(1)}
                        className={`hero-deck-card ${getDeckPositionClass(1)} w-[216px] sm:w-[286px] h-[440px] sm:h-[530px]`}
                    >
                        <IPhoneFrame className="h-full w-full" screenClassName="bg-[#EFEAE2] dark:bg-[#0B141A]">
                            {/* WhatsApp Top Bar */}
                            <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#F7F7F7]/95 px-3 py-2 backdrop-blur-sm dark:border-white/[0.08] dark:bg-[#1F2C34]/95">
                                <div className="flex items-center gap-2 min-w-0">
                                    <ChevronLeft className="h-4 w-4 shrink-0 text-zinc-600 dark:text-zinc-300" />
                                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-semibold text-white">
                                        KS
                                    </div>
                                    <div className="min-w-0">
                                        <div className="truncate text-[11.5px] font-semibold text-[#191919] dark:text-[#E9EDEF] leading-tight">
                                            Klinik Senyum
                                        </div>
                                        <div className="font-mono text-[9.5px] text-emerald-700 dark:text-emerald-400">
                                            6281234567890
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
                                    <p>
                                        Halo Dok, kami lihat Klinik Senyum di Kebayoran Baru punya rating 4.9. Mau kirim demo sistem booking WA otomatis untuk pasien?
                                    </p>
                                    <div className="mt-1 flex items-center justify-end gap-1 text-[9px] text-zinc-500 dark:text-white/60">
                                        <span>09:42</span>
                                        <CheckCheck className="h-3 w-3 text-sky-500 dark:text-[#53BDEB]" />
                                    </div>
                                </div>

                                <div className="mr-auto max-w-[84%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#202C33]">
                                    <p>
                                        Halo, menarik nih. Boleh kirim detail & estimasi biayanya ke nomor ini ya.
                                    </p>
                                    <div className="mt-1 text-right text-[9px] text-zinc-400 dark:text-[#8696A0]">
                                        09:44
                                    </div>
                                </div>

                                <div className="ml-auto max-w-[78%] rounded-2xl rounded-tr-sm bg-[#D9FDD3] px-3 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#005C4B]">
                                    <p>Siap Dok, meluncur sekarang.</p>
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
                                        15 · 10 wa
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-2 p-3">
                                {[
                                    {
                                        name: 'Klinik Senyum Dharmawangsa',
                                        wa: '6281234567890',
                                        rating: '4.9',
                                    },
                                    {
                                        name: 'Coffee Buhoen Nagarawangi',
                                        wa: '6285320412157',
                                        rating: '4.8',
                                    },
                                    {
                                        name: 'Seafood Etong Bakar',
                                        wa: '6287720521822',
                                        rating: '4.8',
                                    },
                                    {
                                        name: 'Lesehan 999 Nusantara',
                                        wa: '6281289065076',
                                        rating: '5.0',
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
                                                <div className="mt-0.5 flex items-center gap-2">
                                                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                                        {row.wa}
                                                    </span>
                                                    <span className="inline-flex items-center gap-0.5 text-[10px] text-zinc-400 dark:text-zinc-500">
                                                        <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                                                        {row.rating}
                                                    </span>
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

            {/* Section 2: Multi-Niche Real Google Maps Showcase */}
            <section id="niches" className="px-5 py-20 sm:px-8 sm:py-28">
                <div className="mx-auto max-w-4xl text-center">
                    <MorphHeadline
                        as="h2"
                        lines={t.landing.nichesTitle}
                        icons={NICHE_ICONS}
                        className="font-sans font-normal text-[clamp(28px,4vw,54px)] leading-[1.04] tracking-[-0.04em] text-[#191919] dark:text-[#F4F4F2]"
                    />
                    <p className="mx-auto mt-4 max-w-lg text-[clamp(16px,1.4vw,20px)] text-[#5B5B5B] dark:text-[#A1A1AA]">
                        {t.landing.nichesSubtitle}
                    </p>
                </div>

                {/* Horizontal Niche Pills with Smooth Sliding Glass Indicator */}
                <div className="mx-auto mt-10 flex max-w-4xl justify-center">
                    <div
                        ref={nicheTrackRef}
                        className="relative inline-flex flex-wrap items-center justify-center gap-1.5"
                    >
                        {pillBox.ready && (
                            <span
                                aria-hidden="true"
                                className="pointer-events-none absolute left-0 top-0 rounded-full border border-black/[0.08] bg-white shadow-[0_6px_20px_rgba(0,0,0,0.06)] dark:border-white/[0.12] dark:bg-[#1E1F23] dark:shadow-[0_6px_20px_rgba(0,0,0,0.4)] transition-[transform,width,height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                style={{
                                    width: `${pillBox.w}px`,
                                    height: `${pillBox.h}px`,
                                    transform: `translate3d(${pillBox.x}px, ${pillBox.y}px, 0)`,
                                }}
                            />
                        )}

                        {NICHE_VIEWS.map((niche, idx) => {
                            const active = idx === activeViewIndex;
                            return (
                                <button
                                    key={niche.id}
                                    ref={(el) => {
                                        nicheBtnRefs.current[idx] = el;
                                    }}
                                    type="button"
                                    onClick={() => {
                                        setActiveViewIndex(idx);
                                        setViewAutoPlay(false);
                                    }}
                                    className={`relative z-10 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] sm:gap-2 sm:px-4 sm:py-2 sm:text-base tracking-[-0.02em] transition-colors duration-300 cursor-pointer ${
                                        active
                                            ? 'font-medium text-[#191919] dark:text-[#F4F4F2]'
                                            : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                                    }`}
                                >
                                    <img
                                        src={niche.icon}
                                        alt=""
                                        className={`h-5 w-5 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.12)] transition-transform duration-300 ${
                                            active ? 'scale-110' : 'scale-100'
                                        }`}
                                    />
                                    <span>{niche.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Central Realistic iPhone Frame with Generous Shadow Padding + Crossfade */}
                <div className="relative mx-auto mt-6 flex max-w-3xl items-end justify-center">
                    <div className="phone-bottom-fade h-[410px] sm:h-[505px] overflow-hidden px-4 sm:px-16 pt-8 sm:pt-12">
                        <IPhoneFrame className="mx-auto w-[238px] sm:w-[310px] h-[456px] sm:h-[550px]">
                            <div className="relative h-full w-full overflow-hidden bg-white dark:bg-[#161719]">
                                {NICHE_VIEWS.map((niche, idx) => {
                                    const isActive = idx === activeViewIndex;
                                    return (
                                        <img
                                            key={niche.id}
                                            src={niche.image}
                                            alt={niche.alt}
                                            className={`absolute inset-0 block h-full w-full object-cover object-top transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] dark:brightness-[0.82] dark:contrast-[1.06] ${
                                                isActive
                                                    ? 'z-10 opacity-100 scale-100 blur-0'
                                                    : 'z-0 opacity-0 scale-[0.985] blur-[4px] pointer-events-none'
                                            }`}
                                        />
                                    );
                                })}
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 z-20 hidden dark:block bg-gradient-to-b from-black/15 via-transparent to-black/25"
                                />
                            </div>
                        </IPhoneFrame>
                    </div>
                </div>
            </section>

            {/* Section 3: Extension <-> Dashboard Continuity with Real Screenshots */}
            <section id="continuity" className="pt-16 pb-20 sm:pt-24 sm:pb-28">
                <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
                    <MorphHeadline
                        as="h2"
                        lines={t.landing.continuityTitle}
                        icons={CONTINUITY_ICONS}
                        className="font-sans font-normal text-[clamp(26px,3.6vw,48px)] leading-[1.04] tracking-[-0.04em] text-[#191919] dark:text-[#F4F4F2]"
                    />
                    <p className="mx-auto mt-4 max-w-lg text-[clamp(16px,1.4vw,20px)] text-[#5B5B5B] dark:text-[#A1A1AA]">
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
                        {/* Real Desktop Dashboard Screenshot */}
                        <div className="w-full lg:w-[68%] rounded-[20px] sm:rounded-[24px] border border-white/90 bg-white/85 p-1.5 sm:p-2 shadow-[0_28px_80px_rgba(0,0,0,0.11)] backdrop-blur-md dark:border-white/[0.12] dark:bg-[#161719]/85 dark:shadow-[0_28px_80px_rgba(0,0,0,0.65)]">
                            <div className="relative overflow-hidden rounded-[15px] sm:rounded-[17px] border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#111214]">
                                <img
                                    src="/images/showcase/dashboard-desktop.png"
                                    alt="ToufuLeads live dashboard with normalized WhatsApp numbers"
                                    className="block w-full object-cover object-top dark:brightness-[0.82] dark:contrast-[1.06]"
                                />
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 hidden dark:block bg-black/10"
                                />
                            </div>
                        </div>

                        {/* Overlapping Real Mobile Maps + Extension HUD inside iPhone Frame */}
                        <div className="phone-bottom-fade h-[380px] sm:h-[465px] overflow-hidden px-4 sm:px-12 pt-6 sm:pt-10 lg:-ml-28 lg:translate-y-4 shrink-0">
                            <IPhoneFrame className="w-[232px] sm:w-[264px] h-[448px] sm:h-[510px]">
                                <div className="relative h-full w-full overflow-hidden">
                                    <img
                                        src="/images/showcase/maps-mobile.png"
                                        alt="ToufuLeads extension running on Google Maps"
                                        className="block h-full w-full object-cover object-top dark:brightness-[0.82] dark:contrast-[1.05]"
                                    />
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none absolute inset-0 hidden dark:block bg-black/12"
                                    />
                                </div>
                            </IPhoneFrame>
                        </div>
                    </div>
                </div>
            </section>

            {/* Section 4: Closing CTA */}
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
                    <div className="flex flex-wrap items-center gap-2">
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
