<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\StoreCampaignRequest;
use Illuminate\Http\JsonResponse;

class CampaignController extends Controller
{
    /**
     * Store a newly created campaign for the authenticated user.
     */
    public function store(StoreCampaignRequest $request): JsonResponse
    {
        $campaign = $request->user()->campaigns()->create([
            ...$request->validated(),
            'status' => 'active',
        ]);

        return response()->json([
            'data' => [
                'id' => $campaign->id,
                'name' => $campaign->name,
                'keyword' => $campaign->keyword,
                'location' => $campaign->location,
                'status' => $campaign->status,
                'created_at' => $campaign->created_at?->toISOString(),
            ],
        ], 201);
    }
}
