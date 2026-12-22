<?php

namespace App\Http\Controllers\Web;

use App\Exceptions\AiDiscoveryException;
use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\Lead;
use App\Services\AiDiscoveryService;
use App\Services\PhoneNormalizer;
use App\Services\WebPageEnricher;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class DiscoverController extends Controller
{
    /**
     * Display the AI Discovery Hub page.
     */
    public function index(Request $request): Response
    {
        $user = $request->user();

        $campaigns = $user->campaigns()
            ->withCount('leads')
            ->orderByDesc('updated_at')
            ->limit(8)
            ->get(['id', 'name', 'keyword', 'location', 'mode', 'status']);

        return Inertia::render('Discover/Index', [
            'campaigns' => $campaigns,
        ]);
    }

    /**
     * Run AI discovery: classify the prompt, redirect to Maps when local,
     * or search the web and extract candidate leads via Gemini.
     */
    public function search(Request $request): JsonResponse
    {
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
                ]);
            }

            $keys = $service->resolveKeys();

            $rawResults = $service->searchWeb(
                $classified['search_queries'],
                $keys['search_provider'],
                $keys['search']
            );

            $enricher = new WebPageEnricher();
            $enrichedResults = $enricher->enrichSearchResults($rawResults, 8);

            $items = $service->extractLeads(
                $prompt,
                $classified['target_entity'],
                $enrichedResults,
                (string) ($keys['gemini'] ?? '')
            );

            $items = $enricher->enrichMissingContacts($items, 6);

            return response()->json([
                'mode' => 'ai_results',
                'target_entity' => $classified['target_entity'],
                'items' => $items,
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
    public function save(Request $request): JsonResponse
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

        $allowedSources = [
            Lead::SOURCE_GOOGLE_MAPS,
            Lead::SOURCE_AI_WEB_SEARCH,
            Lead::SOURCE_MANUAL,
        ];
        $allowedEntities = [
            Lead::ENTITY_BUSINESS,
            Lead::ENTITY_CREATOR,
            Lead::ENTITY_ORGANIZATION,
            'person',
        ];

        $saved = [];

        DB::transaction(function () use ($validated, $user, $campaign, $allowedSources, $allowedEntities, &$saved): void {
            foreach ($validated['items'] as $item) {
                $placeId = trim((string) $item['place_id']);
                $sourceType = in_array($item['source_type'] ?? null, $allowedSources, true)
                    ? $item['source_type']
                    : Lead::SOURCE_AI_WEB_SEARCH;
                $entityType = in_array($item['entity_type'] ?? null, $allowedEntities, true)
                    ? $item['entity_type']
                    : Lead::ENTITY_BUSINESS;

                $meta = is_array($item['meta'] ?? null) ? $item['meta'] : [];
                $phoneRaw = $item['phone_raw'] ?? null;
                $category = $item['category']
                    ?? ($meta['niche'] ?? $meta['role_or_type'] ?? null);
                $rawWebsite = $item['website']
                    ?? ($meta['contact_url'] ?? $meta['source_url'] ?? null);
                $website = is_string($rawWebsite) && trim($rawWebsite) !== ''
                    ? mb_substr(trim($rawWebsite), 0, 512)
                    : null;

                Lead::updateOrCreate(
                    [
                        'user_id' => $user->id,
                        'place_id' => $placeId,
                    ],
                    [
                        'campaign_id' => $campaign->id,
                        'source_type' => $sourceType,
                        'entity_type' => $entityType,
                        'name' => trim((string) $item['name']),
                        'category' => $category,
                        'phone_raw' => $phoneRaw,
                        'phone_wa' => PhoneNormalizer::normalize($phoneRaw),
                        'website' => $website,
                        'notes' => $item['notes'] ?? null,
                        'meta' => $meta,
                        'scraped_at' => now(),
                    ]
                );

                $saved[] = $placeId;
            }

            if ($campaign->getRawOriginal('schema') === null) {
                $campaign->forceFill([
                    'schema' => $this->buildCampaignSchema($validated['items']),
                ])->save();
            }
        });

        return response()->json([
            'ok' => true,
            'saved' => array_values(array_unique($saved)),
            'count' => count(array_unique($saved)),
            'campaign_id' => $campaign->id,
            'campaign_leads_count' => $campaign->leads()->count(),
            'campaign_schema' => $campaign->fresh()->resolvedSchema(),
        ]);
    }

    /**
     * Build a campaign display schema from the most relevant meta fields
     * present in the saved candidates (max 4 columns).
     *
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array{key: string, label: string, type: string}>
     */
    private function buildCampaignSchema(array $items): array
    {
        $catalog = [
            'platform' => ['label' => 'Platform', 'type' => 'badge'],
            'handle' => ['label' => 'Handle', 'type' => 'text'],
            'followers_est' => ['label' => 'Followers', 'type' => 'text'],
            'niche' => ['label' => 'Niche', 'type' => 'badge'],
            'ai_score' => ['label' => 'AI Score', 'type' => 'number'],
            'role_or_type' => ['label' => 'Role', 'type' => 'badge'],
            'company_or_org' => ['label' => 'Organization', 'type' => 'text'],
            'email' => ['label' => 'Email', 'type' => 'text'],
            'contact_url' => ['label' => 'Contact Link', 'type' => 'url'],
            'source_url' => ['label' => 'Source', 'type' => 'url'],
        ];

        $entityTypes = collect($items)
            ->pluck('entity_type')
            ->filter(fn ($type) => is_string($type) && $type !== '')
            ->unique()
            ->values()
            ->all();

        $priorityFields = [];

        foreach ($entityTypes as $entityType) {
            $priorityFields = array_merge($priorityFields, match ($entityType) {
                Lead::ENTITY_CREATOR => ['platform', 'handle', 'followers_est', 'niche', 'email', 'source_url', 'ai_score'],
                'person' => ['role_or_type', 'company_or_org', 'email', 'source_url', 'platform', 'ai_score'],
                Lead::ENTITY_ORGANIZATION => ['role_or_type', 'company_or_org', 'email', 'source_url', 'platform', 'ai_score'],
                default => ['platform', 'handle', 'niche', 'followers_est', 'email', 'source_url', 'ai_score'],
            });
        }

        $priorityFields = array_values(array_unique(array_merge(
            $priorityFields,
            ['platform', 'handle', 'niche', 'followers_est', 'role_or_type', 'company_or_org', 'email', 'contact_url', 'source_url', 'ai_score']
        )));

        $metas = collect($items)->map(
            fn ($item) => is_array($item['meta'] ?? null) ? $item['meta'] : []
        );

        $schema = [];

        foreach ($priorityFields as $key) {
            if (! isset($catalog[$key])) {
                continue;
            }

            $hasValue = $metas->contains(function (array $meta) use ($key): bool {
                $value = $meta[$key] ?? null;

                return $value !== null
                    && $value !== ''
                    && ! (is_string($value) && in_array(strtolower(trim($value)), ['null', 'undefined', 'tidak diketahui', 'unknown'], true));
            });

            if (! $hasValue) {
                continue;
            }

            $schema[] = [
                'key' => $key,
                'label' => $catalog[$key]['label'],
                'type' => $catalog[$key]['type'],
            ];

            if (count($schema) >= 4) {
                break;
            }
        }

        return $schema !== [] ? $schema : Campaign::DEFAULT_SCHEMA;
    }
}
