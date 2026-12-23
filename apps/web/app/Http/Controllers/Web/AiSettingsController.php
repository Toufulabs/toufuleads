<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\UserAiSetting;
use App\Services\AiProviderCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class AiSettingsController extends Controller
{
    /**
     * Display the AI & Web Search BYOK Integration Hub settings page.
     */
    public function edit(Request $request): Response
    {
        $setting = $request->user()->aiSetting()->first();

        $aiProvider = $setting?->ai_provider ?? UserAiSetting::PROVIDER_GEMINI;
        if (! in_array($aiProvider, AiProviderCatalog::aiProviderIds(), true)) {
            $aiProvider = UserAiSetting::PROVIDER_GEMINI;
        }

        $aiKey = $setting?->resolvedAiApiKey();
        $searchKey = $setting?->web_search_api_key;

        $webSearchProvider = $setting?->web_search_provider
            ?? UserAiSetting::SEARCH_SERPER;
        if (! in_array($webSearchProvider, AiProviderCatalog::searchProviderIds(), true)) {
            $webSearchProvider = UserAiSetting::SEARCH_SERPER;
        }

        return Inertia::render('Settings/AiIndex', [
            'ai_provider' => $aiProvider,
            'ai_model' => $setting?->ai_model ?? '',
            'ai_base_url' => $setting?->ai_base_url ?? '',
            'web_search_provider' => $webSearchProvider,
            'web_search_base_url' => $setting?->web_search_base_url ?? '',
            'web_search_auth_header' => $setting?->web_search_auth_header ?? 'bearer',
            'has_ai_key' => filled($aiKey),
            'ai_preview' => $this->maskPreview($aiKey),
            'has_gemini_key' => filled($aiKey),
            'gemini_preview' => $this->maskPreview($aiKey),
            'has_search_key' => filled($searchKey),
            'search_preview' => $this->maskPreview($searchKey),
            'has_env_gemini' => filled(config('services.gemini.api_key')),
            'has_env_search' => filled(config("services.{$webSearchProvider}.api_key"))
                || filled(config('services.serper.api_key'))
                || filled(config('services.tavily.api_key')),
            'env_search_providers' => [
                'serper' => filled(config('services.serper.api_key')),
                'tavily' => filled(config('services.tavily.api_key')),
            ],
            'ai_providers' => array_values(AiProviderCatalog::aiProviders()),
            'search_providers' => array_values(AiProviderCatalog::searchProviders()),
            'default_offer_profile' => $setting?->default_offer_profile ?? '',
        ]);
    }

    /**
     * Persist the user's BYOK settings. Blank key inputs never overwrite
     * an existing saved key unless the matching clear flag is set.
     */
    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'ai_provider' => ['sometimes', 'string', Rule::in(AiProviderCatalog::aiProviderIds())],
            'ai_model' => ['sometimes', 'nullable', 'string', 'max:120'],
            'ai_base_url' => ['sometimes', 'nullable', 'string', 'max:512'],
            'ai_api_key' => ['nullable', 'string', 'max:1000'],
            'gemini_api_key' => ['nullable', 'string', 'max:1000'],
            'web_search_provider' => ['sometimes', 'string', Rule::in(AiProviderCatalog::searchProviderIds())],
            'web_search_base_url' => ['sometimes', 'nullable', 'string', 'max:512'],
            'web_search_auth_header' => ['sometimes', 'nullable', 'string', Rule::in(['bearer', 'x_api_key', 'query_param', 'none'])],
            'web_search_api_key' => ['nullable', 'string', 'max:1000'],
            'clear_ai_key' => ['sometimes', 'boolean'],
            'clear_gemini_key' => ['sometimes', 'boolean'],
            'clear_search_key' => ['sometimes', 'boolean'],
            'default_offer_profile' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        if (filled($validated['ai_base_url'] ?? null) && ! AiProviderCatalog::isSafeEndpointUrl((string) $validated['ai_base_url'])) {
            return back()->withErrors([
                'ai_base_url' => 'URL endpoint AI tidak valid atau diblokir oleh kebijakan keamanan.',
            ]);
        }

        if (filled($validated['web_search_base_url'] ?? null) && ! AiProviderCatalog::isSafeEndpointUrl((string) $validated['web_search_base_url'])) {
            return back()->withErrors([
                'web_search_base_url' => 'URL endpoint Web Search tidak valid atau diblokir oleh kebijakan keamanan.',
            ]);
        }

        $user = $request->user();
        $setting = $user->aiSetting()->firstOrNew();
        $previousAiProvider = $setting->exists ? ($setting->ai_provider ?: UserAiSetting::PROVIDER_GEMINI) : null;
        $previousSearchProvider = $setting->exists ? ($setting->web_search_provider ?: UserAiSetting::SEARCH_SERPER) : null;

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

        if (array_key_exists('web_search_base_url', $validated)) {
            $setting->web_search_base_url = filled($validated['web_search_base_url'])
                ? trim((string) $validated['web_search_base_url'])
                : null;
        }

        if (array_key_exists('web_search_auth_header', $validated)) {
            $setting->web_search_auth_header = $validated['web_search_auth_header'] ?: 'bearer';
        }

        if (array_key_exists('default_offer_profile', $validated)) {
            $setting->default_offer_profile = filled($validated['default_offer_profile'])
                ? trim((string) $validated['default_offer_profile'])
                : null;
        }

        $incomingAiKey = filled($validated['ai_api_key'] ?? null)
            ? trim((string) $validated['ai_api_key'])
            : (filled($validated['gemini_api_key'] ?? null) ? trim((string) $validated['gemini_api_key']) : null);

        $aiProviderChanged = $previousAiProvider !== null && $setting->ai_provider !== $previousAiProvider;
        $searchProviderChanged = $previousSearchProvider !== null && $setting->web_search_provider !== $previousSearchProvider;

        if ($request->boolean('clear_ai_key') || $request->boolean('clear_gemini_key')) {
            $setting->ai_api_key = null;
            $setting->gemini_api_key = null;
        } elseif ($incomingAiKey !== null) {
            $setting->ai_api_key = $incomingAiKey;
            if (($setting->ai_provider ?: UserAiSetting::PROVIDER_GEMINI) === UserAiSetting::PROVIDER_GEMINI) {
                $setting->gemini_api_key = $incomingAiKey;
            } else {
                $setting->gemini_api_key = null;
            }
        } elseif ($aiProviderChanged && $setting->ai_provider === UserAiSetting::PROVIDER_CUSTOM) {
            $setting->ai_api_key = null;
            $setting->gemini_api_key = null;
        }

        if ($request->boolean('clear_search_key')) {
            $setting->web_search_api_key = null;
        } elseif (filled($validated['web_search_api_key'] ?? null)) {
            $setting->web_search_provider = $setting->web_search_provider
                ?: UserAiSetting::SEARCH_SERPER;
            $setting->web_search_api_key = trim((string) $validated['web_search_api_key']);
        } elseif ($searchProviderChanged && $setting->web_search_provider === UserAiSetting::SEARCH_CUSTOM) {
            $setting->web_search_api_key = null;
        }

        $setting->user_id = $user->id;
        $setting->save();

        return redirect()->route('settings.ai')->with('status', 'ai-settings-saved');
    }

    /**
     * Connectivity check for the active AI provider and/or Web Search provider.
     */
    public function test(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'target' => ['nullable', 'string', Rule::in(['all', 'ai', 'search'])],
            'ai_provider' => ['nullable', 'string', Rule::in(AiProviderCatalog::aiProviderIds())],
            'ai_model' => ['nullable', 'string', 'max:120'],
            'ai_base_url' => ['nullable', 'string', 'max:512'],
            'ai_api_key' => ['nullable', 'string', 'max:1000'],
            'gemini_api_key' => ['nullable', 'string', 'max:1000'],
            'web_search_provider' => ['nullable', 'string', Rule::in(AiProviderCatalog::searchProviderIds())],
            'web_search_base_url' => ['nullable', 'string', 'max:512'],
            'web_search_auth_header' => ['nullable', 'string', Rule::in(['bearer', 'x_api_key', 'query_param', 'none'])],
            'web_search_api_key' => ['nullable', 'string', 'max:1000'],
        ]);

        $setting = $request->user()->aiSetting()->first();
        $target = $validated['target'] ?? 'all';

        $aiProvider = filled($validated['ai_provider'] ?? null)
            ? (string) $validated['ai_provider']
            : ($setting?->ai_provider ?? UserAiSetting::PROVIDER_GEMINI);
        $aiMeta = AiProviderCatalog::aiProviders()[$aiProvider] ?? AiProviderCatalog::aiProviders()['gemini'];

        $aiModel = filled($validated['ai_model'] ?? null)
            ? trim((string) $validated['ai_model'])
            : (filled($setting?->ai_model) ? trim((string) $setting->ai_model) : $aiMeta['default_model']);

        $aiBaseUrl = filled($validated['ai_base_url'] ?? null)
            ? rtrim(trim((string) $validated['ai_base_url']), '/')
            : (filled($setting?->ai_base_url) ? rtrim(trim((string) $setting->ai_base_url), '/') : $aiMeta['default_base_url']);

        $submittedAiKey = filled($validated['ai_api_key'] ?? null)
            ? $validated['ai_api_key']
            : ($validated['gemini_api_key'] ?? null);

        $aiKey = trim((string) (
            filled($submittedAiKey)
                ? $submittedAiKey
                : ($setting?->resolvedAiApiKey()
                    ?? ($aiProvider === UserAiSetting::PROVIDER_GEMINI ? config('services.gemini.api_key') : null))
        ));

        $searchProvider = filled($validated['web_search_provider'] ?? null)
            ? (string) $validated['web_search_provider']
            : ($setting?->web_search_provider ?? UserAiSetting::SEARCH_SERPER);
        $searchMeta = AiProviderCatalog::searchProviders()[$searchProvider] ?? AiProviderCatalog::searchProviders()['serper'];

        $searchBaseUrl = filled($validated['web_search_base_url'] ?? null)
            ? trim((string) $validated['web_search_base_url'])
            : trim((string) ($setting?->web_search_base_url ?? ''));

        $searchAuthHeader = filled($validated['web_search_auth_header'] ?? null)
            ? (string) $validated['web_search_auth_header']
            : ($setting?->web_search_auth_header ?? 'bearer');

        $searchKey = trim((string) (
            filled($validated['web_search_api_key'] ?? null)
                ? $validated['web_search_api_key']
                : (filled($setting?->web_search_api_key)
                    ? $setting->web_search_api_key
                    : config("services.{$searchProvider}.api_key"))
        ));

        $canRunAi = $target !== 'search' && ($aiKey !== '' || ! ($aiMeta['requires_key'] ?? true));
        $canRunSearch = $target !== 'ai' && (
            $searchKey !== ''
            || $searchProvider === UserAiSetting::SEARCH_DUCKDUCKGO
            || ($searchProvider === UserAiSetting::SEARCH_CUSTOM && $searchBaseUrl !== '')
        );

        if (! $canRunAi && ! $canRunSearch) {
            return response()->json([
                'ok' => false,
                'message' => 'No API key configured. Add a key or set fallback keys in .env.',
            ]);
        }

        $failed = [];

        if ($canRunAi) {
            $aiResult = $this->testAiProvider($aiProvider, $aiKey, $aiModel, $aiBaseUrl, $aiMeta);
            if (! $aiResult['ok']) {
                $label = $aiProvider === UserAiSetting::PROVIDER_GEMINI ? 'Gemini' : $aiMeta['name'];
                $failed[] = $label.' ('.($aiResult['error'] ?? 'unknown error').')';
            }
        }

        if ($canRunSearch) {
            $searchResult = $this->testWebSearch($searchProvider, $searchKey, $searchBaseUrl, $searchAuthHeader);
            if (! $searchResult['ok']) {
                $failed[] = ($searchMeta['name'] ?? 'Web Search').' ('.($searchResult['error'] ?? 'unknown error').')';
            }
        }

        if ($failed !== []) {
            return response()->json([
                'ok' => false,
                'message' => 'Connection failed for: '.implode('; ', $failed).'. Check the API key and provider.',
            ]);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Connection successful. Your AI and search providers are active.',
        ]);
    }

    /**
     * @param  array<string, mixed>  $meta
     * @return array{ok: bool, error: ?string}
     */
    private function testAiProvider(string $provider, string $apiKey, string $model, string $baseUrl, array $meta): array
    {
        $protocol = $meta['protocol'] ?? 'gemini';

        if ($protocol === 'gemini') {
            return $this->testGemini($apiKey);
        }

        if (! AiProviderCatalog::isSafeEndpointUrl($baseUrl)) {
            return ['ok' => false, 'error' => 'Invalid or blocked endpoint URL'];
        }

        if ($protocol === 'anthropic') {
            try {
                $endpoint = str_ends_with($baseUrl, '/messages') ? $baseUrl : $baseUrl.'/messages';
                $response = $this->pendingHttp(12)
                    ->withHeaders([
                        'x-api-key' => $apiKey,
                        'anthropic-version' => '2023-06-01',
                    ])
                    ->post($endpoint, [
                        'model' => $model,
                        'max_tokens' => 8,
                        'messages' => [['role' => 'user', 'content' => 'ping']],
                    ]);

                return $response->successful()
                    ? ['ok' => true, 'error' => null]
                    : ['ok' => false, 'error' => $this->describeHttpFailure($response)];
            } catch (Throwable $e) {
                return ['ok' => false, 'error' => $this->describeException($e)];
            }
        }

        // OpenAI-compatible: test lightweight GET /models first, fallback to mini chat completion
        try {
            $modelsUrl = str_ends_with($baseUrl, '/chat/completions')
                ? preg_replace('/\/chat\/completions$/', '/models', $baseUrl)
                : $baseUrl.'/models';

            $req = $this->pendingHttp(12);
            if ($apiKey !== '') {
                $req = $req->withToken($apiKey);
            }

            $modelsResp = $req->get((string) $modelsUrl);
            if ($modelsResp->successful()) {
                return ['ok' => true, 'error' => null];
            }

            if ($modelsResp->status() === 401 || $modelsResp->status() === 403) {
                return ['ok' => false, 'error' => $this->describeHttpFailure($modelsResp)];
            }

            $chatUrl = str_ends_with($baseUrl, '/chat/completions') ? $baseUrl : $baseUrl.'/chat/completions';
            $chatResp = $req->post($chatUrl, [
                'model' => $model,
                'max_tokens' => 4,
                'messages' => [['role' => 'user', 'content' => 'ping']],
            ]);

            return $chatResp->successful()
                ? ['ok' => true, 'error' => null]
                : ['ok' => false, 'error' => $this->describeHttpFailure($chatResp)];
        } catch (Throwable $e) {
            return ['ok' => false, 'error' => $this->describeException($e)];
        }
    }

    /**
     * @return array{ok: bool, error: ?string}
     */
    private function testGemini(string $apiKey): array
    {
        try {
            $response = $this->pendingHttp(12)
                ->withHeaders(['x-goog-api-key' => $apiKey])
                ->get('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1');

            if ($response->successful()) {
                return ['ok' => true, 'error' => null];
            }

            return ['ok' => false, 'error' => $this->describeHttpFailure($response)];
        } catch (Throwable $e) {
            return ['ok' => false, 'error' => $this->describeException($e)];
        }
    }

    /**
     * @return array{ok: bool, error: ?string}
     */
    private function testWebSearch(string $provider, string $apiKey, string $baseUrl = '', string $authMode = 'bearer'): array
    {
        try {
            if ($provider === UserAiSetting::SEARCH_DUCKDUCKGO) {
                $response = $this->pendingHttp(12)
                    ->get('https://html.duckduckgo.com/html/', ['q' => 'ToufuLeads']);

                return $response->successful()
                    ? ['ok' => true, 'error' => null]
                    : ['ok' => false, 'error' => $this->describeHttpFailure($response)];
            }

            if ($provider === UserAiSetting::SEARCH_CUSTOM) {
                if ($baseUrl === '' || ! AiProviderCatalog::isSafeEndpointUrl($baseUrl)) {
                    return ['ok' => false, 'error' => 'Invalid or empty Custom Search URL'];
                }

                $req = $this->pendingHttp(12);
                if ($apiKey !== '') {
                    if ($authMode === 'x_api_key') {
                        $req = $req->withHeaders(['X-API-KEY' => $apiKey]);
                    } elseif ($authMode === 'bearer') {
                        $req = $req->withToken($apiKey);
                    }
                }
                $params = ['q' => 'ToufuLeads connectivity test', 'format' => 'json'];
                if ($apiKey !== '' && $authMode === 'query_param') {
                    $params['api_key'] = $apiKey;
                }

                $response = $req->get($baseUrl, $params);

                return $response->successful()
                    ? ['ok' => true, 'error' => null]
                    : ['ok' => false, 'error' => $this->describeHttpFailure($response)];
            }

            if ($provider === UserAiSetting::SEARCH_BRAVE) {
                $response = $this->pendingHttp(12)
                    ->withHeaders(['X-Subscription-Token' => $apiKey])
                    ->get('https://api.search.brave.com/res/v1/web/search', [
                        'q' => 'ToufuLeads test',
                        'count' => 1,
                    ]);

                return $response->successful()
                    ? ['ok' => true, 'error' => null]
                    : ['ok' => false, 'error' => $this->describeHttpFailure($response)];
            }

            if ($provider === UserAiSetting::SEARCH_EXA) {
                $response = $this->pendingHttp(12)
                    ->withHeaders(['x-api-key' => $apiKey])
                    ->post('https://api.exa.ai/search', [
                        'query' => 'ToufuLeads test',
                        'numResults' => 1,
                    ]);

                return $response->successful()
                    ? ['ok' => true, 'error' => null]
                    : ['ok' => false, 'error' => $this->describeHttpFailure($response)];
            }

            if ($provider === UserAiSetting::SEARCH_TAVILY) {
                $response = $this->pendingHttp(12)
                    ->post('https://api.tavily.com/search', [
                        'api_key' => $apiKey,
                        'query' => 'ToufuLeads connectivity test',
                        'max_results' => 1,
                    ]);

                return $response->successful()
                    ? ['ok' => true, 'error' => null]
                    : ['ok' => false, 'error' => $this->describeHttpFailure($response)];
            }

            $response = $this->pendingHttp(12)
                ->withHeaders(['X-API-KEY' => $apiKey])
                ->post('https://google.serper.dev/search', [
                    'q' => 'ToufuLeads connectivity test',
                    'num' => 1,
                ]);

            return $response->successful()
                ? ['ok' => true, 'error' => null]
                : ['ok' => false, 'error' => $this->describeHttpFailure($response)];
        } catch (Throwable $e) {
            return ['ok' => false, 'error' => $this->describeException($e)];
        }
    }

    /**
     * Local Windows PHP often has no CA bundle configured, causing cURL error 60.
     * Only relax TLS verification for local environments; production stays verified.
     */
    private function pendingHttp(int $timeout)
    {
        $request = Http::timeout($timeout)->withoutRedirecting()->acceptJson();

        if (app()->isLocal()) {
            $request = $request->withoutVerifying();
        }

        return $request;
    }

    private function describeHttpFailure($response): string
    {
        $status = $response->status();
        $detail = null;

        $jsonMessage = $response->json('error.message')
            ?? $response->json('message')
            ?? $response->json('detail');

        if (is_string($jsonMessage) && trim($jsonMessage) !== '') {
            $detail = trim($jsonMessage);
        } else {
            $body = trim((string) $response->body());

            if ($body !== '') {
                $body = (string) preg_replace('/\s+/', ' ', strip_tags($body));
                $detail = mb_substr($body, 0, 200);
            }
        }

        if (is_string($detail)) {
            $detail = $this->redactSecrets($detail);
        }

        return 'HTTP '.$status.($detail ? ': '.$detail : '');
    }

    private function describeException(Throwable $e): string
    {
        $message = $this->redactSecrets(trim($e->getMessage()));

        if (preg_match('/cURL error 60|SSL certificate/i', $message)) {
            return $message.' [SSL certificate issue: set curl.cainfo in php.ini or enable local TLS bypass]';
        }

        return $message !== '' ? mb_substr($message, 0, 300) : $e::class;
    }

    private function redactSecrets(string $text): string
    {
        $scrubbed = (string) preg_replace(
            '/([?&](?:api_key|key|token|access_token)=)[^&\s]+/i',
            '$1[redacted]',
            $text
        );

        return (string) preg_replace('/(AIza[0-9A-Za-z\-_]{16,}|[A-Za-z0-9_\-]{32,})/', '[redacted]', $scrubbed);
    }

    private function maskPreview(?string $key): ?string
    {
        if (blank($key)) {
            return null;
        }

        return '••••'.substr((string) $key, -4);
    }
}
