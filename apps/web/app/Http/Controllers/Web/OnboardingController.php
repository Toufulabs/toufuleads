<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\UserAiSetting;
use App\Models\WaTemplate;
use App\Services\AiProviderCatalog;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class OnboardingController extends Controller
{
    /**
     * Display the focused 2-step post-register onboarding wizard (one-time only).
     */
    public function show(Request $request): Response|RedirectResponse
    {
        $user = $request->user();
        $setting = $user->aiSetting()->first();

        if ($this->hasCompletedOnboarding($setting)) {
            return redirect()->route('discover');
        }

        $aiProvider = $setting?->ai_provider ?? UserAiSetting::PROVIDER_GEMINI;
        if (! in_array($aiProvider, AiProviderCatalog::aiProviderIds(), true)) {
            $aiProvider = UserAiSetting::PROVIDER_GEMINI;
        }

        $searchProvider = $setting?->web_search_provider ?? UserAiSetting::SEARCH_SERPER;
        if (! in_array($searchProvider, AiProviderCatalog::searchProviderIds(), true)) {
            $searchProvider = UserAiSetting::SEARCH_SERPER;
        }

        $aiKey = $setting?->resolvedAiApiKey();
        $searchKey = $setting?->web_search_api_key;

        return Inertia::render('Onboarding/Index', [
            'default_offer_profile' => $setting?->default_offer_profile ?? '',
            'ai_provider' => $aiProvider,
            'ai_model' => $setting?->ai_model ?? '',
            'ai_base_url' => $setting?->ai_base_url ?? '',
            'has_ai_key' => filled($aiKey),
            'web_search_provider' => $searchProvider,
            'has_search_key' => filled($searchKey),
            'ai_providers' => array_values(AiProviderCatalog::aiProviders()),
            'search_providers' => array_values(AiProviderCatalog::searchProviders()),
        ]);
    }

    /**
     * Save offer profile + optional AI setup and tailor the user's starter WA template.
     */
    public function store(Request $request): RedirectResponse
    {
        $user = $request->user();
        $existingSetting = $user->aiSetting()->first();

        if ($this->hasCompletedOnboarding($existingSetting)) {
            return redirect()->route('discover');
        }

        $validated = $request->validate([
            'offer_niche' => ['nullable', 'string', 'min:2', 'max:120'],
            'default_offer_profile' => ['nullable', 'string', 'min:4', 'max:1000'],
            'ai_provider' => ['sometimes', 'string', Rule::in(AiProviderCatalog::aiProviderIds())],
            'ai_model' => ['sometimes', 'nullable', 'string', 'max:120'],
            'ai_base_url' => [
                Rule::requiredIf(fn () => $request->input('ai_provider') === UserAiSetting::PROVIDER_CUSTOM),
                'nullable',
                'url',
                'max:512',
            ],
            'ai_api_key' => ['nullable', 'string', 'min:8', 'max:1000'],
            'web_search_provider' => ['sometimes', 'string', Rule::in(AiProviderCatalog::searchProviderIds())],
            'web_search_api_key' => ['nullable', 'string', 'min:6', 'max:1000'],
        ]);

        if (filled($validated['ai_base_url'] ?? null) && ! AiProviderCatalog::isSafeEndpointUrl((string) $validated['ai_base_url'])) {
            return back()->withErrors([
                'ai_base_url' => 'URL endpoint AI tidak valid atau diblokir oleh kebijakan keamanan.',
            ]);
        }

        $hasAnyInput = filled($validated['offer_niche'] ?? null)
            || filled($validated['default_offer_profile'] ?? null)
            || filled($validated['ai_api_key'] ?? null)
            || (($validated['ai_provider'] ?? null) === UserAiSetting::PROVIDER_CUSTOM && filled($validated['ai_base_url'] ?? null));

        if (! $hasAnyInput) {
            return back()->withErrors([
                'default_offer_profile' => 'Isi fokus/penawaran singkat Anda atau klik tombol Lewati di pojok kanan atas.',
            ]);
        }

        $setting = $existingSetting ?? new UserAiSetting(['user_id' => $user->id]);
        $setting->user_id = $user->id;

        if (array_key_exists('default_offer_profile', $validated)) {
            $setting->default_offer_profile = filled($validated['default_offer_profile'])
                ? trim((string) $validated['default_offer_profile'])
                : null;
        }

        if (array_key_exists('ai_provider', $validated)) {
            $setting->ai_provider = $validated['ai_provider'];
        } elseif (! $setting->exists) {
            $setting->ai_provider = UserAiSetting::PROVIDER_GEMINI;
        }

        if (array_key_exists('ai_model', $validated)) {
            $setting->ai_model = filled($validated['ai_model']) ? trim((string) $validated['ai_model']) : null;
        }

        if (array_key_exists('ai_base_url', $validated)) {
            $setting->ai_base_url = filled($validated['ai_base_url'])
                ? rtrim(trim((string) $validated['ai_base_url']), '/')
                : null;
        }

        if (array_key_exists('web_search_provider', $validated)) {
            $setting->web_search_provider = $validated['web_search_provider'];
        } elseif (! $setting->exists) {
            $setting->web_search_provider = UserAiSetting::SEARCH_SERPER;
        }

        if (filled($validated['ai_api_key'] ?? null)) {
            $incomingKey = trim((string) $validated['ai_api_key']);
            $setting->ai_api_key = $incomingKey;
            if (($setting->ai_provider ?: UserAiSetting::PROVIDER_GEMINI) === UserAiSetting::PROVIDER_GEMINI) {
                $setting->gemini_api_key = $incomingKey;
            }
        }

        if (filled($validated['web_search_api_key'] ?? null)) {
            $setting->web_search_api_key = trim((string) $validated['web_search_api_key']);
        }

        $setting->onboarding_completed_at = now();
        $setting->save();

        $this->ensureTailoredStarterTemplate(
            $user,
            filled($validated['offer_niche'] ?? null) ? trim((string) $validated['offer_niche']) : null,
            $setting->default_offer_profile,
        );

        return redirect()->route('discover')->with('status', 'onboarding-completed');
    }

    /**
     * Mark onboarding as skipped so the user can proceed immediately to Discover.
     */
    public function skip(Request $request): RedirectResponse
    {
        $user = $request->user();
        $setting = $user->aiSetting()->firstOrNew();

        if ($this->hasCompletedOnboarding($setting)) {
            return redirect()->route('discover');
        }

        $setting->user_id = $user->id;
        $setting->ai_provider = $setting->ai_provider ?: UserAiSetting::PROVIDER_GEMINI;
        $setting->web_search_provider = $setting->web_search_provider ?: UserAiSetting::SEARCH_SERPER;
        $setting->onboarding_completed_at = now();
        $setting->save();

        return redirect()->route('discover');
    }

    private function hasCompletedOnboarding(?UserAiSetting $setting): bool
    {
        return $setting !== null && $setting->onboarding_completed_at !== null;
    }

    private function ensureTailoredStarterTemplate(User $user, ?string $niche, ?string $offerProfile): void
    {
        if (! filled($offerProfile) && ! filled($niche)) {
            return;
        }

        $hasAnyTemplate = $user->waTemplates()->exists();
        $label = $niche ? mb_substr($niche, 0, 50) : 'Penawaran Utama';
        $pitchClause = filled($offerProfile)
            ? "Terkait {$offerProfile}, apakah berkenan saya kirimkan detail singkatnya via WhatsApp?"
            : "Terkait {$label}, apakah terbuka untuk diskusi singkat?";

        $body = "Halo {name}, izin perkenalan singkat. Saya melihat profil {category} Anda di {location} sangat relevan. {$pitchClause}";

        if (! $hasAnyTemplate) {
            $defaults = WaTemplate::starterDefaults();
            $defaults[0] = [
                'name' => $label,
                'body' => $body,
                'is_default' => true,
            ];
            $user->waTemplates()->createMany($defaults);

            return;
        }

        // If user already had starter templates, create & promote a tailored default without overwriting custom ones.
        $user->waTemplates()->update(['is_default' => false]);
        $user->waTemplates()->create([
            'name' => $label,
            'body' => $body,
            'is_default' => true,
        ]);
    }
}
