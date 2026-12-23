import { Head, Link } from '@inertiajs/react';
import BrandLogo from '../Components/BrandLogo';
import LanguageSwitch from '../Components/LanguageSwitch';
import { LiquidGlassLink } from '../Components/LiquidGlassButton';
import MorphHeadline from '../Components/MorphHeadline';
import ThemeSwitch from '../Components/ThemeSwitch';
import { HERO_ICONS } from '../config/icons';
import { useLocale } from '../i18n/LocaleContext';
import { useTheme } from '../i18n/ThemeContext';

export default function AuthLayout({
    title,
    headlineLines,
    subtitle,
    dividerLabel,
    switchHref,
    switchLabel,
    children,
}) {
    const { locale, t } = useLocale();
    const { isDark } = useTheme();

    return (
        <div
            className="min-h-screen flex flex-col text-[#191919] dark:text-[#F4F4F2]"
            style={{
                background: isDark
                    ? 'radial-gradient(circle at 50% 35%, #16171A 0%, #101113 55%, #0B0C0E 100%)'
                    : 'radial-gradient(circle at 50% 35%, #FFFFFF 0%, #F4F5F4 55%, #ECEEED 100%)',
            }}
        >
            <Head title={title} />

            {/* Floating Minimal Header */}
            <header className="fixed inset-x-0 top-0 z-50 pointer-events-none px-3.5 py-3 sm:px-8 sm:py-6">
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
                        <LiquidGlassLink href="/" size="sm">
                            <span className="sm:hidden">{locale === 'id' ? 'Beranda' : 'Home'}</span>
                            <span className="hidden sm:inline">{t.auth.backHome}</span>
                        </LiquidGlassLink>
                    </div>
                </div>
            </header>

            {/* Centered Elevated Studio Card */}
            <main className="flex flex-1 items-center justify-center px-4 pt-20 pb-12 sm:px-6 sm:pt-28 sm:pb-16">
                <div className="blur-in w-full max-w-[440px] rounded-[28px] sm:rounded-[34px] border border-black/[0.05] bg-white px-6 py-8 sm:px-10 sm:py-11 shadow-[0_30px_90px_rgba(0,0,0,0.075),0_4px_16px_rgba(0,0,0,0.03)] dark:border-white/[0.08] dark:bg-[#161719] dark:shadow-[0_30px_90px_rgba(0,0,0,0.55)]">
                    <div className="text-center">
                        <BrandLogo variant="mark" className="mx-auto h-11 w-11" />

                        <div className="mt-4">
                            <MorphHeadline
                                as="h1"
                                lines={headlineLines}
                                icons={HERO_ICONS}
                                className="font-serif font-normal text-[38px] sm:text-[44px] leading-[1.02] tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2]"
                            />
                        </div>

                        <p className="mt-2.5 text-[15px] leading-[1.45] tracking-[-0.011em] text-[#6B6B66] dark:text-[#A1A1AA]">
                            {subtitle}
                        </p>
                    </div>

                    <div className="mt-7">{children}</div>

                    {/* Hairline Divider + Secondary Liquid-Glass Switch */}
                    <div className="mt-7">
                        <div className="flex items-center gap-3">
                            <span className="h-px flex-1 bg-black/[0.07] dark:bg-white/[0.08]" />
                            <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#8D8D8D] dark:text-[#71717A]">
                                {dividerLabel}
                            </span>
                            <span className="h-px flex-1 bg-black/[0.07] dark:bg-white/[0.08]" />
                        </div>

                        <div className="mt-5 flex justify-center">
                            <LiquidGlassLink href={switchHref} size="sm" className="!min-w-[200px]">
                                <span>{switchLabel}</span>
                            </LiquidGlassLink>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
