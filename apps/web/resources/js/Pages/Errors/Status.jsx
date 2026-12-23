import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, RotateCw } from 'lucide-react';
import BrandLogo from '@/Components/BrandLogo';
import LanguageSwitch from '@/Components/LanguageSwitch';
import ThemeSwitch from '@/Components/ThemeSwitch';
import { useLocale } from '@/i18n/LocaleContext';
import { useTheme } from '@/i18n/ThemeContext';

export default function Status({ status = 404, isAuthenticated = false }) {
    const { t } = useLocale();
    const { isDark } = useTheme();

    const copy = t.errorsPage?.[status] || t.errorsPage?.[404] || {
        title: 'Page not found',
        desc: 'The requested page could not be found.',
    };

    const isDenied = status === 403;
    const isReloadable = status === 419 || status === 500 || status === 503;

    const dotColor = isDenied
        ? 'bg-rose-500'
        : isReloadable
          ? 'bg-amber-400'
          : 'bg-[#0EA874]';

    return (
        <div
            className="min-h-screen flex flex-col text-[#191919] dark:text-[#F4F4F2]"
            style={{
                background: isDark
                    ? 'radial-gradient(circle at 50% 30%, #17181B 0%, #101113 55%, #0B0C0E 100%)'
                    : 'radial-gradient(circle at 50% 30%, #FFFFFF 0%, #F6F5F2 60%, #EEEDE8 100%)',
            }}
        >
            <Head title={`${status} · ${copy.title}`} />

            <header className="px-4 py-4 sm:px-8 sm:py-6">
                <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
                    <Link
                        href={isAuthenticated ? '/discover' : '/'}
                        className="inline-flex items-center transition-opacity hover:opacity-75"
                    >
                        <BrandLogo
                            markClassName="h-6 w-6 sm:h-7 sm:w-7"
                            textClassName="text-[19px] sm:text-[22px]"
                        />
                    </Link>

                    <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5 sm:hidden">
                            <ThemeSwitch compact />
                            <LanguageSwitch compact />
                        </div>
                        <div className="hidden sm:flex items-center gap-2.5">
                            <ThemeSwitch />
                            <LanguageSwitch />
                        </div>
                    </div>
                </div>
            </header>

            <main className="flex flex-1 items-center justify-center px-5 pb-16">
                <div className="blur-in w-full max-w-[440px] text-center">
                    <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-3.5 py-1 font-mono text-xs text-[#5B5B5B] shadow-[0_2px_10px_rgba(0,0,0,0.03)] dark:border-white/[0.1] dark:bg-[#161719] dark:text-[#A1A1AA]">
                        <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                        <span>HTTP {status}</span>
                    </div>

                    <h1 className="mt-5 font-serif text-[36px] sm:text-[46px] font-normal leading-[1.06] tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2]">
                        {copy.title}
                    </h1>

                    <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-[#6B6B66] dark:text-[#A1A1AA]">
                        {copy.desc}
                    </p>

                    <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
                        {isReloadable ? (
                            <button
                                type="button"
                                onClick={() => window.location.reload()}
                                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#191919] px-6 text-xs font-medium text-white shadow-[0_10px_24px_rgba(0,0,0,0.14)] transition-all hover:bg-[#262626] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white cursor-pointer"
                            >
                                <RotateCw className="h-3.5 w-3.5" />
                                <span>{t.errorsPage.reloadBtn}</span>
                            </button>
                        ) : (
                            <Link
                                href={isAuthenticated ? '/discover' : '/'}
                                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#191919] px-6 text-xs font-medium text-white shadow-[0_10px_24px_rgba(0,0,0,0.14)] transition-all hover:bg-[#262626] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white"
                            >
                                <span>
                                    {isAuthenticated
                                        ? t.errorsPage.backDiscover
                                        : t.errorsPage.backHome}
                                </span>
                                <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                        )}

                        {isAuthenticated && (
                            <Link
                                href="/dashboard"
                                className="inline-flex h-11 items-center justify-center rounded-full border border-black/[0.08] bg-white px-5 text-xs font-medium text-[#191919] transition-colors hover:bg-[#F8F8F6] dark:border-white/[0.1] dark:bg-[#161719] dark:text-[#F4F4F2] dark:hover:bg-[#1E1F23]"
                            >
                                {t.errorsPage.backDashboard}
                            </Link>
                        )}

                        <button
                            type="button"
                            onClick={() => window.history.back()}
                            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-5 text-xs font-medium text-[#5B5B5B] transition-colors hover:text-[#191919] dark:border-white/[0.1] dark:bg-[#161719] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] cursor-pointer"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>{t.errorsPage.goBack}</span>
                        </button>
                    </div>
                </div>
            </main>
        </div>
    );
}
