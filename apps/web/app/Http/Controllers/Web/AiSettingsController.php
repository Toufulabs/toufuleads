<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\UserAiSetting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class AiSettingsController extends Controller
{
    /**
     * Display the AI & Integrations settings page.
     */
    public function edit(Request $request): Response
    {
        $setting = $request->user()->aiSetting()->first();

        $geminiKey = $setting?->gemini_api_key;
        $searchKey = $setting?->web_search_api_key;

        $webSearchProvider = $setting?->web_search_provider
            ?? UserAiSetting::SEARCH_SERPER;

        return Inertia::render('Settings/AiIndex', [
            'ai_provider' => $setting?->ai_provider ?? UserAiSetting::PROVIDER_GEMINI,
            'web_search_provider' => $webSearchProvider,
            'has_gemini_key' => filled($geminiKey),
            'gemini_preview' => $this->maskPreview($geminiKey),
            'has_search_key' => filled($searchKey),
            'search_preview' => $this->maskPreview($searchKey),
            'has_env_gemini' => filled(config('services.gemini.api_key')),
            'has_env_search' => filled(config("services.{$webSearchProvider}.api_key"))
                || filled(config('services.serper.api_key'))
                || filled(config('services.tavily.api_key')),
        ]);
    }

    /**
     * Persist the user's BYOK settings. Blank key inputs never overwrite
     * an existing saved key unless the matching clear flag is set.
     */
    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'ai_provider' => ['sometimes', 'string', 'in:gemini'],
            'gemini_api_key' => ['nullable', 'string', 'max:1000'],
            'web_search_provider' => ['sometimes', 'string', 'in:serper,tavily'],
            'web_search_api_key' => ['nullable', 'string', 'max:1000'],
            'clear_gemini_key' => ['sometimes', 'boolean'],
            'clear_search_key' => ['sometimes', 'boolean'],
        ]);

        $user = $request->user();
        $setting = $user->aiSetting()->firstOrNew();

        if (array_key_exists('ai_provider', $validated)) {
            $setting->ai_provider = $validated['ai_provider'];
        } elseif (! $setting->exists) {
            $setting->ai_provider = UserAiSetting::PROVIDER_GEMINI;
        }

        if (array_key_exists('web_search_provider', $validated)) {
            $setting->web_search_provider = $validated['web_search_provider'];
        } elseif (! $setting->exists) {
            $setting->web_search_provider = UserAiSetting::SEARCH_SERPER;
        }

        if ($request->boolean('clear_gemini_key')) {
            $setting->gemini_api_key = null;
        } elseif (filled($validated['gemini_api_key'] ?? null)) {
            $setting->gemini_api_key = trim($validated['gemini_api_key']);
        }

        if ($request->boolean('clear_search_key')) {
            $setting->web_search_api_key = null;
        } elseif (filled($validated['web_search_api_key'] ?? null)) {
            $setting->web_search_provider = $setting->web_search_provider
                ?: UserAiSetting::SEARCH_SERPER;
            $setting->web_search_api_key = trim($validated['web_search_api_key']);
        }

        $setting->user_id = $user->id;
        $setting->save();

        return redirect()->route('settings.ai')->with('status', 'ai-settings-saved');
    }

    /**
     * Lightweight connectivity check for Gemini and Web Search keys.
     * Uses the submitted (unsaved) key when present, then the saved key,
     * then the .env fallback via config/services.php.
     */
    public function test(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'gemini_api_key' => ['nullable', 'string', 'max:1000'],
            'web_search_api_key' => ['nullable', 'string', 'max:1000'],
            'web_search_provider' => ['nullable', 'string', 'in:serper,tavily'],
        ]);

        $setting = $request->user()->aiSetting()->first();

        $geminiKey = trim((string) (
            filled($validated['gemini_api_key'] ?? null)
                ? $validated['gemini_api_key']
                : (filled($setting?->gemini_api_key)
                    ? $setting->gemini_api_key
                    : config('services.gemini.api_key'))
        ));

        $searchProvider = filled($validated['web_search_provider'] ?? null)
            ? $validated['web_search_provider']
            : ($setting?->web_search_provider ?? UserAiSetting::SEARCH_SERPER);

        $searchKey = trim((string) (
            filled($validated['web_search_api_key'] ?? null)
                ? $validated['web_search_api_key']
                : (filled($setting?->web_search_api_key)
                    ? $setting->web_search_api_key
                    : config("services.{$searchProvider}.api_key"))
        ));

        if ($geminiKey === '' && $searchKey === '') {
            return response()->json([
                'ok' => false,
                'message' => 'No API key configured. Add a key or set fallback keys in .env.',
            ]);
        }

        $failed = [];

        if ($geminiKey !== '') {
            $geminiResult = $this->testGemini($geminiKey);

            if (! $geminiResult['ok']) {
                $failed[] = 'Gemini ('.($geminiResult['error'] ?? 'unknown error').')';
            }
        }

        if ($searchKey !== '') {
            $searchResult = $this->testWebSearch($searchProvider, $searchKey);

            if (! $searchResult['ok']) {
                $failed[] = 'Web Search ('.($searchResult['error'] ?? 'unknown error').')';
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
            'message' => 'Connection successful. Your AI and search keys are active.',
        ]);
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
    private function testWebSearch(string $provider, string $apiKey): array
    {
        try {
            if ($provider === UserAiSetting::SEARCH_TAVILY) {
                $response = $this->pendingHttp(12)
                    ->post('https://api.tavily.com/search', [
                        'api_key' => $apiKey,
                        'query' => 'ToufuLeads connectivity test',
                        'max_results' => 1,
                    ]);

                if ($response->successful()) {
                    return ['ok' => true, 'error' => null];
                }

                return ['ok' => false, 'error' => $this->describeHttpFailure($response)];
            }

            $response = $this->pendingHttp(12)
                ->withHeaders(['X-API-KEY' => $apiKey])
                ->post('https://google.serper.dev/search', [
                    'q' => 'ToufuLeads connectivity test',
                    'num' => 1,
                ]);

            if ($response->successful()) {
                return ['ok' => true, 'error' => null];
            }

            return ['ok' => false, 'error' => $this->describeHttpFailure($response)];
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
        $request = Http::timeout($timeout)->acceptJson();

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

        return 'HTTP '.$status.($detail ? ': '.$detail : '');
    }

    private function describeException(Throwable $e): string
    {
        $message = trim($e->getMessage());

        if (preg_match('/cURL error 60|SSL certificate/i', $message)) {
            return $message.' [SSL certificate issue: set curl.cainfo in php.ini or enable local TLS bypass]';
        }

        return $message !== '' ? $message : $e::class;
    }

    private function maskPreview(?string $key): ?string
    {
        if (blank($key)) {
            return null;
        }

        return '••••'.substr((string) $key, -4);
    }
}
