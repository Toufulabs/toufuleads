import { useMemo, useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    BookOpen,
    CheckCircle2,
    ChevronDown,
    Cpu,
    ExternalLink,
    Eye,
    EyeOff,
    Globe,
    Loader2,
    MessageSquareText,
    ShieldCheck,
} from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import ProviderLogo from '@/Components/ProviderLogo';
import WabiSelect from '@/Components/WabiSelect';
import { useLocale } from '@/i18n/LocaleContext';

const inputClasses =
    'w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3.5 py-2.5 font-mono text-base sm:text-xs text-[#191919] placeholder:text-[#8D8D8D] transition-colors focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:placeholder:text-[#71717A] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]';

const AI_GUIDES = {
    gemini: {
        id: [
            'Buka Google AI Studio dan login dengan akun Google.',
            'Klik "Create API key" (tersedia tier gratis harian yang cukup besar).',
            'Tempel key lalu pilih model `gemini-3.5-flash-lite` untuk kecepatan maksimal.',
        ],
        en: [
            'Open Google AI Studio and sign in with your Google account.',
            'Click "Create API key" (generous free daily tier available).',
            'Paste the key and select `gemini-3.5-flash-lite` for fast extraction.',
        ],
    },
    openai: {
        id: [
            'Buka OpenAI Platform API Keys dan buat secret key baru.',
            'Pastikan billing/credit aktif di dashboard OpenAI.',
            'Direkomendasikan `gpt-4o-mini` atau `gpt-4.1-mini` agar hemat & cepat.',
        ],
        en: [
            'Open OpenAI Platform API Keys and create a new secret key.',
            'Ensure billing credits are active in your OpenAI account.',
            '`gpt-4o-mini` or `gpt-4.1-mini` is recommended for cost & speed.',
        ],
    },
    anthropic: {
        id: [
            'Login ke Anthropic Console → API Keys → Create Key.',
            'Gunakan `claude-3-5-haiku-latest` untuk speed tinggi atau `claude-sonnet-4` untuk reasoning dalam.',
            'Tempel key (`sk-ant-...`) lalu klik Tes AI.',
        ],
        en: [
            'Sign in to Anthropic Console → API Keys → Create Key.',
            'Use `claude-3-5-haiku-latest` for speed or `claude-sonnet-4` for deep reasoning.',
            'Paste your key (`sk-ant-...`) and run Test AI.',
        ],
    },
    openrouter: {
        id: [
            'Buat key di OpenRouter.ai untuk mengakses 100+ model lewat 1 key.',
            'Mendukung model `:free` (mis. Llama 3.3 70B / DeepSeek) tanpa biaya per token.',
            'Kamu bisa pilih preset model atau ketik slug model OpenRouter apa pun.',
        ],
        en: [
            'Create one key at OpenRouter.ai to access 100+ models.',
            'Supports `:free` community models (e.g. Llama 3.3 70B / DeepSeek).',
            'Pick a preset model or enter any OpenRouter model slug.',
        ],
    },
    groq: {
        id: [
            'Buat API key gratis di GroqCloud Console.',
            'Groq menjalankan model open-weights (`llama-3.3-70b-versatile`) dengan latensi super cepat.',
            'Cocok untuk ekstraksi ratusan hasil web secara instan.',
        ],
        en: [
            'Create a free API key at GroqCloud Console.',
            'Groq serves open-weights models (`llama-3.3-70b-versatile`) at ultra-low latency.',
            'Ideal for fast structured lead extraction.',
        ],
    },
    deepseek: {
        id: [
            'Daftar di DeepSeek Platform dan buat API key baru.',
            'Pilih `deepseek-chat` untuk ekstraksi JSON yang sangat ekonomis.',
            'Tempel key lalu uji koneksi lewat tombol Tes AI.',
        ],
        en: [
            'Sign up at DeepSeek Platform and create an API key.',
            'Choose `deepseek-chat` for ultra cost-effective JSON extraction.',
            'Paste your key and click Test AI.',
        ],
    },
    custom: {
        id: [
            'Jalankan server OpenAI-compatible (Ollama, LM Studio, vLLM, atau proxy gateway).',
            'Isi Base URL (contoh Ollama lokal: `http://127.0.0.1:11434/v1`) dan nama model.',
            'Untuk Ollama lokal, kolom API Key boleh dikosongkan.',
        ],
        en: [
            'Run any OpenAI-compatible server (Ollama, LM Studio, vLLM, or custom proxy).',
            'Set Base URL (e.g. local Ollama `http://127.0.0.1:11434/v1`) and model name.',
            'Leave API Key blank for unauthenticated local servers.',
        ],
    },
};

const SEARCH_GUIDES = {
    serper: {
        id: [
            'Daftar di serper.dev (dapat 2.500 kueri Google gratis tanpa kartu kredit).',
            'Salin API key dari dashboard lalu tempel di bawah.',
            'Hasil SERP paling akurat untuk mencari kreator, agensi, dan bisnis Indonesia.',
        ],
        en: [
            'Sign up at serper.dev (2,500 free Google queries, no credit card).',
            'Copy your API key and paste it below.',
            'Best SERP match for creators, agencies, and local B2B prospects.',
        ],
    },
    tavily: {
        id: [
            'Buat akun di app.tavily.com (1.000 credit gratis/bulan).',
            'Cocok untuk pencarian artikel direktori & riset B2B.',
            'Tempel key `tvly-...` lalu klik Tes Search.',
        ],
        en: [
            'Create an account at app.tavily.com (1,000 free credits/month).',
            'Tailored for AI research and directory extraction.',
            'Paste your `tvly-...` key and run Test Search.',
        ],
    },
    brave: {
        id: [
            'Daftar di Brave Search API (`api-dashboard.search.brave.com`).',
            'Tersedia paket Free AI dengan 2.000 kueri/bulan.',
            'Tempel Subscription Token lalu klik Tes Search.',
        ],
        en: [
            'Sign up at Brave Search API (`api-dashboard.search.brave.com`).',
            'Includes a 2,000 queries/month free tier.',
            'Paste your Subscription Token and click Test Search.',
        ],
    },
    exa: {
        id: [
            'Login ke dashboard.exa.ai untuk membuat API key.',
            'Exa unggul untuk pencarian semantik/neural mencari founder, startup, dan profil teknis.',
            'Tempel key lalu uji lewat tombol Tes Search.',
        ],
        en: [
            'Sign in to dashboard.exa.ai to generate an API key.',
            'Exa excels at neural search for founders, startups, and portfolios.',
            'Paste your key and click Test Search.',
        ],
    },
    duckduckgo: {
        id: [
            'Bekerja otomatis tanpa API key atau registrasi.',
            'Menggunakan pencarian web publik standar dengan batas volume lebih kecil.',
            'Jika butuh hasil lebih kaya & stabil, beralih kapan saja ke Serper atau Brave.',
        ],
        en: [
            'Works out of the box with zero API keys or sign-up.',
            'Uses public web search with smaller per-query volume.',
            'Switch to Serper or Brave anytime for higher throughput.',
        ],
    },
    custom: {
        id: [
            'Gunakan instance SearXNG pribadi (`https://searx.domain/search`) atau gateway search JSON custom.',
            'Pilih mode autentikasi (`Bearer`, `X-API-KEY`, `Query ?api_key=`, atau `None`).',
            'Pastikan response JSON mengembalikan array `results` / `organic` / `items`.',
        ],
        en: [
            'Connect your own SearXNG instance (`https://searx.domain/search`) or custom search proxy.',
            'Pick the auth header style (`Bearer`, `X-API-KEY`, `Query ?api_key=`, or `None`).',
            'Response JSON must contain `results`, `organic`, or `items` arrays.',
        ],
    },
};

export default function AiIndex({
    ai_provider = 'gemini',
    ai_model = '',
    ai_base_url = '',
    web_search_provider = 'serper',
    web_search_base_url = '',
    web_search_auth_header = 'bearer',
    has_ai_key = false,
    ai_preview = null,
    has_gemini_key = false,
    gemini_preview = null,
    has_search_key = false,
    search_preview = null,
    has_env_gemini = false,
    has_env_search = false,
    env_search_providers = null,
    ai_providers = [],
    search_providers = [],
    default_offer_profile = '',
}) {
    const { locale, t } = useLocale();
    const isId = locale === 'id';

    const effectiveHasAiKey = has_ai_key || has_gemini_key;
    const effectiveAiPreview = ai_preview || gemini_preview;

    const [feedback, setFeedback] = useState(null);
    const [testingTarget, setTestingTarget] = useState(null); // null | 'all' | 'ai' | 'search'
    const [clearConfirm, setClearConfirm] = useState(null);
    const [showAiKey, setShowAiKey] = useState(false);
    const [showSearchKey, setShowSearchKey] = useState(false);
    const [showEndpointOverride, setShowEndpointOverride] = useState(Boolean(ai_base_url));
    const [aiGuideOpen, setAiGuideOpen] = useState(false);
    const [searchGuideOpen, setSearchGuideOpen] = useState(false);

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
        ai_model: ai_model || '',
        ai_base_url: ai_base_url || '',
        ai_api_key: '',
        web_search_provider: web_search_provider || 'serper',
        web_search_base_url: web_search_base_url || '',
        web_search_auth_header: web_search_auth_header || 'bearer',
        web_search_api_key: '',
        default_offer_profile: default_offer_profile || '',
    });

    const activeAiMeta = useMemo(
        () => ai_providers.find((p) => p.id === data.ai_provider) || ai_providers[0] || {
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

    const activeSearchMeta = useMemo(
        () => search_providers.find((p) => p.id === data.web_search_provider) || search_providers[0] || {
            id: 'serper',
            name: 'Serper.dev',
            requires_key: true,
            supports_custom_url: false,
        },
        [search_providers, data.web_search_provider],
    );

    const [customModelMode, setCustomModelMode] = useState(() => {
        if (!ai_model) return false;
        const known = activeAiMeta?.models || [];
        return !known.includes(ai_model);
    });

    const handleSelectAiProvider = (provider) => {
        setData((prev) => ({
            ...prev,
            ai_provider: provider.id,
            ai_model: provider.default_model || '',
            ai_base_url: provider.id === 'custom' ? (prev.ai_base_url || provider.default_base_url || '') : '',
        }));
        setCustomModelMode(false);
        setShowEndpointOverride(provider.id === 'custom');
        setFeedback(null);
    };

    const handleSelectSearchProvider = (provider) => {
        setData('web_search_provider', provider.id);
        setFeedback(null);
    };

    const savedAiMeta = useMemo(
        () => ai_providers.find((p) => p.id === ai_provider) || ai_providers[0] || {
            id: 'gemini',
            name: 'Google Gemini',
            default_model: 'gemini-3.5-flash-lite',
        },
        [ai_providers, ai_provider],
    );

    const savedSearchMeta = useMemo(
        () => search_providers.find((p) => p.id === web_search_provider) || search_providers[0] || {
            id: 'serper',
            name: 'Serper.dev',
        },
        [search_providers, web_search_provider],
    );

    const hasSearchEnvFor = (providerId) => {
        if (env_search_providers && Object.prototype.hasOwnProperty.call(env_search_providers, providerId)) {
            return Boolean(env_search_providers[providerId]);
        }
        return Boolean(has_env_search && ['serper', 'tavily'].includes(providerId));
    };

    const savedAiState = effectiveHasAiKey || (ai_provider === 'custom' && Boolean(ai_base_url))
        ? 'connected'
        : (ai_provider === 'gemini' && has_env_gemini ? 'env' : 'disconnected');

    const savedSearchState = has_search_key
        || web_search_provider === 'duckduckgo'
        || (web_search_provider === 'custom' && Boolean(web_search_base_url))
        ? 'connected'
        : (hasSearchEnvFor(web_search_provider) ? 'env' : 'disconnected');

    const savedAiModel = ai_model || savedAiMeta?.default_model || '';

    const hasPendingProviderChange =
        data.ai_provider !== ai_provider
        || (data.ai_model || activeAiMeta?.default_model || '') !== savedAiModel
        || data.web_search_provider !== web_search_provider
        || Boolean(data.ai_api_key)
        || Boolean(data.web_search_api_key);

    const makeStatusBadge = (mode, customLabel = null) => {
        if (mode === 'connected') {
            return {
                label: customLabel || t.settings.statusConnected,
                className:
                    'border-black/[0.08] bg-[#F8F8F6] text-[#191919] dark:border-white/[0.12] dark:bg-[#1E1F23] dark:text-[#F4F4F2]',
                dot: 'bg-[#0EA874]',
            };
        }
        if (mode === 'env') {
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

    const aiStatus = (() => {
        const isSaved = data.ai_provider === ai_provider;
        if (data.ai_provider === 'custom') {
            const hasUrl = Boolean(data.ai_base_url || (isSaved && ai_base_url));
            if (isSaved && effectiveHasAiKey) return makeStatusBadge('connected');
            if (hasUrl) return makeStatusBadge('connected', t.settings.noKeyNeeded);
            return makeStatusBadge('disconnected');
        }
        if (isSaved && effectiveHasAiKey) return makeStatusBadge('connected');
        if (data.ai_provider === 'gemini' && has_env_gemini) return makeStatusBadge('env');
        return makeStatusBadge('disconnected');
    })();

    const searchStatus = (() => {
        const isSaved = data.web_search_provider === web_search_provider;
        if (data.web_search_provider === 'duckduckgo') {
            return makeStatusBadge('connected', t.settings.noKeyNeeded);
        }
        if (data.web_search_provider === 'custom') {
            const hasUrl = Boolean(data.web_search_base_url || (isSaved && web_search_base_url));
            if (isSaved && has_search_key) return makeStatusBadge('connected');
            if (hasUrl) return makeStatusBadge('connected', t.settings.noKeyNeeded);
            return makeStatusBadge('disconnected');
        }
        if (isSaved && has_search_key) return makeStatusBadge('connected');
        if (hasSearchEnvFor(data.web_search_provider)) return makeStatusBadge('env');
        return makeStatusBadge('disconnected');
    })();

    const handleSubmit = (e) => {
        e.preventDefault();
        setFeedback(null);
        clearErrors();

        post('/settings/ai', {
            preserveScroll: true,
            onSuccess: () => {
                reset('ai_api_key', 'web_search_api_key');
                setClearConfirm(null);
                setFeedback({ type: 'success', message: t.settings.savedNote });
            },
        });
    };

    const handleTest = async (target = 'all') => {
        setTestingTarget(target);
        setFeedback(null);

        try {
            const { data: result } = await axios.post('/settings/ai/test', {
                target,
                ai_provider: data.ai_provider,
                ai_model: data.ai_model,
                ai_base_url: data.ai_base_url,
                ai_api_key: data.ai_api_key,
                web_search_provider: data.web_search_provider,
                web_search_base_url: data.web_search_base_url,
                web_search_auth_header: data.web_search_auth_header,
                web_search_api_key: data.web_search_api_key,
            });

            if (result?.ok) {
                setFeedback({ type: 'success', message: result?.message || t.settings.testSuccess });
            } else {
                setFeedback({
                    type: 'error',
                    message: result?.message || t.settings.testFailed,
                });
            }
        } catch (error) {
            const response = error?.response?.data;
            const firstValidationError = response?.errors
                ? Object.values(response.errors)?.[0]?.[0]
                : null;
            setFeedback({
                type: 'error',
                message: response?.message || firstValidationError || t.settings.testNetworkError,
            });
        } finally {
            setTestingTarget(null);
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
            ai_model: data.ai_model,
            ai_base_url: data.ai_base_url,
            web_search_provider: data.web_search_provider,
            web_search_base_url: data.web_search_base_url,
            web_search_auth_header: data.web_search_auth_header,
        };

        if (target === 'ai') {
            payload.clear_ai_key = true;
        } else {
            payload.clear_search_key = true;
        }

        router.post('/settings/ai', payload, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                reset('ai_api_key', 'web_search_api_key');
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

    const aiGuideSteps = (AI_GUIDES[data.ai_provider] || AI_GUIDES.gemini)[isId ? 'id' : 'en'];
    const searchGuideSteps = (SEARCH_GUIDES[data.web_search_provider] || SEARCH_GUIDES.serper)[isId ? 'id' : 'en'];
    const modelOptions = [
        ...(activeAiMeta?.models || []).map((m) => ({ value: m, label: m })),
        { value: '__custom__', label: t.settings.customModelOption || 'Custom model...' },
    ];
    const effectiveModelValue = customModelMode
        ? '__custom__'
        : (data.ai_model || activeAiMeta?.default_model || '');

    return (
        <AppLayout>
            <Head title={t.settings.title} />

            <form onSubmit={handleSubmit}>
                {/* Header */}
                <header className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                        <h1 className="font-serif text-3xl font-normal leading-[1.08] tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2] sm:text-[36px]">
                            {t.settings.heading}
                        </h1>
                        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#8D8D8D] dark:text-[#8E8E93]">
                            {t.settings.subtitle}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-[#6B6B66] dark:text-[#A1A1AA]">
                            {savedAiState === 'disconnected' ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.06] bg-[#FAFAFA] px-2.5 py-0.5 text-[#8D8D8D] dark:border-white/[0.08] dark:bg-[#161719] dark:text-[#71717A]">
                                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-300 dark:bg-zinc-600" />
                                    <span>{t.settings.aiNotConnected}</span>
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-2.5 py-0.5 dark:border-white/[0.12] dark:bg-[#161719]">
                                    <span
                                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                            savedAiState === 'connected' ? 'bg-[#0EA874]' : 'bg-amber-400'
                                        }`}
                                    />
                                    <ProviderLogo id={savedAiMeta?.id} kind="ai" className="h-3.5 w-3.5" />
                                    <span className="font-medium text-[#191919] dark:text-[#F4F4F2]">
                                        {savedAiMeta?.name}
                                    </span>
                                    {savedAiModel && (
                                        <>
                                            <span className="text-[#B5B5B0] dark:text-[#52525B]">·</span>
                                            <span className="font-mono">{savedAiModel}</span>
                                        </>
                                    )}
                                    <span className="rounded-full bg-black/[0.04] px-1.5 py-px text-[10px] text-[#5B5B5B] dark:bg-white/[0.07] dark:text-[#A1A1AA]">
                                        {savedAiState === 'connected'
                                            ? (ai_provider === 'custom' && !effectiveHasAiKey
                                                ? t.settings.noKeyNeeded
                                                : t.settings.statusConnected)
                                            : '.env'}
                                    </span>
                                </span>
                            )}

                            {savedSearchState === 'disconnected' ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.06] bg-[#FAFAFA] px-2.5 py-0.5 text-[#8D8D8D] dark:border-white/[0.08] dark:bg-[#161719] dark:text-[#71717A]">
                                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-300 dark:bg-zinc-600" />
                                    <span>{t.settings.searchNotConnected}</span>
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-2.5 py-0.5 dark:border-white/[0.12] dark:bg-[#161719]">
                                    <span
                                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                            savedSearchState === 'connected' ? 'bg-[#0EA874]' : 'bg-amber-400'
                                        }`}
                                    />
                                    <ProviderLogo id={savedSearchMeta?.id} kind="search" className="h-3.5 w-3.5" />
                                    <span className="font-medium text-[#191919] dark:text-[#F4F4F2]">
                                        {savedSearchMeta?.name}
                                    </span>
                                    <span className="rounded-full bg-black/[0.04] px-1.5 py-px text-[10px] text-[#5B5B5B] dark:bg-white/[0.07] dark:text-[#A1A1AA]">
                                        {savedSearchState === 'connected'
                                            ? (web_search_provider === 'duckduckgo' || (web_search_provider === 'custom' && !has_search_key)
                                                ? t.settings.noKeyNeeded
                                                : t.settings.statusConnected)
                                            : '.env'}
                                    </span>
                                </span>
                            )}

                            {hasPendingProviderChange && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-amber-400/60 bg-amber-50/70 px-2.5 py-0.5 text-[10px] text-amber-800 dark:border-amber-400/40 dark:bg-amber-950/30 dark:text-amber-300">
                                    {t.settings.unsavedChangesHint}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0 sm:items-center">
                        <button
                            type="button"
                            onClick={() => handleTest('all')}
                            disabled={testingTarget !== null || processing}
                            className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 text-xs font-medium text-[#191919] shadow-[0_2px_8px_rgb(0,0,0,0.03)] transition-colors hover:border-black/20 hover:bg-black/[0.02] dark:border-white/[0.1] dark:bg-[#1A1B1E] dark:text-[#F4F4F2] dark:hover:border-white/25 dark:hover:bg-[#24262B] disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                        >
                            {testingTarget === 'all' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            <span>
                                {testingTarget === 'all' ? t.settings.testing : t.settings.testConnection}
                            </span>
                        </button>

                        <button
                            type="submit"
                            disabled={processing || testingTarget !== null}
                            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#191919] px-5 text-xs font-medium text-white shadow-[0_8px_20px_rgba(0,0,0,0.14)] transition-all hover:bg-[#262626] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                        >
                            {processing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            <span>
                                {processing ? t.settings.savingSettings : t.settings.saveSettings}
                            </span>
                        </button>
                    </div>
                </header>

                <div className="mt-6 space-y-5">
                    {/* Section 1: Multi-Provider AI Catalog */}
                    <section className="rounded-3xl border border-black/[0.06] bg-white p-5 sm:p-6 shadow-[0_2px_12px_rgb(0,0,0,0.03)] dark:border-white/[0.08] dark:bg-[#161719]">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Cpu className="h-4 w-4 text-[#191919] dark:text-[#F4F4F2]" />
                                    <h2 className="text-sm font-medium text-[#191919] dark:text-[#F4F4F2]">
                                        {t.settings.aiSectionTitle}
                                    </h2>
                                </div>
                                <p className="mt-1 text-xs text-[#8D8D8D] dark:text-[#8E8E93]">
                                    {t.settings.aiSectionDesc}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleTest('ai')}
                                    disabled={testingTarget !== null || processing}
                                    className="inline-flex h-7 items-center gap-1.5 rounded-full border border-black/[0.08] px-3 text-[11px] font-medium text-[#191919] hover:bg-black/[0.03] dark:border-white/[0.1] dark:text-[#F4F4F2] dark:hover:bg-white/[0.06] disabled:opacity-50 cursor-pointer"
                                >
                                    {testingTarget === 'ai' && <Loader2 className="h-3 w-3 animate-spin" />}
                                    <span>{t.settings.testAiBtn}</span>
                                </button>
                                <span
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] ${aiStatus.className}`}
                                >
                                    <span className={`h-1.5 w-1.5 rounded-full ${aiStatus.dot}`} />
                                    {aiStatus.label}
                                </span>
                            </div>
                        </div>

                        {/* Provider Grid */}
                        <div className="mt-4">
                            <span className="mb-2 block text-[11px] font-medium uppercase tracking-[0.1em] text-[#8D8D8D] dark:text-[#71717A]">
                                {t.settings.chooseProvider}
                            </span>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                                {ai_providers.map((provider) => {
                                    const active = data.ai_provider === provider.id;
                                    const isSavedConnected = provider.id === ai_provider && savedAiState === 'connected';
                                    const isSavedEnv = provider.id === ai_provider && savedAiState === 'env';
                                    const badge = isId ? provider.badge_id : provider.badge_en;
                                    return (
                                        <button
                                            key={provider.id}
                                            type="button"
                                            onClick={() => handleSelectAiProvider(provider)}
                                            aria-pressed={active}
                                            className={`group flex flex-col items-start rounded-2xl border px-3.5 py-3 text-left transition-all cursor-pointer ${
                                                active
                                                    ? 'border-[#191919] bg-[#FAFAFA] shadow-[0_2px_10px_rgba(0,0,0,0.05)] dark:border-white/35 dark:bg-[#1E1F23]'
                                                    : isSavedConnected || isSavedEnv
                                                        ? 'border-black/[0.12] bg-[#FCFCFB] hover:border-black/20 dark:border-white/[0.14] dark:bg-[#17181B] dark:hover:border-white/25'
                                                        : 'border-black/[0.06] bg-white hover:border-black/15 hover:bg-[#FAFAFA]/60 dark:border-white/[0.08] dark:bg-[#131416] dark:hover:border-white/20 dark:hover:bg-[#191A1D]'
                                            }`}
                                        >
                                            <div className="flex w-full items-center justify-between gap-1.5">
                                                <span
                                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                                                        active
                                                            ? 'border-black/[0.08] bg-white text-[#191919] dark:border-white/[0.12] dark:bg-[#131416] dark:text-[#F4F4F2]'
                                                            : 'border-black/[0.05] bg-[#F8F8F6] text-[#191919] dark:border-white/[0.08] dark:bg-[#1B1C20] dark:text-[#F4F4F2]'
                                                    }`}
                                                >
                                                    <ProviderLogo id={provider.id} kind="ai" className="h-4 w-4" />
                                                </span>
                                                {isSavedConnected ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-1.5 py-0.5 text-[9.5px] font-medium text-[#191919] dark:bg-white/[0.09] dark:text-[#F4F4F2]">
                                                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0EA874]" />
                                                        <span>{t.settings.statusConnected}</span>
                                                    </span>
                                                ) : isSavedEnv ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.04] px-1.5 py-0.5 text-[9.5px] font-medium text-[#5B5B5B] dark:bg-white/[0.07] dark:text-[#A1A1AA]">
                                                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                                                        <span>.env</span>
                                                    </span>
                                                ) : active ? (
                                                    <span className="rounded-full bg-black/[0.04] px-1.5 py-0.5 text-[9.5px] text-[#6B6B66] dark:bg-white/[0.07] dark:text-[#A1A1AA]">
                                                        {t.settings.editingDraftBadge}
                                                    </span>
                                                ) : null}
                                            </div>
                                            <span className="mt-2.5 text-xs font-medium text-[#191919] dark:text-[#F4F4F2]">
                                                {provider.name}
                                            </span>
                                            {badge && (
                                                <span className="mt-1 rounded-full bg-black/[0.04] px-2 py-0.5 text-[10px] text-[#6B6B66] dark:bg-white/[0.07] dark:text-[#A1A1AA]">
                                                    {badge}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Model + API Key Row */}
                        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]">
                                    {t.settings.modelLabel}
                                </label>
                                <WabiSelect
                                    value={effectiveModelValue}
                                    onChange={(val) => {
                                        if (val === '__custom__') {
                                            setCustomModelMode(true);
                                        } else {
                                            setCustomModelMode(false);
                                            setData('ai_model', val);
                                        }
                                    }}
                                    options={modelOptions}
                                    ariaLabel={t.settings.modelLabel}
                                    triggerClassName="w-full justify-between"
                                    menuClassName="min-w-[220px]"
                                />
                                {customModelMode && (
                                    <input
                                        type="text"
                                        value={data.ai_model}
                                        onChange={(e) => setData('ai_model', e.target.value)}
                                        placeholder={t.settings.customModelPlaceholder}
                                        className={`mt-2 ${inputClasses}`}
                                    />
                                )}
                            </div>

                            <div className="min-w-0">
                                <div className="mb-1.5 flex items-center justify-between gap-2">
                                    <label
                                        htmlFor="ai-api-key"
                                        className="text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                                    >
                                        {t.settings.apiKeyLabel}
                                        {activeAiMeta?.requires_key === false && (
                                            <span className="ml-1.5 font-normal text-[#8D8D8D]">
                                                ({isId ? 'opsional' : 'optional'})
                                            </span>
                                        )}
                                    </label>
                                    {activeAiMeta?.key_url && (
                                        <a
                                            href={activeAiMeta.key_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 text-[11px] text-[#8D8D8D] underline decoration-black/10 underline-offset-2 transition-colors hover:text-[#191919] dark:text-[#8E8E93] dark:decoration-white/15 dark:hover:text-[#F4F4F2]"
                                        >
                                            {t.settings.getKey}
                                            <ExternalLink className="h-3 w-3" />
                                        </a>
                                    )}
                                </div>

                                <div className="relative">
                                    <input
                                        id="ai-api-key"
                                        type={showAiKey ? 'text' : 'password'}
                                        autoComplete="off"
                                        spellCheck={false}
                                        value={data.ai_api_key}
                                        onChange={(e) => setData('ai_api_key', e.target.value)}
                                        placeholder={activeAiMeta?.key_placeholder || t.settings.geminiKeyPlaceholder}
                                        className={`${inputClasses} pr-10`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowAiKey((v) => !v)}
                                        aria-label="Toggle API key visibility"
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8D8D8D] hover:text-[#191919] dark:hover:text-[#F4F4F2] cursor-pointer"
                                    >
                                        {showAiKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Custom Endpoint / Proxy URL */}
                        {activeAiMeta?.supports_custom_url && (
                            <div className="mt-3">
                                {data.ai_provider !== 'custom' && !showEndpointOverride ? (
                                    <button
                                        type="button"
                                        onClick={() => setShowEndpointOverride(true)}
                                        className="text-[11px] text-[#8D8D8D] underline underline-offset-2 hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2] cursor-pointer"
                                    >
                                        + {t.settings.overrideEndpoint}
                                    </button>
                                ) : (
                                    <div>
                                        <div className="mb-1 flex items-center justify-between">
                                            <label
                                                htmlFor="ai-base-url"
                                                className="text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                                            >
                                                {t.settings.baseUrlLabel}
                                            </label>
                                            {data.ai_provider !== 'custom' && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setShowEndpointOverride(false);
                                                        setData('ai_base_url', '');
                                                    }}
                                                    className="text-[11px] text-[#8D8D8D] hover:text-[#191919] dark:hover:text-[#F4F4F2] cursor-pointer"
                                                >
                                                    Reset default
                                                </button>
                                            )}
                                        </div>
                                        <input
                                            id="ai-base-url"
                                            type="url"
                                            value={data.ai_base_url}
                                            onChange={(e) => setData('ai_base_url', e.target.value)}
                                            placeholder={activeAiMeta?.default_base_url || 'https://api.openai.com/v1'}
                                            className={inputClasses}
                                        />
                                        {errors.ai_base_url && (
                                            <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                                {errors.ai_base_url}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {errors.ai_api_key && (
                            <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400">
                                {errors.ai_api_key}
                            </p>
                        )}

                        {/* Saved AI Key Status Row */}
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#8D8D8D] dark:text-[#8E8E93]">
                            {effectiveHasAiKey && effectiveAiPreview && data.ai_provider === ai_provider ? (
                                <>
                                    <span className="rounded-full border border-black/[0.08] bg-white px-2.5 py-0.5 font-mono text-[#5B5B5B] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#D4D4D8]">
                                        {effectiveAiPreview}
                                    </span>
                                    <span>{t.settings.keepKeyHint}</span>
                                    <button
                                        type="button"
                                        onClick={() => handleClear('ai')}
                                        className={clearButtonClass('ai')}
                                    >
                                        {clearConfirm === 'ai' ? t.settings.clearConfirm : t.settings.clearKey}
                                    </button>
                                </>
                            ) : activeAiMeta?.requires_key === false ? (
                                <span>{t.settings.optionalKeyHint}</span>
                            ) : has_env_gemini && data.ai_provider === 'gemini' ? (
                                <span>{t.settings.envFallbackHint}</span>
                            ) : (
                                <span>{t.settings.notSetHint}</span>
                            )}
                        </div>

                        {/* Contextual Setup Guide Accordion */}
                        <div className="mt-3 border-t border-black/[0.05] pt-3 dark:border-white/[0.07]">
                            <button
                                type="button"
                                onClick={() => setAiGuideOpen((v) => !v)}
                                className="flex w-full items-center justify-between text-left text-[11.5px] font-medium text-[#5B5B5B] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] cursor-pointer"
                            >
                                <span className="inline-flex items-center gap-1.5">
                                    <BookOpen className="h-3.5 w-3.5" />
                                    {t.settings.setupGuideTitle} · {activeAiMeta?.name}
                                </span>
                                <ChevronDown
                                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                        aiGuideOpen ? 'rotate-180' : ''
                                    }`}
                                />
                            </button>
                            {aiGuideOpen && (
                                <ol className="mt-2.5 list-decimal space-y-1 pl-4 text-[11.5px] leading-relaxed text-[#6B6B66] dark:text-[#A1A1AA]">
                                    {aiGuideSteps.map((step) => (
                                        <li key={step}>{step}</li>
                                    ))}
                                </ol>
                            )}
                        </div>
                    </section>

                    {/* Section 2: Web Search Engine Catalog */}
                    <section className="rounded-3xl border border-black/[0.06] bg-white p-5 sm:p-6 shadow-[0_2px_12px_rgb(0,0,0,0.03)] dark:border-white/[0.08] dark:bg-[#161719]">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Globe className="h-4 w-4 text-[#191919] dark:text-[#F4F4F2]" />
                                    <h2 className="text-sm font-medium text-[#191919] dark:text-[#F4F4F2]">
                                        {t.settings.webSearchTitle}
                                    </h2>
                                </div>
                                <p className="mt-1 text-xs text-[#8D8D8D] dark:text-[#8E8E93]">
                                    {t.settings.webSearchDesc}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleTest('search')}
                                    disabled={testingTarget !== null || processing}
                                    className="inline-flex h-7 items-center gap-1.5 rounded-full border border-black/[0.08] px-3 text-[11px] font-medium text-[#191919] hover:bg-black/[0.03] dark:border-white/[0.1] dark:text-[#F4F4F2] dark:hover:bg-white/[0.06] disabled:opacity-50 cursor-pointer"
                                >
                                    {testingTarget === 'search' && <Loader2 className="h-3 w-3 animate-spin" />}
                                    <span>{t.settings.testSearchBtn}</span>
                                </button>
                                <span
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] ${searchStatus.className}`}
                                >
                                    <span className={`h-1.5 w-1.5 rounded-full ${searchStatus.dot}`} />
                                    {searchStatus.label}
                                </span>
                            </div>
                        </div>

                        {/* Search Provider Grid */}
                        <div className="mt-4">
                            <span className="mb-2 block text-[11px] font-medium uppercase tracking-[0.1em] text-[#8D8D8D] dark:text-[#71717A]">
                                {t.settings.chooseSearchProvider}
                            </span>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                {search_providers.map((provider) => {
                                    const active = data.web_search_provider === provider.id;
                                    const isSavedConnected = provider.id === web_search_provider && savedSearchState === 'connected';
                                    const isSavedEnv = provider.id === web_search_provider && savedSearchState === 'env';
                                    const badge = isId ? provider.badge_id : provider.badge_en;
                                    return (
                                        <button
                                            key={provider.id}
                                            type="button"
                                            onClick={() => handleSelectSearchProvider(provider)}
                                            aria-pressed={active}
                                            className={`group flex flex-col items-start rounded-2xl border px-3.5 py-3 text-left transition-all cursor-pointer ${
                                                active
                                                    ? 'border-[#191919] bg-[#FAFAFA] shadow-[0_2px_10px_rgba(0,0,0,0.05)] dark:border-white/35 dark:bg-[#1E1F23]'
                                                    : isSavedConnected || isSavedEnv
                                                        ? 'border-black/[0.12] bg-[#FCFCFB] hover:border-black/20 dark:border-white/[0.14] dark:bg-[#17181B] dark:hover:border-white/25'
                                                        : 'border-black/[0.06] bg-white hover:border-black/15 hover:bg-[#FAFAFA]/60 dark:border-white/[0.08] dark:bg-[#131416] dark:hover:border-white/20 dark:hover:bg-[#191A1D]'
                                            }`}
                                        >
                                            <div className="flex w-full items-center justify-between gap-1.5">
                                                <span
                                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                                                        active
                                                            ? 'border-black/[0.08] bg-white text-[#191919] dark:border-white/[0.12] dark:bg-[#131416] dark:text-[#F4F4F2]'
                                                            : 'border-black/[0.05] bg-[#F8F8F6] text-[#191919] dark:border-white/[0.08] dark:bg-[#1B1C20] dark:text-[#F4F4F2]'
                                                    }`}
                                                >
                                                    <ProviderLogo id={provider.id} kind="search" className="h-4 w-4" />
                                                </span>
                                                {isSavedConnected ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-1.5 py-0.5 text-[9.5px] font-medium text-[#191919] dark:bg-white/[0.09] dark:text-[#F4F4F2]">
                                                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0EA874]" />
                                                        <span>
                                                            {provider.id === 'duckduckgo' || (provider.id === 'custom' && !has_search_key)
                                                                ? t.settings.noKeyNeeded
                                                                : t.settings.statusConnected}
                                                        </span>
                                                    </span>
                                                ) : isSavedEnv ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.04] px-1.5 py-0.5 text-[9.5px] font-medium text-[#5B5B5B] dark:bg-white/[0.07] dark:text-[#A1A1AA]">
                                                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                                                        <span>.env</span>
                                                    </span>
                                                ) : active ? (
                                                    <span className="rounded-full bg-black/[0.04] px-1.5 py-0.5 text-[9.5px] text-[#6B6B66] dark:bg-white/[0.07] dark:text-[#A1A1AA]">
                                                        {t.settings.editingDraftBadge}
                                                    </span>
                                                ) : null}
                                            </div>
                                            <span className="mt-2.5 text-xs font-medium text-[#191919] dark:text-[#F4F4F2]">
                                                {provider.name}
                                            </span>
                                            {badge && (
                                                <span className="mt-1 rounded-full bg-black/[0.04] px-2 py-0.5 text-[10px] text-[#6B6B66] dark:bg-white/[0.07] dark:text-[#A1A1AA]">
                                                    {badge}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Search Provider Inputs */}
                        {data.web_search_provider === 'duckduckgo' ? (
                            <p className="mt-4 rounded-2xl border border-black/[0.05] bg-[#FAFAFA] px-4 py-3 text-xs leading-relaxed text-[#6B6B66] dark:border-white/[0.07] dark:bg-[#111214] dark:text-[#A1A1AA]">
                                {t.settings.duckduckgoInfo}
                            </p>
                        ) : (
                            <div className="mt-4 space-y-3">
                                {data.web_search_provider === 'custom' && (
                                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
                                        <div>
                                            <label
                                                htmlFor="web-search-base-url"
                                                className="mb-1.5 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                                            >
                                                {t.settings.endpointUrlLabel}
                                            </label>
                                            <input
                                                id="web-search-base-url"
                                                type="url"
                                                value={data.web_search_base_url}
                                                onChange={(e) => setData('web_search_base_url', e.target.value)}
                                                placeholder={t.settings.endpointUrlPlaceholder}
                                                className={inputClasses}
                                            />
                                            {errors.web_search_base_url && (
                                                <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                                                    {errors.web_search_base_url}
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <label className="mb-1.5 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]">
                                                {t.settings.authModeLabel}
                                            </label>
                                            <WabiSelect
                                                value={data.web_search_auth_header}
                                                onChange={(val) => setData('web_search_auth_header', val)}
                                                ariaLabel={t.settings.authModeLabel}
                                                triggerClassName="w-full justify-between"
                                                options={[
                                                    { value: 'bearer', label: 'Bearer Token' },
                                                    { value: 'x_api_key', label: 'X-API-KEY' },
                                                    { value: 'query_param', label: 'Query ?api_key=' },
                                                    { value: 'none', label: isId ? 'Tanpa Auth' : 'No Auth' },
                                                ]}
                                            />
                                        </div>
                                    </div>
                                )}

                                {(data.web_search_provider !== 'custom' || data.web_search_auth_header !== 'none') && (
                                    <div>
                                        <div className="mb-1.5 flex items-center justify-between gap-2">
                                            <label
                                                htmlFor="web-search-api-key"
                                                className="text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                                            >
                                                {t.settings.apiKeyLabel}
                                            </label>
                                            {activeSearchMeta?.key_url && (
                                                <a
                                                    href={activeSearchMeta.key_url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1 text-[11px] text-[#8D8D8D] underline decoration-black/10 underline-offset-2 transition-colors hover:text-[#191919] dark:text-[#8E8E93] dark:decoration-white/15 dark:hover:text-[#F4F4F2]"
                                                >
                                                    {t.settings.getKey}
                                                    <ExternalLink className="h-3 w-3" />
                                                </a>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <input
                                                id="web-search-api-key"
                                                type={showSearchKey ? 'text' : 'password'}
                                                autoComplete="off"
                                                spellCheck={false}
                                                value={data.web_search_api_key}
                                                onChange={(e) => setData('web_search_api_key', e.target.value)}
                                                placeholder={activeSearchMeta?.key_placeholder || t.settings.apiKeyPlaceholder}
                                                className={`${inputClasses} pr-10`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowSearchKey((v) => !v)}
                                                aria-label="Toggle search key visibility"
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8D8D8D] hover:text-[#191919] dark:hover:text-[#F4F4F2] cursor-pointer"
                                            >
                                                {showSearchKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {data.web_search_provider === 'custom' && (
                                    <p className="text-[11px] leading-relaxed text-[#8D8D8D] dark:text-[#71717A]">
                                        {t.settings.customSearchJsonHint}
                                    </p>
                                )}
                            </div>
                        )}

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

                        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#8D8D8D] dark:text-[#8E8E93]">
                            {has_search_key && search_preview && data.web_search_provider === web_search_provider ? (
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
                                        {clearConfirm === 'search' ? t.settings.clearConfirm : t.settings.clearKey}
                                    </button>
                                </>
                            ) : activeSearchMeta?.requires_key === false ? (
                                <span>{t.settings.optionalKeyHint}</span>
                            ) : hasSearchEnvFor(data.web_search_provider) ? (
                                <span>{t.settings.envFallbackHint}</span>
                            ) : (
                                <span>{t.settings.notSetHint}</span>
                            )}
                        </div>

                        <p className="mt-2.5 text-[11px] leading-relaxed text-[#8D8D8D] dark:text-[#71717A]">
                            {t.settings.webSearchRecommend}
                        </p>

                        {/* Contextual Setup Guide Accordion */}
                        <div className="mt-3 border-t border-black/[0.05] pt-3 dark:border-white/[0.07]">
                            <button
                                type="button"
                                onClick={() => setSearchGuideOpen((v) => !v)}
                                className="flex w-full items-center justify-between text-left text-[11.5px] font-medium text-[#5B5B5B] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] cursor-pointer"
                            >
                                <span className="inline-flex items-center gap-1.5">
                                    <BookOpen className="h-3.5 w-3.5" />
                                    {t.settings.setupGuideTitle} · {activeSearchMeta?.name}
                                </span>
                                <ChevronDown
                                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                        searchGuideOpen ? 'rotate-180' : ''
                                    }`}
                                />
                            </button>
                            {searchGuideOpen && (
                                <ol className="mt-2.5 list-decimal space-y-1 pl-4 text-[11.5px] leading-relaxed text-[#6B6B66] dark:text-[#A1A1AA]">
                                    {searchGuideSteps.map((step) => (
                                        <li key={step}>{step}</li>
                                    ))}
                                </ol>
                            )}
                        </div>
                    </section>

                    {/* Section 3: Default Outreach Offer Profile */}
                    <section className="rounded-3xl border border-black/[0.06] bg-white p-5 sm:p-6 shadow-[0_2px_12px_rgb(0,0,0,0.03)] dark:border-white/[0.08] dark:bg-[#161719]">
                        <div className="flex items-start gap-2">
                            <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-[#0EA874]" />
                            <div>
                                <h2 className="text-sm font-medium text-[#191919] dark:text-[#F4F4F2]">
                                    {t.settings.offerSectionTitle}
                                </h2>
                                <p className="mt-1 text-xs text-[#8D8D8D] dark:text-[#8E8E93]">
                                    {t.settings.offerSectionDesc}
                                </p>
                            </div>
                        </div>

                        <div className="mt-4">
                            <label
                                htmlFor="default-offer-profile"
                                className="mb-1.5 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                            >
                                {t.settings.offerProfileLabel}
                            </label>
                            <textarea
                                id="default-offer-profile"
                                rows={3}
                                value={data.default_offer_profile}
                                onChange={(e) => setData('default_offer_profile', e.target.value)}
                                placeholder={t.settings.offerProfilePlaceholder}
                                className="w-full rounded-2xl border border-black/[0.08] bg-[#F8F8F8] px-3.5 py-2.5 text-base sm:text-xs leading-relaxed text-[#191919] placeholder:text-[#8D8D8D] transition-colors focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:placeholder:text-[#71717A] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                            />
                        </div>
                    </section>

                    {feedback && (
                        <div
                            role="status"
                            className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
                                feedback.type === 'success'
                                    ? 'border-[#0EA874]/30 bg-[#0EA874]/[0.06] text-[#0A845B] dark:border-[#0EA874]/35 dark:bg-[#0EA874]/[0.1] dark:text-[#26C48D]'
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
