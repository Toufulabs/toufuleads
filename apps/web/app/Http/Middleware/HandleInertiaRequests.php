<?php

namespace App\Http\Middleware;

use App\Models\Lead;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Middleware;
use Throwable;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                ] : null,
            ],
            'workspace' => function () use ($request, $user) {
                if (! $user) {
                    return null;
                }

                try {
                    return self::sharedWorkspaceProps($request, $user);
                } catch (Throwable) {
                    return null;
                }
            },
            'appUrl' => rtrim($request->getSchemeAndHttpHost(), '/'),
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
            ],
        ];
    }

    /**
     * Resolve and request-memoize the user's workspace counts & campaigns so
     * HandleInertiaRequests and controllers (e.g. DashboardController) never run
     * duplicate campaigns/leads-count queries during the same HTTP request.
     *
     * @return array{
     *     campaigns: \Illuminate\Database\Eloquent\Collection<int, \App\Models\Campaign>,
     *     totalCount: int,
     *     waCount: int,
     *     hotCount: int,
     *     dueCount: int
     * }
     */
    public static function resolveWorkspaceSummaryFor(Request $request, User $user): array
    {
        $cacheKey = '_workspace_summary_'.$user->id;
        $cached = $request->attributes->get($cacheKey);
        if (is_array($cached)) {
            return $cached;
        }

        $dueCutoff = now()->endOfDay()->utc()->format('Y-m-d H:i:s');

        $counts = Lead::query()
            ->where('user_id', $user->id)
            ->selectRaw('COUNT(*) as total_count')
            ->selectRaw('SUM(CASE WHEN phone_wa IS NOT NULL THEN 1 ELSE 0 END) as wa_count')
            ->selectRaw("SUM(CASE WHEN status = 'hot' THEN 1 ELSE 0 END) as hot_count")
            ->selectRaw('SUM(CASE WHEN next_follow_up_at IS NOT NULL AND next_follow_up_at <= ? THEN 1 ELSE 0 END) as due_count', [$dueCutoff])
            ->first();

        $countsByCampaign = Lead::query()
            ->where('user_id', $user->id)
            ->selectRaw('campaign_id, COUNT(*) as aggregate')
            ->groupBy('campaign_id')
            ->pluck('aggregate', 'campaign_id');

        $campaigns = $user->campaigns()
            ->orderBy('name')
            ->get([
                'id',
                'name',
                'keyword',
                'location',
                'offer_niche',
                'offer_context',
                'default_wa_template_id',
                'status',
                'schema',
            ]);

        foreach ($campaigns as $campaign) {
            $campaign->setAttribute('leads_count', (int) ($countsByCampaign[$campaign->id] ?? 0));
        }

        $resolved = [
            'campaigns' => $campaigns,
            'totalCount' => (int) ($counts->total_count ?? 0),
            'waCount' => (int) ($counts->wa_count ?? 0),
            'hotCount' => (int) ($counts->hot_count ?? 0),
            'dueCount' => (int) ($counts->due_count ?? 0),
        ];

        $request->attributes->set($cacheKey, $resolved);

        return $resolved;
    }

    /**
     * @return array{
     *     campaigns: \Illuminate\Support\Collection<int, array<string, mixed>>,
     *     totalCount: int,
     *     waCount: int,
     *     dueCount: int
     * }
     */
    private static function sharedWorkspaceProps(Request $request, User $user): array
    {
        $summary = self::resolveWorkspaceSummaryFor($request, $user);

        return [
            'campaigns' => $summary['campaigns']->map(fn ($campaign) => [
                'id' => $campaign->id,
                'name' => $campaign->name,
                'keyword' => $campaign->keyword,
                'location' => $campaign->location,
                'status' => $campaign->status,
                'leads_count' => (int) ($campaign->leads_count ?? 0),
            ])->values(),
            'totalCount' => $summary['totalCount'],
            'waCount' => $summary['waCount'],
            'dueCount' => $summary['dueCount'],
        ];
    }
}
