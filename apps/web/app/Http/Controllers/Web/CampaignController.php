<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class CampaignController extends Controller
{
    /**
     * Display the Campaigns management page.
     */
    public function index(Request $request): Response
    {
        $campaigns = $request->user()
            ->campaigns()
            ->withCount([
                'leads as total_leads_count',
                'leads as cold_leads_count' => fn (Builder $query) => $query->where('status', 'cold'),
                'leads as warm_leads_count' => fn (Builder $query) => $query->where('status', 'warm'),
                'leads as hot_leads_count' => fn (Builder $query) => $query->where('status', 'hot'),
            ])
            ->latest('id')
            ->get();

        return Inertia::render('Campaigns/Index', [
            'campaigns' => $campaigns,
        ]);
    }

    /**
     * Store a newly created campaign from the web UI.
     */
    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'keyword' => ['nullable', 'string', 'max:255'],
            'location' => ['nullable', 'string', 'max:255'],
            'open_in_dashboard' => ['sometimes', 'boolean'],
        ]);

        $campaign = $request->user()->campaigns()->create([
            'name' => $validated['name'],
            'keyword' => $validated['keyword'] ?? null,
            'location' => $validated['location'] ?? null,
            'status' => 'active',
        ]);

        if ($request->wantsJson()) {
            return response()->json([
                'campaign' => [
                    'id' => $campaign->id,
                    'name' => $campaign->name,
                    'keyword' => $campaign->keyword,
                    'location' => $campaign->location,
                    'status' => $campaign->status,
                ],
                'redirect_url' => ! empty($validated['open_in_dashboard'])
                    ? route('dashboard', ['campaign_id' => $campaign->id])
                    : null,
            ], 201);
        }

        if (! empty($validated['open_in_dashboard'])) {
            return redirect()->route('dashboard', ['campaign_id' => $campaign->id]);
        }

        return back();
    }

    /**
     * Update an existing campaign's status or details.
     */
    public function update(Request $request, Campaign $campaign): RedirectResponse
    {
        abort_unless($campaign->user_id === $request->user()->id, 403);

        $validated = $request->validate([
            'status' => ['sometimes', 'required', Rule::in(['active', 'paused', 'archived'])],
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'keyword' => ['sometimes', 'nullable', 'string', 'max:255'],
            'location' => ['sometimes', 'nullable', 'string', 'max:255'],
        ]);

        $campaign->update($validated);

        return back();
    }

    /**
     * Delete a campaign and its leads owned by the authenticated user.
     */
    public function destroy(Request $request, Campaign $campaign): RedirectResponse
    {
        abort_unless($campaign->user_id === $request->user()->id, 403);

        $campaign->delete();

        return back();
    }
}
