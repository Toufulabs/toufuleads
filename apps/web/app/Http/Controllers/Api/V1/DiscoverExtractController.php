<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\AiDiscoveryException;
use App\Http\Controllers\Controller;
use App\Services\AiDiscoveryService;
use App\Services\DiscoverSuggestionService;
use App\Services\LeadPersistenceService;
use App\Services\WebPageEnricher;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DiscoverExtractController extends Controller
{
    /**
     * Receive real Google Search SERP items extracted by the Chrome extension,
     * enrich crawlable pages & contacts, run Gemini extraction, and persist leads.
     */
    public function __invoke(Request $request, LeadPersistenceService $persistence): JsonResponse
    {
        if (function_exists('set_time_limit')) {
            @set_time_limit(90);
        }

        $validated = $request->validate([
            'campaign_id' => ['required', 'integer'],
            'prompt' => ['required', 'string', 'max:1000'],
            'entity_type' => ['nullable', 'string', 'in:auto,business,creator,person,organization'],
            'results' => ['required', 'array', 'min:1', 'max:50'],
            'results.*.title' => ['required', 'string', 'max:400'],
            'results.*.link' => ['required', 'string', 'max:1000'],
            'results.*.snippet' => ['nullable', 'string', 'max:1200'],
        ]);

        $user = $request->user();
        $campaign = $user->campaigns()->find($validated['campaign_id']);

        if (! $campaign) {
            return response()->json([
                'ok' => false,
                'message' => 'Campaign not found.',
            ], 403);
        }

        $prompt = trim($validated['prompt']);
        (new DiscoverSuggestionService())->recordSearch($user, $prompt, 'google_search');
        $entityType = $this->resolveEntityType($validated['entity_type'] ?? 'auto', $prompt);

        $rawResults = array_map(fn (array $row) => [
            'title' => trim((string) $row['title']),
            'link' => trim((string) $row['link']),
            'snippet' => trim((string) ($row['snippet'] ?? '')),
            'query' => $prompt,
        ], $validated['results']);

        try {
            $aiService = new AiDiscoveryService($user);
            $keys = $aiService->resolveKeys();

            if (! $keys['ai_ready']) {
                throw new AiDiscoveryException(
                    'Hubungkan API Key AI (Gemini, OpenAI, Claude, dll.) di Settings terlebih dahulu.'
                );
            }

            $enricher = new WebPageEnricher();
            $enrichedResults = $enricher->enrichSearchResults($rawResults, 5);
            $usedAiFallback = false;

            try {
                $candidates = $aiService->extractLeads(
                    $prompt,
                    $entityType,
                    $enrichedResults,
                    (string) ($keys['ai_key'] ?? '')
                );
            } catch (AiDiscoveryException $aiException) {
                if (! $this->isTransientAiOverload($aiException->getMessage())) {
                    throw $aiException;
                }

                $usedAiFallback = true;
                $candidates = $aiService->extractLeadsDeterministically($entityType, $enrichedResults);
            }

            $candidates = $enricher->enrichMissingContacts($candidates, 4);
            $candidates = array_map(function (array $candidate) use ($prompt): array {
                $candidateMeta = is_array($candidate['meta'] ?? null) ? $candidate['meta'] : [];
                if (blank($candidateMeta['search_keyword'] ?? null) && $prompt !== '') {
                    $candidateMeta['search_keyword'] = mb_substr($prompt, 0, 200, 'UTF-8');
                }
                $candidate['meta'] = $candidateMeta;

                return $candidate;
            }, $candidates);

            $summary = $persistence->saveCandidates($user, $campaign, $candidates);

            return response()->json([
                'ok' => true,
                'entity_type' => $entityType,
                'used_ai_fallback' => $usedAiFallback,
                'extracted_count' => count($candidates),
                'items' => array_slice($candidates, 0, 10),
                ...$summary,
            ]);
        } catch (AiDiscoveryException $e) {
            return response()->json([
                'ok' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    private function isTransientAiOverload(string $message): bool
    {
        return (bool) preg_match('/\b(503|429|500|502|504)\b|high demand|timeout|timed out|kosong/i', $message);
    }

    private function resolveEntityType(?string $requested, string $prompt): string
    {
        if (in_array($requested, ['creator', 'person', 'organization', 'business'], true)) {
            return $requested;
        }

        $lower = strtolower($prompt);

        if (preg_match('/\b(kol|influencer|creator|kreator|vlogger?|youtuber|tiktoker|selebgram|blogger)\b/i', $lower)) {
            return 'creator';
        }

        if (preg_match('/\b(founder|ceo|cto|coo|dosen|lecturer|professor|direktur|manager|b2b|startup)\b/i', $lower)) {
            return 'person';
        }

        if (preg_match('/\b(komunitas|community|asosiasi|organisasi|event|agency|agensi|studio|perusahaan)\b/i', $lower)) {
            return 'organization';
        }

        return 'creator';
    }
}
