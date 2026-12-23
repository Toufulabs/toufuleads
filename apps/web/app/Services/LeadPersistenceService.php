<?php

namespace App\Services;

use App\Models\Campaign;
use App\Models\Lead;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class LeadPersistenceService
{
    /**
     * Save or update AI/SERP-discovered candidates in a campaign and
     * auto-resolve the dynamic display schema when none is set yet.
     *
     * @param  array<int, array<string, mixed>>  $items
     * @return array{saved: array<int, string>, count: int, campaign_id: int, campaign_leads_count: int, campaign_schema: array<int, array<string, string>>}
     */
    public function saveCandidates(User $user, Campaign $campaign, array $items): array
    {
        if ($items === []) {
            return [
                'saved' => [],
                'count' => 0,
                'campaign_id' => $campaign->id,
                'campaign_leads_count' => $campaign->leads()->count(),
                'campaign_schema' => $campaign->resolvedSchema(),
            ];
        }

        $allowedSources = [
            Lead::SOURCE_GOOGLE_MAPS,
            Lead::SOURCE_AI_WEB_SEARCH,
            Lead::SOURCE_MANUAL,
        ];
        $allowedEntities = [
            Lead::ENTITY_BUSINESS,
            Lead::ENTITY_CREATOR,
            Lead::ENTITY_ORGANIZATION,
            'person',
        ];

        $saved = [];
        $wasEmpty = $campaign->leads()->count() === 0;
        $now = now()->utc()->format('Y-m-d H:i:s');
        $upsertByPlaceId = [];

        foreach ($items as $item) {
            $placeId = mb_substr(trim((string) ($item['place_id'] ?? '')), 0, 255);
            if ($placeId === '') {
                continue;
            }

            $sourceType = in_array($item['source_type'] ?? null, $allowedSources, true)
                ? $item['source_type']
                : Lead::SOURCE_AI_WEB_SEARCH;
            $entityType = in_array($item['entity_type'] ?? null, $allowedEntities, true)
                ? $item['entity_type']
                : Lead::ENTITY_BUSINESS;

            $meta = is_array($item['meta'] ?? null) ? $item['meta'] : [];
            $rawPhone = $item['phone_raw'] ?? null;
            $phoneRaw = (is_string($rawPhone) || is_numeric($rawPhone)) && trim((string) $rawPhone) !== ''
                ? mb_substr(trim((string) $rawPhone), 0, 64)
                : null;
            $rawCategory = $item['category']
                ?? ($meta['niche'] ?? $meta['role_or_type'] ?? null);
            $category = (is_string($rawCategory) || is_numeric($rawCategory)) && trim((string) $rawCategory) !== ''
                ? mb_substr(trim((string) $rawCategory), 0, 255)
                : null;
            $rawWebsite = $item['website']
                ?? ($meta['contact_url'] ?? $meta['source_url'] ?? null);
            $website = is_string($rawWebsite) && trim($rawWebsite) !== ''
                ? mb_substr(trim($rawWebsite), 0, 512)
                : null;
            $rawName = $item['name'] ?? '';
            $name = mb_substr(trim((is_string($rawName) || is_numeric($rawName)) ? (string) $rawName : ''), 0, 255);
            if ($name === '') {
                $name = 'Unknown Lead';
            }
            $rawNotes = $item['notes'] ?? null;
            $notes = (is_string($rawNotes) || is_numeric($rawNotes)) && trim((string) $rawNotes) !== ''
                ? mb_substr(trim((string) $rawNotes), 0, 5000)
                : null;

            $upsertByPlaceId[$placeId] = [
                'user_id' => $user->id,
                'campaign_id' => $campaign->id,
                'place_id' => $placeId,
                'source_type' => $sourceType,
                'entity_type' => $entityType,
                'name' => $name,
                'category' => $category,
                'phone_raw' => $phoneRaw,
                'phone_wa' => PhoneNormalizer::normalize($phoneRaw),
                'website' => $website,
                'website_type' => WebsiteClassifier::classify($website),
                'notes' => $notes,
                'meta' => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}',
                'scraped_at' => $now,
                'created_at' => $now,
                'updated_at' => $now,
            ];

            $saved[] = $placeId;
        }

        DB::transaction(function () use ($upsertByPlaceId, $items, $campaign, $wasEmpty, $saved): void {
            if ($upsertByPlaceId !== []) {
                Lead::query()->upsert(
                    array_values($upsertByPlaceId),
                    ['user_id', 'place_id'],
                    [
                        'campaign_id',
                        'source_type',
                        'entity_type',
                        'name',
                        'category',
                        'phone_raw',
                        'phone_wa',
                        'website',
                        'website_type',
                        'notes',
                        'meta',
                        'scraped_at',
                        'updated_at',
                    ]
                );
            }

            if (($campaign->getRawOriginal('schema') === null || $wasEmpty) && $saved !== []) {
                $campaign->forceFill([
                    'schema' => $this->buildCampaignSchema($items),
                ])->save();
            }
        });

        $uniqueSaved = array_values(array_unique($saved));

        return [
            'saved' => $uniqueSaved,
            'count' => count($uniqueSaved),
            'campaign_id' => $campaign->id,
            'campaign_leads_count' => $campaign->leads()->count(),
            'campaign_schema' => $campaign->fresh()->resolvedSchema(),
        ];
    }

    /**
     * Build a campaign display schema from the most relevant meta fields
     * present in the saved candidates (max 4 columns).
     *
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array{key: string, label: string, type: string}>
     */
    public function buildCampaignSchema(array $items): array
    {
        $catalog = [
            'platform' => ['label' => 'Platform', 'type' => 'badge'],
            'handle' => ['label' => 'Handle', 'type' => 'text'],
            'followers_est' => ['label' => 'Followers', 'type' => 'text'],
            'niche' => ['label' => 'Niche', 'type' => 'badge'],
            'ai_score' => ['label' => 'AI Score', 'type' => 'number'],
            'role_or_type' => ['label' => 'Role', 'type' => 'badge'],
            'email' => ['label' => 'Email', 'type' => 'text'],
            'contact_url' => ['label' => 'Contact Link', 'type' => 'url'],
            'source_url' => ['label' => 'Source', 'type' => 'url'],
        ];

        $entityTypes = collect($items)
            ->pluck('entity_type')
            ->filter(fn ($type) => is_string($type) && $type !== '')
            ->unique()
            ->values()
            ->all();

        $priorityFields = [];

        foreach ($entityTypes as $entityType) {
            $priorityFields = array_merge($priorityFields, match ($entityType) {
                Lead::ENTITY_CREATOR => ['platform', 'handle', 'followers_est', 'niche', 'email', 'source_url', 'ai_score'],
                'person' => ['role_or_type', 'email', 'source_url', 'platform', 'ai_score'],
                Lead::ENTITY_ORGANIZATION => ['role_or_type', 'email', 'source_url', 'platform', 'ai_score'],
                default => ['platform', 'handle', 'niche', 'followers_est', 'email', 'source_url', 'ai_score'],
            });
        }

        $priorityFields = array_values(array_unique(array_merge(
            $priorityFields,
            ['platform', 'handle', 'niche', 'followers_est', 'role_or_type', 'email', 'contact_url', 'source_url', 'ai_score']
        )));

        $metas = collect($items)->map(
            fn ($item) => is_array($item['meta'] ?? null) ? $item['meta'] : []
        );

        $schema = [];

        foreach ($priorityFields as $key) {
            if (! isset($catalog[$key])) {
                continue;
            }

            $hasValue = $metas->contains(function (array $meta) use ($key): bool {
                $value = $meta[$key] ?? null;

                return $value !== null
                    && $value !== ''
                    && ! (is_string($value) && in_array(strtolower(trim($value)), ['null', 'undefined', 'tidak diketahui', 'unknown'], true));
            });

            if (! $hasValue) {
                continue;
            }

            $schema[] = [
                'key' => $key,
                'label' => $catalog[$key]['label'],
                'type' => $catalog[$key]['type'],
            ];

            if (count($schema) >= 4) {
                break;
            }
        }

        return $schema !== [] ? $schema : Campaign::DEFAULT_SCHEMA;
    }
}
