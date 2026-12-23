<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\WaTemplate;
use App\Services\OutreachPitchService;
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
        $user = $request->user();

        $campaigns = $user
            ->campaigns()
            ->with('defaultWaTemplate:id,name,body,is_default')
            ->withCount([
                'leads as total_leads_count',
                'leads as cold_leads_count' => fn (Builder $query) => $query->where('status', 'cold'),
                'leads as warm_leads_count' => fn (Builder $query) => $query->where('status', 'warm'),
                'leads as hot_leads_count' => fn (Builder $query) => $query->where('status', 'hot'),
            ])
            ->latest('id')
            ->get();

        $waTemplates = $user->waTemplates()
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->get(['id', 'name', 'body', 'is_default']);

        if ($waTemplates->isEmpty()) {
            $user->waTemplates()->createMany(WaTemplate::starterDefaults());
            $waTemplates = $user->waTemplates()
                ->orderByDesc('is_default')
                ->orderBy('id')
                ->get(['id', 'name', 'body', 'is_default']);
        }

        return Inertia::render('Campaigns/Index', [
            'campaigns' => $campaigns,
            'waTemplates' => $waTemplates,
            'default_offer_profile' => $user->aiSetting()->value('default_offer_profile') ?? '',
        ]);
    }

    /**
     * Store a newly created campaign from the web UI.
     */
    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'keyword' => ['nullable', 'string', 'max:255'],
            'location' => ['nullable', 'string', 'max:255'],
            'offer_niche' => ['sometimes', 'nullable', 'string', 'max:120'],
            'offer_context' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'default_wa_template_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('wa_templates', 'id')->where('user_id', $user->id),
            ],
            'open_in_dashboard' => ['sometimes', 'boolean'],
        ]);

        $campaign = $user->campaigns()->create([
            'name' => $validated['name'],
            'keyword' => $validated['keyword'] ?? null,
            'location' => $validated['location'] ?? null,
            'offer_niche' => filled($validated['offer_niche'] ?? null) ? trim((string) $validated['offer_niche']) : null,
            'offer_context' => filled($validated['offer_context'] ?? null) ? trim((string) $validated['offer_context']) : null,
            'default_wa_template_id' => $validated['default_wa_template_id'] ?? null,
            'status' => 'active',
        ]);

        if ($request->wantsJson()) {
            return response()->json([
                'campaign' => [
                    'id' => $campaign->id,
                    'name' => $campaign->name,
                    'keyword' => $campaign->keyword,
                    'location' => $campaign->location,
                    'offer_niche' => $campaign->offer_niche,
                    'offer_context' => $campaign->offer_context,
                    'default_wa_template_id' => $campaign->default_wa_template_id,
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
     * Update an existing campaign's status, details, or outreach context.
     */
    public function update(Request $request, Campaign $campaign): RedirectResponse
    {
        $user = $request->user();
        abort_unless($campaign->user_id === $user->id, 403);

        $validated = $request->validate([
            'status' => ['sometimes', 'required', Rule::in(['active', 'paused', 'archived'])],
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'keyword' => ['sometimes', 'nullable', 'string', 'max:255'],
            'location' => ['sometimes', 'nullable', 'string', 'max:255'],
            'offer_niche' => ['sometimes', 'nullable', 'string', 'max:120'],
            'offer_context' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'default_wa_template_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('wa_templates', 'id')->where('user_id', $user->id),
            ],
        ]);

        foreach (['offer_niche', 'offer_context'] as $field) {
            if (array_key_exists($field, $validated)) {
                $val = is_string($validated[$field]) ? trim($validated[$field]) : null;
                $validated[$field] = $val === '' ? null : $val;
            }
        }

        $campaign->update($validated);

        return back();
    }

    /**
     * Generate a reusable WhatsApp template tailored to this database's niche/offer and lock it as default.
     */
    public function generateTemplate(
        Request $request,
        Campaign $campaign,
        OutreachPitchService $pitchService
    ): JsonResponse {
        $user = $request->user();
        abort_unless($campaign->user_id === $user->id, 403);

        $validated = $request->validate([
            'offer_niche' => ['sometimes', 'nullable', 'string', 'max:120'],
            'offer_context' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        $offerNiche = array_key_exists('offer_niche', $validated)
            ? (filled($validated['offer_niche']) ? trim((string) $validated['offer_niche']) : null)
            : $campaign->offer_niche;
        $offerContext = array_key_exists('offer_context', $validated)
            ? (filled($validated['offer_context']) ? trim((string) $validated['offer_context']) : null)
            : $campaign->offer_context;

        $result = $pitchService->generateCampaignTemplate($user, $campaign, $offerNiche, $offerContext);

        $template = $user->waTemplates()->create([
            'name' => $result['name'],
            'body' => $result['body'],
            'is_default' => ! $user->waTemplates()->where('is_default', true)->exists(),
        ]);

        $campaign->update([
            'offer_niche' => $offerNiche,
            'offer_context' => $offerContext,
            'default_wa_template_id' => $template->id,
        ]);

        return response()->json([
            'ok' => true,
            'used_ai' => $result['used_ai'],
            'fallback_reason' => $result['fallback_reason'],
            'template' => $template->only(['id', 'name', 'body', 'is_default']),
            'campaign' => $campaign->only(['id', 'offer_niche', 'offer_context', 'default_wa_template_id']),
        ]);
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
