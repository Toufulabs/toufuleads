<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\BatchStoreLeadsRequest;
use App\Models\Campaign;
use App\Models\Lead;
use App\Services\PhoneNormalizer;
use App\Services\WebsiteClassifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class LeadBatchController extends Controller
{
    /**
     * Return existing place_ids owned by the authenticated user (and optionally a specific campaign)
     * so the extension can skip duplicates or target existing leads for refresh without wasting scroll limits.
     */
    public function placeIds(Request $request): JsonResponse
    {
        $user = $request->user();
        $campaignId = $request->input('campaign_id');

        $userPlaceIds = Lead::query()
            ->where('user_id', $user->id)
            ->pluck('place_id')
            ->values()
            ->all();

        $campaignPlaceIds = [];
        if ($campaignId !== null && $campaignId !== '' && is_numeric($campaignId)) {
            $campaign = Campaign::query()->findOrFail((int) $campaignId);
            if ($campaign->user_id !== $user->id) {
                abort(403, 'You do not own this campaign.');
            }

            $campaignPlaceIds = Lead::query()
                ->where('user_id', $user->id)
                ->where('campaign_id', $campaign->id)
                ->pluck('place_id')
                ->values()
                ->all();
        }

        return response()->json([
            'user_place_ids' => $userPlaceIds,
            'campaign_place_ids' => $campaignPlaceIds,
        ]);
    }

    /**
     * Batch-ingest scraped leads for a user-owned campaign with per-user place_id deduplication
     * or update-only refresh of previously saved leads.
     */
    public function store(BatchStoreLeadsRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $user = $request->user();

        /** @var Campaign $campaign */
        $campaign = Campaign::query()->findOrFail($validated['campaign_id']);

        if ($campaign->user_id !== $user->id) {
            abort(403, 'You do not own this campaign.');
        }

        $leadsInput = $validated['leads'];
        $received = count($leadsInput);
        $mode = $validated['mode'] ?? 'insert_new';

        if ($mode === 'update_existing_only') {
            $updated = DB::transaction(function () use ($leadsInput, $user, $campaign): int {
                $placeIds = array_values(array_unique(array_column($leadsInput, 'place_id')));

                $existingLeads = Lead::query()
                    ->where('user_id', $user->id)
                    ->where('campaign_id', $campaign->id)
                    ->whereIn('place_id', $placeIds)
                    ->get()
                    ->keyBy('place_id');

                $seenInBatch = [];
                $updatedCount = 0;

                foreach ($leadsInput as $item) {
                    $placeId = $item['place_id'];
                    if (isset($seenInBatch[$placeId]) || ! $existingLeads->has($placeId)) {
                        continue;
                    }
                    $seenInBatch[$placeId] = true;

                    /** @var Lead $lead */
                    $lead = $existingLeads->get($placeId);
                    $updates = [];

                    if (! empty($item['name'])) {
                        $updates['name'] = $item['name'];
                    }
                    if (! empty($item['category'])) {
                        $updates['category'] = $item['category'];
                    }
                    if (! empty($item['address'])) {
                        $updates['address'] = $item['address'];
                    }
                    if (isset($item['phone_raw']) && trim((string) $item['phone_raw']) !== '') {
                        $updates['phone_raw'] = $item['phone_raw'];
                        $updates['phone_wa'] = PhoneNormalizer::normalize($item['phone_raw']);
                    }
                    if (isset($item['website']) && trim((string) $item['website']) !== '') {
                        $updates['website'] = $item['website'];
                        $updates['website_type'] = WebsiteClassifier::classify($item['website']);
                    }
                    if (! empty($item['google_maps_url'])) {
                        $updates['google_maps_url'] = $item['google_maps_url'];
                    }
                    $sanitizedPhoto = self::sanitizePhotoUrl($item['photo_url'] ?? null);
                    if ($sanitizedPhoto !== null) {
                        $updates['photo_url'] = $sanitizedPhoto;
                    }
                    if (array_key_exists('rating', $item) && $item['rating'] !== null) {
                        $updates['rating'] = $item['rating'];
                    }
                    if (isset($item['reviews_count']) && (int) $item['reviews_count'] > 0) {
                        $updates['reviews_count'] = (int) $item['reviews_count'];
                    }
                    if (isset($item['scraped_at'])) {
                        $updates['scraped_at'] = Carbon::parse($item['scraped_at'])->utc();
                    }

                    if ($updates !== []) {
                        $lead->update($updates);
                        $updatedCount++;
                    }
                }

                return $updatedCount;
            });

            return response()->json([
                'campaign_id' => $campaign->id,
                'mode' => 'update_existing_only',
                'summary' => [
                    'received' => $received,
                    'inserted' => 0,
                    'updated' => $updated,
                    'new_skipped' => $received - $updated,
                ],
            ]);
        }

        $inserted = DB::transaction(function () use ($leadsInput, $user, $campaign): int {
            $placeIds = array_values(array_unique(array_column($leadsInput, 'place_id')));

            $existingPlaceIds = Lead::query()
                ->where('user_id', $user->id)
                ->whereIn('place_id', $placeIds)
                ->pluck('place_id')
                ->flip();

            $now = now()->utc()->format('Y-m-d H:i:s');
            $seenInBatch = [];
            $rowsToInsert = [];

            foreach ($leadsInput as $item) {
                $placeId = $item['place_id'];

                if ($existingPlaceIds->has($placeId) || isset($seenInBatch[$placeId])) {
                    continue;
                }

                $seenInBatch[$placeId] = true;
                $phoneRaw = $item['phone_raw'] ?? null;
                $website = $item['website'] ?? null;

                $rowsToInsert[] = [
                    'user_id' => $user->id,
                    'campaign_id' => $campaign->id,
                    'place_id' => $placeId,
                    'name' => $item['name'],
                    'category' => $item['category'] ?? null,
                    'address' => $item['address'] ?? null,
                    'phone_raw' => $phoneRaw,
                    'phone_wa' => PhoneNormalizer::normalize($phoneRaw),
                    'website' => $website,
                    'website_type' => WebsiteClassifier::classify($website),
                    'google_maps_url' => $item['google_maps_url'] ?? null,
                    'photo_url' => self::sanitizePhotoUrl($item['photo_url'] ?? null),
                    'rating' => $item['rating'] ?? null,
                    'reviews_count' => $item['reviews_count'] ?? 0,
                    'status' => 'cold',
                    'notes' => null,
                    'scraped_at' => isset($item['scraped_at'])
                        ? Carbon::parse($item['scraped_at'])->utc()->format('Y-m-d H:i:s')
                        : null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            if ($rowsToInsert === []) {
                return 0;
            }

            return Lead::query()->insertOrIgnore($rowsToInsert);
        });

        return response()->json([
            'campaign_id' => $campaign->id,
            'summary' => [
                'received' => $received,
                'inserted' => $inserted,
                'duplicates_skipped' => $received - $inserted,
            ],
        ]);
    }

    private static function sanitizePhotoUrl(?string $url): ?string
    {
        if ($url === null) {
            return null;
        }

        $trimmed = trim($url);
        if ($trimmed === '' || strlen($trimmed) > 1024) {
            return null;
        }

        $scheme = strtolower((string) parse_url($trimmed, PHP_URL_SCHEME));

        return in_array($scheme, ['http', 'https'], true) ? $trimmed : null;
    }
}
