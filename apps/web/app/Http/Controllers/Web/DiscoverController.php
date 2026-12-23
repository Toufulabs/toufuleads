<?php

namespace App\Http\Controllers\Web;

use App\Exceptions\AiDiscoveryException;
use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\Lead;
use App\Services\AiDiscoveryService;
use App\Services\DiscoverSuggestionService;
use App\Services\LeadPersistenceService;
use App\Services\WebPageEnricher;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DiscoverController extends Controller
{
    /**
     * Display the AI Discovery Hub page.
     */
    public function index(Request $request, DiscoverSuggestionService $suggestionService): Response
    {
        $user = $request->user();

        $campaigns = $user->campaigns()
            ->withCount('leads')
            ->orderByDesc('updated_at')
            ->limit(8)
            ->get(['id', 'name', 'keyword', 'location', 'mode', 'status']);

        $setting = $user->aiSetting()->first();
        $resolvedKeys = (new AiDiscoveryService($user))->resolveKeys();

        return Inertia::render('Discover/Index', [
            'campaigns' => $campaigns,
            'suggestions' => $suggestionService->suggestionsFor($user, $campaigns),
            'setupStatus' => [
                'has_offer_profile' => filled($setting?->default_offer_profile),
                'has_ai_key' => (bool) ($resolvedKeys['ai_ready'] ?? false),
                'onboarding_completed' => $setting?->onboarding_completed_at !== null,
            ],
        ]);
    }

    /**
     * Run AI discovery: classify the prompt, redirect to Maps when local,
     * or search the web and extract candidate leads via Gemini.
     */
    public function search(Request $request, DiscoverSuggestionService $suggestionService): JsonResponse
    {
        if (function_exists('set_time_limit')) {
            @set_time_limit(90);
        }

        $validated = $request->validate([
            'prompt' => ['required', 'string', 'max:1000'],
            'source' => ['required', 'string', 'in:auto,google_maps,web_social'],
            'campaign_id' => ['nullable', 'integer'],
        ]);

        $user = $request->user();

        if (! empty($validated['campaign_id'])) {
            $ownsCampaign = $user->campaigns()->whereKey($validated['campaign_id'])->exists();

            if (! $ownsCampaign) {
                abort(403);
            }
        }

        $prompt = trim($validated['prompt']);
        $source = $validated['source'];
        $suggestionService->recordSearch($user, $prompt, $source);

        try {
            $service = new AiDiscoveryService($user);
            $classified = $service->classifyAndBuildQueries($prompt, $source);

            if ($classified['recommended_source'] === 'google_maps') {
                $keyword = trim((string) ($classified['keyword'] ?? $prompt));
                $location = trim((string) ($classified['location'] ?? ''));
                $queryText = trim($keyword.' '.$location);
                if ($queryText === '') {
                    $queryText = $prompt;
                }

                return response()->json([
                    'mode' => 'maps_redirect',
                    'maps_url' => 'https://www.google.com/maps/search/'.rawurlencode($queryText),
                    'keyword' => $keyword,
                    'location' => $location,
                    'target_entity' => 'business',
                    'suggestions' => $suggestionService->suggestionsFor($user),
                ]);
            }

            $keys = $service->resolveKeys();

            $rawResults = $service->searchWeb(
                $classified['search_queries'],
                $keys['search_provider'],
                $keys['search'],
                $keys['search_options'] ?? []
            );

            $enricher = new WebPageEnricher();
            $enrichedResults = $enricher->enrichSearchResults($rawResults, 5);

            $items = $service->extractLeads(
                $prompt,
                $classified['target_entity'],
                $enrichedResults,
                (string) ($keys['ai_key'] ?? '')
            );

            $items = $enricher->enrichMissingContacts($items, 4);
            $items = array_map(function (array $item) use ($prompt): array {
                $itemMeta = is_array($item['meta'] ?? null) ? $item['meta'] : [];
                if (blank($itemMeta['search_keyword'] ?? null) && $prompt !== '') {
                    $itemMeta['search_keyword'] = mb_substr($prompt, 0, 200, 'UTF-8');
                }
                $item['meta'] = $itemMeta;

                return $item;
            }, $items);

            return response()->json([
                'mode' => 'ai_results',
                'target_entity' => $classified['target_entity'],
                'items' => $items,
                'suggestions' => $suggestionService->suggestionsFor($user),
            ]);
        } catch (AiDiscoveryException $e) {
            return response()->json([
                'ok' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Save one or more AI-discovered candidates into a campaign.
     * Deduplicates by place_id (per user) and updates the existing lead.
     */
    public function save(Request $request, LeadPersistenceService $persistence): JsonResponse
    {
        $validated = $request->validate([
            'campaign_id' => ['required', 'integer'],
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.name' => ['required', 'string', 'max:255'],
            'items.*.place_id' => ['required', 'string', 'max:255'],
            'items.*.phone_raw' => ['nullable', 'string', 'max:64'],
            'items.*.source_type' => ['nullable', 'string', 'max:50'],
            'items.*.entity_type' => ['nullable', 'string', 'max:50'],
            'items.*.notes' => ['nullable', 'string', 'max:2000'],
            'items.*.category' => ['nullable', 'string', 'max:255'],
            'items.*.website' => ['nullable', 'string', 'max:512'],
            'items.*.meta' => ['nullable', 'array'],
        ]);

        $user = $request->user();
        $campaign = $user->campaigns()->find($validated['campaign_id']);

        if (! $campaign) {
            abort(403);
        }

        $summary = $persistence->saveCandidates($user, $campaign, $validated['items']);

        return response()->json([
            'ok' => true,
            ...$summary,
        ]);
    }

    /**
     * Prepare a dynamic, contact-oriented Google Search query via Gemini AI
     * (fast 4s timeout + graceful universal fallback when AI is busy/unconfigured).
     */
    public function prepareGoogleQuery(Request $request, DiscoverSuggestionService $suggestionService): JsonResponse
    {
        $validated = $request->validate([
            'prompt' => ['required', 'string', 'max:1000'],
        ]);

        $prompt = trim($validated['prompt']);
        $user = $request->user();
        $suggestionService->recordSearch($user, $prompt, 'google_search');

        $service = new AiDiscoveryService($user);
        $result = $service->composeGoogleSearchQuery($prompt);

        return response()->json([
            'ok' => true,
            ...$result,
            'suggestions' => $suggestionService->suggestionsFor($user),
        ]);
    }
}
