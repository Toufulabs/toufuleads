<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\BatchStoreLeadsRequest;
use App\Models\Campaign;
use App\Models\Lead;
use App\Services\PhoneNormalizer;
use App\Services\WebsiteClassifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class LeadBatchController extends Controller
{
    /**
     * Batch-ingest scraped leads for a user-owned campaign with per-user place_id deduplication.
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
}
