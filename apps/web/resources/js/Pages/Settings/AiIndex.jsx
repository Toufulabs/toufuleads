import { useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    CheckCircle2,
    ExternalLink,
    Loader2,
    ShieldCheck,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { useLocale } from '@/i18n/LocaleContext';

const inputClasses =
    'w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-4 py-2.5 font-mono text-xs text-[#191919] placeholder:text-[#8D8D8D] transition-colors focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:placeholder:text-[#71717A] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]';

export default function AiIndex({
    ai_provider = 'gemini',
    web_search_provider = 'serper',
    has_gemini_key = false,
    gemini_preview = null,
    has_search_key = false,
    search_preview = null,
    has_env_gemini = false,
    has_env_search = false,
}) {
    const { t } = useLocale();

    const [feedback, setFeedback] = useState(null);
    const [testing, setTesting] = useState(false);
    const [clearConfirm, setClearConfirm] = useState(null);

    const {
        data,
        setData,
        post,
        processing,
        errors,
        reset,
        clearErrors,
    } = useForm({
        ai_provider: ai_provider || 'gemini',
        gemini_api_key: '',
        web_search_provider: web_search_provider || 'serper',
        web_search_api_key: '',
    });

    const statusFor = (hasKey, hasEnv) => {
        if (hasKey) {
            return {
                label: t.settings.statusConnected,
                className:
                    'border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-950/50 dark:text-emerald-300',
                dot: 'bg-emerald-500',
            };
        }
        if (hasEnv) {
            return {
                label: t.settings.statusEnvFallback,
                className:
                    'border-black/[0.07] bg-[#FAFAFA] text-[#5B5B5B] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#A1A1AA]',
                dot: 'bg-amber-400',
            };
        }
        return {
            label: t.settings.statusNotSet,
            className:
                'border-black/[0.06] bg-[#FAFAFA] text-[#8D8D8D] dark:border-white/[0.09] dark:bg-[#1E1F23] dark:text-[#71717A]',
            dot: 'bg-zinc-300 dark:bg-zinc-600',
        };
    };

    const geminiStatus = statusFor(has_gemini_key, has_env_gemini);
    const searchStatus = statusFor(has_search_key, has_env_search);

    const handleSubmit = (e) => {
        e.preventDefault();
        setFeedback(null);
        clearErrors();

        post('/settings/ai', {
            preserveScroll: true,
            onSuccess: () => {
                reset('gemini_api_key', 'web_search_api_key');
                setClearConfirm(null);
                setFeedback({ type: 'success', message: t.settings.savedNote });
            },
        });
    };

    const handleTest = async () => {
        setTesting(true);
        setFeedback(null);

        try {
            const { data: result } = await axios.post('/settings/ai/test', {
                gemini_api_key: data.gemini_api_key,
                web_search_api_key: data.web_search_api_key,
                web_search_provider: data.web_search_provider,
            });

            if (result?.ok) {
                setFeedback({ type: 'success', message: t.settings.testSuccess });
            } else {
                setFeedback({
                    type: 'error',
                    message: result?.message || t.settings.testFailed,
                });
            }
        } catch {
            setFeedback({ type: 'error', message: t.settings.testNetworkError });
        } finally {
            setTesting(false);
        }
    };

    const handleClear = (target) => {
        if (clearConfirm !== target) {
            setClearConfirm(target);
            return;
        }

        setClearConfirm(null);
        setFeedback(null);

        const payload = {
            ai_provider: data.ai_provider,
            web_search_provider: data.web_search_provider,
        };

        if (target === 'gemini') {
            payload.clear_gemini_key = true;
        } else {
            payload.clear_search_key = true;
        }

        router.post('/settings/ai', payload, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                reset('gemini_api_key', 'web_search_api_key');
                setFeedback({ type: 'success', message: t.settings.savedNote });
            },
        });
    };

    const clearButtonClass = (target) =>
        `ml-auto rounded-full border px-2.5 py-0.5 text-[11px] transition-colors cursor-pointer ${
            clearConfirm === target
                ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/35 dark:bg-rose-950/50 dark:text-rose-300'
                : 'border-black/[0.06] text-[#8D8D8D] hover:border-black/15 hover:text-[#191919] dark:border-white/[0.1] dark:text-[#8E8E93] dark:hover:border-white/25 dark:hover:text-[#F4F4F2]'
        }`;

    return (
        <AppLayout>
            <Head title={t.settings.title} />

            <form onSubmit={handleSubmit}>
                {/* Header: serif title + actions, same rhythm as Chrome Extension */}
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                        <h1 className="font-serif text-3xl font-normal leading-[1.08] tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2] sm:text-[36px]">
                            {t.settings.heading}
                        </h1>
                        <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#8D8D8D] dark:text-[#8E8E93]">
                            {t.settings.subtitle}
                        </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleTest}
                            disabled={testing || processing}
                            className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 text-xs font-medium text-[#191919] shadow-[0_2px_8px_rgb(0,0,0,0.03)] transition-colors hover:border-black/20 hover:bg-black/[0.02] dark:border-white/[0.1] dark:bg-[#1A1B1E] dark:text-[#F4F4F2] dark:hover:border-white/25 dark:hover:bg-[#24262B] disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                        >
                            {testing && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            <span>
                                {testing
                                    ? t.settings.testing
                                    : t.settings.testConnection}
                            </span>
                        </button>

                        <button
                            type="submit"
                            disabled={processing || testing}
                            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#191919] px-5 text-xs font-medium text-white shadow-[0_8px_20px_rgba(0,0,0,0.14)] transition-all hover:bg-[#262626] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                        >
                            {processing && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            <span>
                                {processing
                                    ? t.settings.savingSettings
                                    : t.settings.saveSettings}
                            </span>
                        </button>
                    </div>
                </header>

                <div className="mt-5 space-y-4">
                    {/* Google AI Studio (Gemini) */}
                    <section className="rounded-2xl border border-black/[0.06] bg-white px-6 py-5 shadow-[0_2px_12px_rgb(0,0,0,0.03)] dark:border-white/[0.08] dark:bg-[#161719]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-sm font-medium text-[#191919] dark:text-[#F4F4F2]">
                                {t.settings.geminiTitle}
                            </h2>
                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] ${geminiStatus.className}`}
                            >
                                <span
                                    className={`h-1.5 w-1.5 rounded-full ${geminiStatus.dot}`}
                                />
                                {geminiStatus.label}
                            </span>
                        </div>

                        <div className="mt-4">
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label
                                    htmlFor="gemini-api-key"
                                    className="text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                                >
                                    {t.settings.geminiKeyLabel}
                                </label>
                                <a
                                    href="https://aistudio.google.com/app/apikey"
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] text-[#8D8D8D] underline decoration-black/10 underline-offset-2 transition-colors hover:text-[#191919] dark:text-[#8E8E93] dark:decoration-white/15 dark:hover:text-[#F4F4F2]"
                                >
                                    {t.settings.getKey}
                                    <ExternalLink className="h-3 w-3" />
                                </a>
                            </div>

                            <input
                                id="gemini-api-key"
                                type="password"
                                autoComplete="off"
                                spellCheck={false}
                                value={data.gemini_api_key}
                                onChange={(e) =>
                                    setData('gemini_api_key', e.target.value)
                                }
                                placeholder={t.settings.geminiKeyPlaceholder}
                                className={inputClasses}
                            />

                            {errors.gemini_api_key && (
                                <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400">
                                    {errors.gemini_api_key}
                                </p>
                            )}

                            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#8D8D8D] dark:text-[#8E8E93]">
                                {has_gemini_key && gemini_preview ? (
                                    <>
                                        <span className="rounded-full border border-black/[0.08] bg-white px-2.5 py-0.5 font-mono text-[#5B5B5B] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#D4D4D8]">
                                            {gemini_preview}
                                        </span>
                                        <span>{t.settings.keepKeyHint}</span>
                                        <button
                                            type="button"
                                            onClick={() => handleClear('gemini')}
                                            className={clearButtonClass('gemini')}
                                        >
                                            {clearConfirm === 'gemini'
                                                ? t.settings.clearConfirm
                                                : t.settings.clearKey}
                                        </button>
                                    </>
                                ) : has_env_gemini ? (
                                    <span>{t.settings.envFallbackHint}</span>
                                ) : (
                                    <span>{t.settings.notSetHint}</span>
                                )}
                            </div>
                        </div>
                    </section>

                    {/* Web Search API */}
                    <section className="rounded-2xl border border-black/[0.06] bg-white px-6 py-5 shadow-[0_2px_12px_rgb(0,0,0,0.03)] dark:border-white/[0.08] dark:bg-[#161719]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-sm font-medium text-[#191919] dark:text-[#F4F4F2]">
                                {t.settings.webSearchTitle}
                            </h2>
                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] ${searchStatus.className}`}
                            >
                                <span
                                    className={`h-1.5 w-1.5 rounded-full ${searchStatus.dot}`}
                                />
                                {searchStatus.label}
                            </span>
                        </div>

                        <div className="mt-4 grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end">
                            <div>
                                <span className="mb-1.5 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]">
                                    {t.settings.providerLabel}
                                </span>
                                <div
                                    role="group"
                                    aria-label={t.settings.providerLabel}
                                    className="inline-flex items-center rounded-full border border-black/[0.07] bg-black/[0.03] p-1 dark:border-white/[0.1] dark:bg-[#111214]"
                                >
                                    {[
                                        {
                                            value: 'serper',
                                            label: t.settings.serper,
                                        },
                                        {
                                            value: 'tavily',
                                            label: t.settings.tavily,
                                        },
                                    ].map((provider) => {
                                        const active =
                                            data.web_search_provider ===
                                            provider.value;
                                        return (
                                            <button
                                                key={provider.value}
                                                type="button"
                                                onClick={() =>
                                                    setData(
                                                        'web_search_provider',
                                                        provider.value,
                                                    )
                                                }
                                                aria-pressed={active}
                                                className={`rounded-full px-3.5 py-1.5 text-xs transition-all cursor-pointer ${
                                                    active
                                                        ? 'bg-white font-medium text-zinc-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)] dark:bg-[#24262B] dark:text-[#F4F4F2]'
                                                        : 'text-zinc-500 hover:text-zinc-900 dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                                                }`}
                                            >
                                                {provider.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="min-w-0">
                                <label
                                    htmlFor="web-search-api-key"
                                    className="mb-1.5 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                                >
                                    {t.settings.apiKeyLabel}
                                </label>
                                <input
                                    id="web-search-api-key"
                                    type="password"
                                    autoComplete="off"
                                    spellCheck={false}
                                    value={data.web_search_api_key}
                                    onChange={(e) =>
                                        setData('web_search_api_key', e.target.value)
                                    }
                                    placeholder={t.settings.apiKeyPlaceholder}
                                    className={inputClasses}
                                />
                            </div>
                        </div>

                        {errors.web_search_provider && (
                            <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400">
                                {errors.web_search_provider}
                            </p>
                        )}

                        {errors.web_search_api_key && (
                            <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400">
                                {errors.web_search_api_key}
                            </p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#8D8D8D] dark:text-[#8E8E93]">
                            {has_search_key && search_preview ? (
                                <>
                                    <span className="rounded-full border border-black/[0.08] bg-white px-2.5 py-0.5 font-mono text-[#5B5B5B] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#D4D4D8]">
                                        {search_preview}
                                    </span>
                                    <span>{t.settings.keepKeyHint}</span>
                                    <button
                                        type="button"
                                        onClick={() => handleClear('search')}
                                        className={clearButtonClass('search')}
                                    >
                                        {clearConfirm === 'search'
                                            ? t.settings.clearConfirm
                                            : t.settings.clearKey}
                                    </button>
                                </>
                            ) : has_env_search ? (
                                <span>{t.settings.envFallbackHint}</span>
                            ) : (
                                <span>{t.settings.notSetHint}</span>
                            )}
                        </div>

                        <p className="mt-2.5 text-[11px] leading-relaxed text-[#8D8D8D] dark:text-[#71717A]">
                            {t.settings.webSearchRecommend}
                        </p>
                    </section>

                    {feedback && (
                        <div
                            role="status"
                            className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
                                feedback.type === 'success'
                                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-950/45 dark:text-emerald-300'
                                    : 'border-rose-200 bg-rose-50/70 text-rose-700 dark:border-rose-500/35 dark:bg-rose-950/45 dark:text-rose-300'
                            }`}
                        >
                            {feedback.type === 'success' ? (
                                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            ) : (
                                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="leading-relaxed">{feedback.message}</span>
                        </div>
                    )}

                    <p className="flex items-center gap-1.5 text-[11px] text-[#8D8D8D] dark:text-[#71717A]">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                        {t.settings.securityNote}
                    </p>
                </div>
            </form>
        </AppLayout>
    );
}
