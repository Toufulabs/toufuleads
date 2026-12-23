<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Http\Middleware\HandleInertiaRequests;
use App\Models\Lead;
use App\Models\WaTemplate;
use App\Services\LeadFilterQuery;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    /**
     * Display the Leads workspace.
     */
    public function index(Request $request): Response
    {
        $user = $request->user();
        $filters = LeadFilterQuery::filtersFromRequest($request);
        $rawView = $request->string('view', 'list')->toString();
        $view = in_array($rawView, ['pipeline', 'queue'], true) ? $rawView : 'list';

        $leadsQuery = LeadFilterQuery::applySort(
            LeadFilterQuery::forUser($user, $filters)
                ->with('campaign:id,name,keyword,location,offer_niche,offer_context,default_wa_template_id'),
            $filters['sort'],
        );

        $leads = $leadsQuery
            ->paginate(25)
            ->withQueryString();

        $pipelineLeads = [];
        if ($view === 'pipeline') {
            $pipelineQuery = LeadFilterQuery::forUser($user, [...$filters, 'status' => 'all'])
                ->with('campaign:id,name,keyword,location,offer_niche,offer_context,default_wa_template_id');

            if ($filters['sort'] === 'newest') {
                $pipelineQuery->orderByRaw('pipeline_position IS NULL ASC, pipeline_position ASC, id DESC');
            } else {
                LeadFilterQuery::applySort($pipelineQuery, $filters['sort']);
            }

            $pipelineLeads = $pipelineQuery->limit(120)->get();
        }

        $queueLeads = $view === 'queue'
            ? LeadFilterQuery::applySort(
                LeadFilterQuery::forUser($user, [...$filters, 'wa_filter' => 'ready'])
                    ->with('campaign:id,name,keyword,location,offer_niche,offer_context,default_wa_template_id'),
                $filters['sort'],
            )->limit(80)->get()
            : [];

        $summary = HandleInertiaRequests::resolveWorkspaceSummaryFor($request, $user);

        if ($filters['campaign_id'] !== '') {
            $dueCutoff = now()->endOfDay()->utc()->format('Y-m-d H:i:s');
            $statsRow = Lead::query()
                ->where('user_id', $user->id)
                ->where('campaign_id', (int) $filters['campaign_id'])
                ->selectRaw('COUNT(*) as total_count')
                ->selectRaw('SUM(CASE WHEN phone_wa IS NOT NULL THEN 1 ELSE 0 END) as wa_count')
                ->selectRaw("SUM(CASE WHEN status = 'hot' THEN 1 ELSE 0 END) as hot_count")
                ->selectRaw('SUM(CASE WHEN next_follow_up_at IS NOT NULL AND next_follow_up_at <= ? THEN 1 ELSE 0 END) as due_count', [$dueCutoff])
                ->first();

            $stats = [
                'total' => (int) ($statsRow->total_count ?? 0),
                'wa' => (int) ($statsRow->wa_count ?? 0),
                'hot' => (int) ($statsRow->hot_count ?? 0),
                'due' => (int) ($statsRow->due_count ?? 0),
            ];
        } else {
            $stats = [
                'total' => $summary['totalCount'],
                'wa' => $summary['waCount'],
                'hot' => $summary['hotCount'],
                'due' => $summary['dueCount'],
            ];
        }

        $campaigns = $summary['campaigns']->map(fn ($campaign) => [
            'id' => $campaign->id,
            'name' => $campaign->name,
            'keyword' => $campaign->keyword,
            'location' => $campaign->location,
            'offer_niche' => $campaign->offer_niche,
            'offer_context' => $campaign->offer_context,
            'default_wa_template_id' => $campaign->default_wa_template_id,
            'status' => $campaign->status,
            'schema' => $campaign->resolvedSchema(),
        ])->values();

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

        return Inertia::render('Dashboard', [
            'leads' => $leads,
            'pipelineLeads' => $pipelineLeads,
            'queueLeads' => $queueLeads,
            'campaigns' => $campaigns,
            'waTemplates' => $waTemplates,
            'filters' => [
                ...$filters,
                'view' => $view,
            ],
            'stats' => $stats,
            'default_offer_profile' => $user->aiSetting()->value('default_offer_profile') ?? '',
        ]);
    }
}
