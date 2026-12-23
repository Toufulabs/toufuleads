<?php

namespace App\Services;

use App\Models\Lead;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

class LeadFilterQuery
{
    /**
     * Extract normalized filter parameters from the incoming HTTP request.
     *
     * @return array{
     *     search: string,
     *     campaign_id: string,
     *     campaign_ids: array<int, int>,
     *     status: string,
     *     wa_only: bool,
     *     wa_filter: string,
     *     no_website: bool,
     *     website_filter: string,
     *     follow_up: bool,
     *     sort: string
     * }
     */
    public static function filtersFromRequest(Request $request): array
    {
        $status = (string) $request->string('status', 'all');
        $campaignId = $request->input('campaign_id', '');
        $campaignIds = self::parseIdList($request->input('campaign_ids', []));
        $waFilter = (string) $request->string('wa_filter', '');
        $waOnly = $request->boolean('wa_only');

        if (! in_array($waFilter, ['ready', 'missing', 'all'], true)) {
            $waFilter = $waOnly ? 'ready' : 'all';
        }

        $websiteFilter = (string) $request->string('website_filter', '');
        $noWebsite = $request->boolean('no_website');

        if (! in_array($websiteFilter, ['real', 'social', 'none', 'no_real', 'all'], true)) {
            $websiteFilter = $noWebsite ? 'no_real' : 'all';
        }

        $sort = (string) $request->string('sort', 'newest');
        if (! in_array($sort, ['newest', 'rating', 'reviews', 'follow_up'], true)) {
            $sort = 'newest';
        }

        return [
            'search' => (string) $request->string('search', ''),
            'campaign_id' => $campaignId !== '' && is_numeric($campaignId) ? (string) $campaignId : '',
            'campaign_ids' => $campaignIds,
            'status' => in_array($status, ['cold', 'warm', 'hot'], true) ? $status : 'all',
            'wa_only' => $waFilter === 'ready',
            'wa_filter' => $waFilter,
            'no_website' => $websiteFilter === 'no_real' || $websiteFilter === 'none',
            'website_filter' => $websiteFilter,
            'follow_up' => $request->boolean('follow_up'),
            'sort' => $sort,
        ];
    }

    /**
     * Parse single or array campaign IDs into unique positive integers.
     *
     * @return array<int, int>
     */
    private static function parseIdList(mixed $raw): array
    {
        if (is_string($raw)) {
            $raw = $raw === '' ? [] : explode(',', $raw);
        }

        if (! is_array($raw)) {
            return [];
        }

        $ids = [];
        foreach ($raw as $value) {
            if (is_numeric($value) && (int) $value > 0) {
                $ids[] = (int) $value;
            }
        }

        return array_values(array_unique($ids));
    }

    /**
     * Build a filtered Lead query scoped to the given user.
     *
     * @param  array{
     *     search?: ?string,
     *     campaign_id?: mixed,
     *     campaign_ids?: array<int, int>,
     *     status?: ?string,
     *     wa_only?: mixed,
     *     wa_filter?: ?string,
     *     no_website?: mixed,
     *     website_filter?: ?string,
     *     follow_up?: mixed,
     *     sort?: ?string
     * }  $filters
     */
    public static function forUser(User $user, array $filters): Builder
    {
        $query = Lead::query()->where('user_id', $user->id);

        $search = isset($filters['search']) ? trim((string) $filters['search']) : '';
        if ($search !== '') {
            if (preg_match('/^\+?\d[\d\s\-]{3,}$/', $search)) {
                $digits = (string) preg_replace('/\D+/', '', $search);
                $prefix = str_starts_with($digits, '08') ? '62'.substr($digits, 1) : $digits;
                $like = '%'.$search.'%';
                $digitsLike = '%'.$digits.'%';

                $query->where(function (Builder $sub) use ($like, $digitsLike, $prefix): void {
                    $sub->where('phone_wa', 'like', $prefix.'%')
                        ->orWhere('phone_wa', 'like', $digitsLike)
                        ->orWhere('phone_raw', 'like', $like);
                });
            } else {
                $like = '%'.$search.'%';
                $query->where(function (Builder $sub) use ($like): void {
                    $sub->where('name', 'like', $like)
                        ->orWhere('category', 'like', $like)
                        ->orWhere('address', 'like', $like)
                        ->orWhere('phone_raw', 'like', $like)
                        ->orWhere('phone_wa', 'like', $like);
                });
            }
        }

        $campaignIds = $filters['campaign_ids'] ?? [];
        $campaignId = $filters['campaign_id'] ?? null;
        if (is_array($campaignIds) && $campaignIds !== []) {
            $query->whereIn('campaign_id', $campaignIds);
        } elseif ($campaignId !== null && $campaignId !== '' && is_numeric($campaignId)) {
            $query->where('campaign_id', (int) $campaignId);
        }

        $status = $filters['status'] ?? null;
        if (in_array($status, ['cold', 'warm', 'hot'], true)) {
            $query->where('status', $status);
        }

        $waFilter = $filters['wa_filter'] ?? null;
        if (! in_array($waFilter, ['ready', 'missing', 'all'], true)) {
            $waFilter = filter_var($filters['wa_only'] ?? false, FILTER_VALIDATE_BOOLEAN) ? 'ready' : 'all';
        }

        if ($waFilter === 'ready') {
            $query->whereNotNull('phone_wa');
        } elseif ($waFilter === 'missing') {
            $query->whereNull('phone_wa');
        }

        $websiteFilter = $filters['website_filter'] ?? null;
        if (! in_array($websiteFilter, ['real', 'social', 'none', 'no_real', 'all'], true)) {
            $websiteFilter = filter_var($filters['no_website'] ?? false, FILTER_VALIDATE_BOOLEAN) ? 'no_real' : 'all';
        }

        if ($websiteFilter === 'no_real') {
            $query->whereIn('website_type', [
                WebsiteClassifier::TYPE_NONE,
                WebsiteClassifier::TYPE_SOCIAL,
            ]);
        } elseif (in_array($websiteFilter, [WebsiteClassifier::TYPE_REAL, WebsiteClassifier::TYPE_SOCIAL, WebsiteClassifier::TYPE_NONE], true)) {
            $query->where('website_type', $websiteFilter);
        }

        $followUpOnly = filter_var($filters['follow_up'] ?? false, FILTER_VALIDATE_BOOLEAN);
        if ($followUpOnly) {
            $query->whereNotNull('next_follow_up_at')
                ->where('next_follow_up_at', '<=', now()->endOfDay());
        }

        return $query;
    }

    /**
     * Apply the requested sort ordering to a Lead query.
     */
    public static function applySort(Builder $query, string $sort): Builder
    {
        return match ($sort) {
            'rating' => $query->orderByRaw('rating IS NULL ASC, rating DESC, reviews_count DESC, id DESC'),
            'reviews' => $query->orderByRaw('reviews_count IS NULL ASC, reviews_count DESC, rating DESC, id DESC'),
            'follow_up' => $query->orderByRaw('next_follow_up_at IS NULL ASC, next_follow_up_at ASC, id DESC'),
            default => $query->latest('id'),
        };
    }
}
