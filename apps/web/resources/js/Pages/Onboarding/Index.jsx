import { useMemo, useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    ExternalLink,
    Eye,
    EyeOff,
    Loader2,
} from 'lucide-react';
import BrandLogo from '@/Components/BrandLogo';
import LanguageSwitch from '@/Components/LanguageSwitch';
import ProviderLogo from '@/Components/ProviderLogo';
import ThemeSwitch from '@/Components/ThemeSwitch';
import WabiSelect from '@/Components/WabiSelect';
import { useLocale } from '@/i18n/LocaleContext';
import { useTheme } from '@/i18n/ThemeContext';

const borderlessFieldClasses =
    'w-full border-0 bg-transparent text-base sm:text-[13.5px] text-[#191919] placeholder:text-[#A3A3A3] focus:outline-none focus:ring-0 dark:text-[#F4F4F2] dark:placeholder:text-[#63666D]';

const boxInputClasses =
    'w-full rounded-xl border border-black/[0.08] bg-[#F8F8F6] px-3.5 py-2.5 text-base sm:text-xs text-[#191919] placeholder:text-[#A3A3A3] transition-colors focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:placeholder:text-[#63666D] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]';

export default function OnboardingIndex({
    default_offer_profile = '',
    ai_provider = 'gemini',
    ai_model = '',
    ai_base_url = '',
    has_ai_key = false,
    web_search_provider = 'serper',
    ai_providers = [],
}) {
    const { t } = useLocale();
    const { isDark } = useTheme();

    const [step, setStep] = useState(1);
    const [showAiKey, setShowAiKey] = useState(false);
    const [testingAi, setTestingAi] = useState(false);
    const [testFeedback, setTestFeedback] = useState(null);
    const [clientError, setClientError] = useState(null);
    const [skipping, setSkipping] = useState(false);

    const { data, setData, post, processing, errors, clearErrors } = useForm({
        offer_niche: '',
        default_offer_profile: default_offer_profile || '',
        ai_provider: ai_provider || 'gemini',
        ai_model: ai_model || '',
        ai_base_url: ai_base_url || '',
        ai_api_key: '',
        web_search_provider: web_search_provider || 'serper',
    });

    const activeAiMeta = useMemo(
        () =>
            ai_providers.find((p) => p.id === data.ai_provider) ||
            ai_providers[0] || {
                id: 'gemini',
                name: 'Google Gemini',
                default_model: 'gemini-3.5-flash-lite',
                models: ['gemini-3.5-flash-lite'],
                default_base_url: 'https://generativelanguage.googleapis.com/v1beta',
                requires_key: true,
                supports_custom_url: false,
            },
        [ai_providers, data.ai_provider],
    );

    const handleSelectProvider = (provider) => {
        setTestFeedback(null);
        setClientError(null);
        clearErrors('ai_provider', 'ai_base_url', 'ai_api_key');
        setData((prev) => ({
            ...prev,
            ai_provider: provider.id,
            ai_model: provider.default_model || '',
            ai_base_url: provider.id === 'custom' ? prev.ai_base_url || '' : '',
        }));
    };

    const handleNextStep = () => {
        setClientError(null);
        clearErrors('offer_niche', 'default_offer_profile');

        if (data.offer_niche.trim().length < 2 && data.default_offer_profile.trim().length < 4) {
            setClientError(t.onboarding.step1RequiredError);
            return;
        }

        setStep(2);
    };

    const handleTestAi = async () => {
        setTestingAi(true);
        setTestFeedback(null);
        try {
            const { data: res } = await axios.post('/settings/ai/test', {
                target: 'ai',
                ai_provider: data.ai_provider,
                ai_model: data.ai_model || activeAiMeta?.default_model,
                ai_base_url: data.ai_base_url || null,
                ai_api_key: data.ai_api_key || null,
            });
            setTestFeedback({
                type: res.ok ? 'success' : 'error',
                message: res.ok ? t.settings.testSuccess : res.message || t.settings.testFailed,
            });
        } catch {
            setTestFeedback({ type: 'error', message: t.settings.testNetworkError });
        } finally {
            setTestingAi(false);
        }
    };

    const handleSkip = () => {
        if (skipping || processing) return;
        setSkipping(true);
        router.post('/onboarding/skip', {}, { onFinish: () => setSkipping(false) });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        setClientError(null);

        if (data.ai_provider === 'custom' && !data.ai_base_url.trim()) {
            setClientError(t.onboarding.customUrlRequiredError);
            return;
        }

        if (data.ai_api_key.trim() !== '' && data.ai_api_key.trim().length < 8) {
            setClientError(t.onboarding.keyTooShortError);
            return;
        }

        post('/onboarding', {
            onError: (serverErrors) => {
                if (serverErrors.offer_niche || serverErrors.default_offer_profile) {
                    setStep(1);
                }
            },
        });
    };

    return (
        <div
            className="min-h-screen flex flex-col text-[#191919] dark:text-[#F4F4F2]"
            style={{
                background: isDark
                    ? 'radial-gradient(circle at 50% 25%, #17181B 0%, #101113 55%, #0B0C0E 100%)'
                    : 'radial-gradient(circle at 50% 25%, #FFFFFF 0%, #F6F5F2 60%, #EEEDE8 100%)',
            }}
        >
            <Head title={t.onboarding.title} />

            {/* Subtle top hairline progress */}
            <div className="fixed inset-x-0 top-0 z-40 h-[2px] bg-black/[0.05] dark:bg-white/[0.06]">
                <div
                    className="h-full bg-[#0EA874] transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ width: step === 1 ? '50%' : '100%' }}
                />
            </div>

            {/* Minimal Studio Header */}
            <header className="px-4 py-4 sm:px-8 sm:py-6">
                <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
                    <BrandLogo
                        markClassName="h-6 w-6 sm:h-7 sm:w-7"
                        textClassName="text-[19px] sm:text-[22px]"
                    />

                    <div className="flex items-center gap-2 sm:gap-3">
                        <div className="flex items-center gap-1.5 sm:hidden">
                            <ThemeSwitch compact />
                            <LanguageSwitch compact />
                        </div>
                        <div className="hidden sm:flex items-center gap-2.5">
                            <ThemeSwitch />
                            <LanguageSwitch />
                        </div>
                        <button
                            type="button"
                            onClick={handleSkip}
                            disabled={skipping || processing}
                            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-[#6B6B66] transition-colors hover:bg-black/[0.04] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F2] cursor-pointer"
                        >
                            <span>{t.onboarding.skipBtn}</span>
                            <ArrowRight className="h-3 w-3" />
                        </button>
                    </div>
                </div>
            </header>

            {/* Centered Editorial Form */}
            <main className="flex flex-1 items-center justify-center px-4 pt-2 pb-16 sm:px-6">
                <form onSubmit={handleSubmit} noValidate className="blur-in w-full max-w-[480px]">
                    {step === 1 ? (
                        <div className="space-y-6">
                            <div className="text-center">
                                <span className="font-mono text-[11px] tracking-[0.14em] text-[#8D8D8D] dark:text-[#71717A]">
                                    01 / 02
                                </span>
                                <h1 className="mt-2 font-serif text-[34px] sm:text-[42px] font-normal leading-[1.06] tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2]">
                                    {t.onboarding.step1Title}
                                </h1>
                                <p className="mt-2 text-[13.5px] text-[#6B6B66] dark:text-[#A1A1AA]">
                                    {t.onboarding.step1Subtitle}
                                </p>
                            </div>

                            <div className="overflow-hidden rounded-[26px] border border-black/[0.08] bg-white/95 shadow-[0_24px_60px_rgba(0,0,0,0.05)] backdrop-blur-md dark:border-white/[0.1] dark:bg-[#161719]/95 dark:shadow-[0_24px_60px_rgba(0,0,0,0.5)]">
                                <div className="border-b border-black/[0.06] px-5 py-3.5 dark:border-white/[0.07]">
                                    <label
                                        htmlFor="onb-niche"
                                        className="mb-1 block text-[11px] font-medium text-[#8D8D8D] dark:text-[#71717A]"
                                    >
                                        {t.onboarding.customNicheLabel}
                                    </label>
                                    <input
                                        id="onb-niche"
                                        type="text"
                                        value={data.offer_niche}
                                        onChange={(e) => {
                                            setClientError(null);
                                            clearErrors('offer_niche');
                                            setData('offer_niche', e.target.value);
                                        }}
                                        placeholder={t.onboarding.customNichePlaceholder}
                                        className={borderlessFieldClasses}
                                    />
                                    {errors.offer_niche && (
                                        <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                            {errors.offer_niche}
                                        </p>
                                    )}
                                </div>

                                <div className="px-5 py-4">
                                    <label
                                        htmlFor="onb-offer"
                                        className="mb-1.5 block text-[11px] font-medium text-[#8D8D8D] dark:text-[#71717A]"
                                    >
                                        {t.onboarding.offerInputLabel}
                                    </label>
                                    <textarea
                                        id="onb-offer"
                                        rows={3}
                                        value={data.default_offer_profile}
                                        onChange={(e) => {
                                            setClientError(null);
                                            clearErrors('default_offer_profile');
                                            setData('default_offer_profile', e.target.value);
                                        }}
                                        placeholder={t.onboarding.offerInputPlaceholder}
                                        className={`${borderlessFieldClasses} resize-none leading-relaxed`}
                                    />
                                    {errors.default_offer_profile && (
                                        <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                            {errors.default_offer_profile}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {clientError && (
                                <p className="text-center text-xs text-rose-600 dark:text-rose-400">
                                    {clientError}
                                </p>
                            )}

                            <button
                                type="button"
                                onClick={handleNextStep}
                                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#191919] px-6 text-sm font-medium text-white shadow-[0_12px_28px_rgba(0,0,0,0.16)] transition-all hover:bg-[#262626] active:scale-[0.985] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white cursor-pointer"
                            >
                                <span>{t.onboarding.nextStepBtn}</span>
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            <div className="text-center">
                                <span className="font-mono text-[11px] tracking-[0.14em] text-[#8D8D8D] dark:text-[#71717A]">
                                    02 / 02
                                </span>
                                <h1 className="mt-2 font-serif text-[34px] sm:text-[42px] font-normal leading-[1.06] tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2]">
                                    {t.onboarding.step2Title}
                                </h1>
                                <p className="mt-2 text-[13.5px] text-[#6B6B66] dark:text-[#A1A1AA]">
                                    {t.onboarding.step2Subtitle}
                                </p>
                            </div>

                            <div className="space-y-4 rounded-[26px] border border-black/[0.08] bg-white/95 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.05)] backdrop-blur-md dark:border-white/[0.1] dark:bg-[#161719]/95 dark:shadow-[0_24px_60px_rgba(0,0,0,0.5)]">
                                <div>
                                    <span className="mb-2 block text-[11px] font-medium text-[#8D8D8D] dark:text-[#71717A]">
                                        {t.onboarding.providerLabel}
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                        {ai_providers.map((provider) => {
                                            const active = data.ai_provider === provider.id;
                                            return (
                                                <button
                                                    key={provider.id}
                                                    type="button"
                                                    onClick={() => handleSelectProvider(provider)}
                                                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-all cursor-pointer ${
                                                        active
                                                            ? 'border-[#191919] bg-[#191919] font-medium text-white dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#111214]'
                                                            : 'border-black/[0.08] bg-[#F8F8F6] text-[#5B5B5B] hover:border-black/20 hover:text-[#191919] dark:border-white/[0.09] dark:bg-[#111214] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2]'
                                                    }`}
                                                >
                                                    <ProviderLogo
                                                        id={provider.id}
                                                        kind="ai"
                                                        inverted={active}
                                                        className="h-3.5 w-3.5"
                                                    />
                                                    <span>{provider.name}</span>
                                                    {active && (
                                                        <span className="h-1.5 w-1.5 rounded-full bg-[#0EA874]" />
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    {errors.ai_provider && (
                                        <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                            {errors.ai_provider}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-[11px] font-medium text-[#8D8D8D] dark:text-[#71717A]">
                                        {t.onboarding.modelLabel}
                                    </label>
                                    <WabiSelect
                                        value={data.ai_model || activeAiMeta?.default_model || ''}
                                        onChange={(val) => setData('ai_model', val)}
                                        ariaLabel={t.onboarding.modelLabel}
                                        className="w-full"
                                        triggerClassName="w-full justify-between"
                                        options={(activeAiMeta?.models || [activeAiMeta?.default_model])
                                            .filter(Boolean)
                                            .map((m) => ({
                                                value: m,
                                                label: m,
                                            }))}
                                    />
                                    {errors.ai_model && (
                                        <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                            {errors.ai_model}
                                        </p>
                                    )}
                                </div>

                                {data.ai_provider === 'custom' && (
                                    <div>
                                        <label
                                            htmlFor="onb-base-url"
                                            className="mb-1.5 block text-[11px] font-medium text-[#8D8D8D] dark:text-[#71717A]"
                                        >
                                            {t.onboarding.baseUrlLabel}
                                        </label>
                                        <input
                                            id="onb-base-url"
                                            type="url"
                                            value={data.ai_base_url}
                                            onChange={(e) => {
                                                setClientError(null);
                                                clearErrors('ai_base_url');
                                                setData('ai_base_url', e.target.value);
                                            }}
                                            placeholder={
                                                activeAiMeta?.default_base_url ||
                                                'http://127.0.0.1:11434/v1'
                                            }
                                            className={`${boxInputClasses} font-mono`}
                                        />
                                        {errors.ai_base_url && (
                                            <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                                {errors.ai_base_url}
                                            </p>
                                        )}
                                    </div>
                                )}

                                <div>
                                    <div className="mb-1.5 flex items-center justify-between gap-2">
                                        <label
                                            htmlFor="onb-ai-key"
                                            className="text-[11px] font-medium text-[#8D8D8D] dark:text-[#71717A]"
                                        >
                                            {t.onboarding.apiKeyLabel}
                                        </label>
                                        {activeAiMeta?.key_url && (
                                            <a
                                                href={activeAiMeta.key_url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 text-[11px] text-[#6B6B66] underline decoration-black/15 underline-offset-2 hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2]"
                                            >
                                                <span>{t.onboarding.getKey}</span>
                                                <ExternalLink className="h-3 w-3" />
                                            </a>
                                        )}
                                    </div>
                                    <div className="relative">
                                        <input
                                            id="onb-ai-key"
                                            type={showAiKey ? 'text' : 'password'}
                                            autoComplete="off"
                                            spellCheck={false}
                                            value={data.ai_api_key}
                                            onChange={(e) => {
                                                setClientError(null);
                                                clearErrors('ai_api_key');
                                                setData('ai_api_key', e.target.value);
                                            }}
                                            placeholder={
                                                has_ai_key
                                                    ? t.settings.keepKeyHint
                                                    : activeAiMeta?.key_placeholder || 'AIza... / sk-...'
                                            }
                                            className={`${boxInputClasses} pr-10 font-mono`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowAiKey((v) => !v)}
                                            aria-label="Toggle API key visibility"
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8D8D8D] hover:text-[#191919] dark:hover:text-[#F4F4F2] cursor-pointer"
                                        >
                                            {showAiKey ? (
                                                <EyeOff className="h-3.5 w-3.5" />
                                            ) : (
                                                <Eye className="h-3.5 w-3.5" />
                                            )}
                                        </button>
                                    </div>
                                    {errors.ai_api_key && (
                                        <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                            {errors.ai_api_key}
                                        </p>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                    <button
                                        type="button"
                                        onClick={handleTestAi}
                                        disabled={
                                            testingAi ||
                                            (!data.ai_api_key.trim() &&
                                                !has_ai_key &&
                                                activeAiMeta?.requires_key !== false)
                                        }
                                        className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3.5 py-1.5 text-xs font-medium text-[#191919] transition-colors hover:bg-[#F8F8F6] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] disabled:opacity-45 cursor-pointer"
                                    >
                                        {testingAi && <Loader2 className="h-3 w-3 animate-spin" />}
                                        <span>
                                            {testingAi
                                                ? t.onboarding.testingBtn
                                                : t.onboarding.testAiBtn}
                                        </span>
                                    </button>

                                    {testFeedback && (
                                        <span
                                            className={`inline-flex items-center gap-1 text-[11px] ${
                                                testFeedback.type === 'success'
                                                    ? 'text-[#0A845B] dark:text-[#26C48D]'
                                                    : 'text-rose-600 dark:text-rose-400'
                                            }`}
                                        >
                                            {testFeedback.type === 'success' ? (
                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                            ) : (
                                                <AlertCircle className="h-3.5 w-3.5" />
                                            )}
                                            <span>{testFeedback.message}</span>
                                        </span>
                                    )}
                                </div>
                            </div>

                            {clientError && (
                                <p className="text-center text-xs text-rose-600 dark:text-rose-400">
                                    {clientError}
                                </p>
                            )}

                            <div className="flex items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setClientError(null);
                                        setStep(1);
                                    }}
                                    className="inline-flex h-12 items-center justify-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-5 text-xs font-medium text-[#5B5B5B] hover:text-[#191919] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] cursor-pointer"
                                >
                                    <ArrowLeft className="h-3.5 w-3.5" />
                                    <span>{t.onboarding.backBtn}</span>
                                </button>

                                <button
                                    type="submit"
                                    disabled={processing}
                                    className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#191919] px-6 text-sm font-medium text-white shadow-[0_12px_28px_rgba(0,0,0,0.16)] transition-all hover:bg-[#262626] active:scale-[0.985] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:opacity-50 cursor-pointer"
                                >
                                    {processing && <Loader2 className="h-4 w-4 animate-spin" />}
                                    <span>
                                        {processing
                                            ? t.onboarding.savingBtn
                                            : t.onboarding.finishBtn}
                                    </span>
                                </button>
                            </div>
                        </div>
                    )}
                </form>
            </main>
        </div>
    );
}
