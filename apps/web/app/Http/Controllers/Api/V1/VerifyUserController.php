<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VerifyUserController extends Controller
{
    /**
     * Verify the Sanctum bearer token and return the authenticated user and active campaigns.
     */
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();

        $campaigns = $user->campaigns()
            ->withCount('leads')
            ->latest('id')
            ->get()
            ->map(fn (Campaign $campaign): array => [
                'id' => $campaign->id,
                'name' => $campaign->name,
                'keyword' => $campaign->keyword,
                'location' => $campaign->location,
                'status' => $campaign->status,
                'leads_count' => $campaign->leads_count,
            ]);

        return response()->json([
            'authenticated' => true,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
            'campaigns' => $campaigns,
        ]);
    }
}
