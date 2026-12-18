<?php

namespace App\Http\Middleware;

use App\Models\Lead;
use Illuminate\Http\Request;
use Inertia\Middleware;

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
            'workspace' => fn () => $user ? $this->buildWorkspaceSummary($user) : null,
            'appUrl' => rtrim($request->getSchemeAndHttpHost(), '/'),
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
            ],
        ];
    }

    /**
     * Build lightweight collection counts for the persistent workspace sidebar.
     *
     * @return array{
     *     campaigns: \Illuminate\Database\Eloquent\Collection<int, \App\Models\Campaign>,
     *     totalCount: int,
     *     waCount: int,
     *     dueCount: int
     * }
     */
    private function buildWorkspaceSummary($user): array
    {
        $dueCutoff = now()->endOfDay()->utc()->format('Y-m-d H:i:s');

        $counts = Lead::query()
            ->where('user_id', $user->id)
            ->selectRaw('COUNT(*) as total_count')
            ->selectRaw('SUM(CASE WHEN phone_wa IS NOT NULL THEN 1 ELSE 0 END) as wa_count')
            ->selectRaw('SUM(CASE WHEN next_follow_up_at IS NOT NULL AND next_follow_up_at <= ? THEN 1 ELSE 0 END) as due_count', [$dueCutoff])
            ->first();

        $campaigns = $user->campaigns()
            ->withCount('leads')
            ->orderBy('name')
            ->get(['id', 'name', 'keyword', 'location', 'status']);

        return [
            'campaigns' => $campaigns,
            'totalCount' => (int) ($counts->total_count ?? 0),
            'waCount' => (int) ($counts->wa_count ?? 0),
            'dueCount' => (int) ($counts->due_count ?? 0),
        ];
    }
}
