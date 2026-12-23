<?php

namespace App\Services;

use App\Models\Lead;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

class DiscoverSuggestionService
{
    private const CACHE_PREFIX = 'discover_history:';
    private const MAX_HISTORY = 12;

    /**
     * Record a user's discovery query in their 30-day rolling search history cache.
     */
    public function recordSearch(User $user, string $query, string $source = 'auto'): void
    {
        $clean = trim((string) preg_replace('/\s+/', ' ', $query));
        if ($clean === '' || mb_strlen($clean, 'UTF-8') < 2) {
            return;
        }

        $allowedSources = ['auto', 'google_search', 'google_maps', 'web_social'];
        $normalizedSource = in_array($source, $allowedSources, true) ? $source : 'auto';

        $cacheKey = self::CACHE_PREFIX.$user->id;
        $history = Cache::get($cacheKey, []);
        if (! is_array($history)) {
            $history = [];
        }

        $filtered = array_values(array_filter(
            $history,
            fn ($item): bool => is_array($item)
                && ! empty($item['query'])
                && strcasecmp((string) $item['query'], $clean) !== 0
        ));

        array_unshift($filtered, [
            'query' => mb_substr($clean, 0, 160, 'UTF-8'),
            'source' => $normalizedSource,
            'ts' => now()->timestamp,
        ]);

        Cache::put($cacheKey, array_slice($filtered, 0, self::MAX_HISTORY), now()->addDays(30));
    }

    /**
     * Build 4 dynamic Discover suggestion chips rooted in the user's historical memory
     * (recent searches, saved campaign keywords, and recent lead search keywords).
     *
     * @param  Collection<int, mixed>|null  $campaigns
     * @return list<array{label: string, query: string, source: string}>
     */
    public function suggestionsFor(User $user, ?Collection $campaigns = null): array
    {
        $seeds = $this->collectHistorySeeds($user, $campaigns);

        $suggestions = [];
        $seenQueries = [];
        $seenLabels = [];

        $addSuggestion = function (string $label, string $query, string $source) use (&$suggestions, &$seenQueries, &$seenLabels): void {
            if (count($suggestions) >= 4) {
                return;
            }

            $qKey = strtolower(trim($query));
            $lKey = strtolower(trim($label));
            if ($qKey === '' || $lKey === '' || isset($seenQueries[$qKey]) || isset($seenLabels[$lKey])) {
                return;
            }

            $seenQueries[$qKey] = true;
            $seenLabels[$lKey] = true;

            $suggestions[] = [
                'label' => $label,
                'query' => $query,
                'source' => $source,
            ];
        };

        foreach ($seeds as $seed) {
            foreach ($this->relatedSuggestionsForSeed($seed['query'], $seed['source']) as $candidate) {
                $addSuggestion($candidate['label'], $candidate['query'], $candidate['source']);
                if (count($suggestions) >= 4) {
                    break 2;
                }
            }
        }

        // Fill remaining slots (e.g. for brand-new accounts) with balanced defaults
        foreach ($this->defaultSuggestions() as $fallback) {
            $addSuggestion($fallback['label'], $fallback['query'], $fallback['source']);
            if (count($suggestions) >= 4) {
                break;
            }
        }

        return $suggestions;
    }

    /**
     * @param  Collection<int, mixed>|null  $campaigns
     * @return list<array{query: string, source: string}>
     */
    private function collectHistorySeeds(User $user, ?Collection $campaigns): array
    {
        $seeds = [];
        $seen = [];

        $pushSeed = function (string $rawQuery, string $source) use (&$seeds, &$seen): void {
            $clean = trim((string) preg_replace('/\s+/', ' ', $rawQuery));
            if ($clean === '' || mb_strlen($clean, 'UTF-8') < 3) {
                return;
            }
            $key = strtolower($clean);
            if (isset($seen[$key])) {
                return;
            }
            $seen[$key] = true;
            $seeds[] = ['query' => $clean, 'source' => $source];
        };

        $cached = Cache::get(self::CACHE_PREFIX.$user->id, []);
        if (is_array($cached)) {
            foreach ($cached as $item) {
                if (is_array($item) && ! empty($item['query'])) {
                    $pushSeed((string) $item['query'], (string) ($item['source'] ?? 'auto'));
                }
            }
        }

        if ($campaigns !== null) {
            foreach ($campaigns as $campaign) {
                $kw = trim((string) ($campaign->keyword ?? ''));
                $loc = trim((string) ($campaign->location ?? ''));
                $combined = trim($kw.' '.$loc);
                if ($combined !== '') {
                    $source = ($campaign->mode ?? '') === Lead::SOURCE_GOOGLE_MAPS ? 'google_maps' : 'google_search';
                    $pushSeed($combined, $source);
                }
            }
        }

        if (count($seeds) < 4) {
            $recentLeads = Lead::query()
                ->where('user_id', $user->id)
                ->latest('id')
                ->limit(30)
                ->get(['source_type', 'category', 'meta']);

            foreach ($recentLeads as $lead) {
                $meta = is_array($lead->meta) ? $lead->meta : [];
                $searchKw = trim((string) ($meta['search_keyword'] ?? ''));
                $source = $lead->source_type === Lead::SOURCE_GOOGLE_MAPS ? 'google_maps' : 'google_search';

                if ($searchKw !== '') {
                    $pushSeed($searchKw, $source);
                } elseif (filled($lead->category)) {
                    $pushSeed((string) $lead->category, $source);
                }

                if (count($seeds) >= 6) {
                    break;
                }
            }
        }

        return array_slice($seeds, 0, 6);
    }

    /**
     * Produce 1–2 related, contextual next-step queries derived from a historical search.
     *
     * @return list<array{label: string, query: string, source: string}>
     */
    private function relatedSuggestionsForSeed(string $rawQuery, string $source): array
    {
        $stripped = trim((string) preg_replace('/\b(?:site|inurl|intitle|filetype):[^\s]+|\bOR\b|-\S+/i', ' ', $rawQuery));
        $stripped = trim((string) preg_replace('/\s+/', ' ', $stripped));
        if ($stripped === '') {
            return [];
        }

        $lower = strtolower($stripped);
        $city = $this->extractCity($stripped);
        $citySuffix = $city !== '' ? ' '.$city : ' Indonesia';

        // 1. Academic / Lecturer / Campus searches
        if (preg_match('/\b(dosen|lecturer|professor|peneliti|akademisi|kaprodi|mahasiswa|fakultas|universitas|kampus|itb|upi|ui|ugm|unpad|telkom)\b/i', $lower)) {
            $campus = $this->extractCampusHint($stripped);
            $campusLabel = $campus !== '' ? $campus : ($city !== '' ? $city : 'Kampus');

            return [
                [
                    'label' => mb_strimwidth("Dosen SINTA · {$campusLabel}", 0, 32, '…'),
                    'query' => trim("dosen peneliti {$campus} site:ac.id OR email"),
                    'source' => 'web_social',
                ],
                [
                    'label' => mb_strimwidth("Kaprodi & Lab · {$campusLabel}", 0, 32, '…'),
                    'query' => trim("kaprodi lab riset {$campus}"),
                    'source' => 'google_search',
                ],
            ];
        }

        // 2. Creative / Video Editor / KOL / Podcaster / Creator searches
        if (preg_match('/\b(video editor|cinematographer|videographer|kol|influencer|creator|kreator|vlogger|podcaster|fotografer|desainer|designer|editor)\b/i', $lower)) {
            $shortTopic = $this->compactTopic($stripped, 2);

            return [
                [
                    'label' => mb_strimwidth("{$shortTopic} · Linktree", 0, 32, '…'),
                    'query' => trim("{$stripped} linktr.ee kontak"),
                    'source' => 'google_search',
                ],
                [
                    'label' => 'Creative Agency · Web',
                    'query' => trim('creative production house agency'.$citySuffix),
                    'source' => 'web_social',
                ],
            ];
        }

        // 3. B2B / Agency / Software / Workshop / Consultant searches
        if (preg_match('/\b(agency|agensi|digital marketing|software|startup|founder|konsultan|workshop|eo|event organizer|vendor|b2b)\b/i', $lower)) {
            $shortTopic = $this->compactTopic($stripped, 2);

            return [
                [
                    'label' => mb_strimwidth("B2B {$shortTopic} · Web", 0, 32, '…'),
                    'query' => trim($stripped.' kontak email whatsapp'),
                    'source' => 'web_social',
                ],
                [
                    'label' => mb_strimwidth("Founder {$shortTopic} · Search", 0, 32, '…'),
                    'query' => trim("founder {$shortTopic}{$citySuffix} linkedin"),
                    'source' => 'google_search',
                ],
            ];
        }

        // 4. Local Business / Maps niches
        if ($source === 'google_maps' || preg_match('/\b(coffee|kafe|cafe|resto|restoran|klinik|salon|barber|bengkel|toko|gym|hotel|villa)\b/i', $lower)) {
            $shortTopic = $this->compactTopic($stripped, 2);

            return [
                [
                    'label' => mb_strimwidth("{$shortTopic} · Maps", 0, 32, '…'),
                    'query' => $stripped,
                    'source' => 'google_maps',
                ],
                [
                    'label' => mb_strimwidth("{$shortTopic} · Kontak Web", 0, 32, '…'),
                    'query' => trim("{$stripped} kontak whatsapp website"),
                    'source' => 'web_social',
                ],
            ];
        }

        // 5. General topic fallback derived directly from history
        $shortTopic = $this->compactTopic($stripped, 3);

        return [
            [
                'label' => mb_strimwidth("Riset · {$shortTopic}", 0, 32, '…'),
                'query' => $stripped,
                'source' => $source === 'google_maps' ? 'google_maps' : 'google_search',
            ],
            [
                'label' => mb_strimwidth("Kontak · {$shortTopic}", 0, 32, '…'),
                'query' => trim("{$stripped} kontak whatsapp OR email"),
                'source' => 'web_social',
            ],
        ];
    }

    /**
     * @return list<array{label: string, query: string, source: string}>
     */
    private function defaultSuggestions(): array
    {
        return [
            [
                'label' => 'Local Business · Maps',
                'query' => 'coffee shop di Bandung',
                'source' => 'google_maps',
            ],
            [
                'label' => 'KOL / Creator · Search',
                'query' => 'food vlogger Bandung linktr.ee',
                'source' => 'google_search',
            ],
            [
                'label' => 'B2B / Agency · Web',
                'query' => 'digital marketing agency Bandung',
                'source' => 'web_social',
            ],
            [
                'label' => 'Academic / Person · Web',
                'query' => 'dosen sistem informasi telkom university',
                'source' => 'web_social',
            ],
        ];
    }

    private function extractCity(string $text): string
    {
        if (preg_match('/\b(Jakarta(?:\s+(?:Selatan|Barat|Timur|Utara|Pusat))?|Bandung|Surabaya|Yogyakarta|Jogja|Semarang|Medan|Makassar|Denpasar|Bali|Malang|Bogor|Depok|Tangerang|Bekasi|Solo|Indonesia)\b/i', $text, $m)) {
            return ucwords(strtolower($m[1]));
        }

        return '';
    }

    private function extractCampusHint(string $text): string
    {
        if (preg_match('/\b(telkom\s+university|universitas\s+indonesia|universitas\s+pendidikan\s+indonesia|upi|itb|ui|ugm|unpad|its|ipb|undip|ub|binus)\b/i', $text, $m)) {
            $hit = trim($m[1]);

            return strlen($hit) <= 5 ? strtoupper($hit) : ucwords(strtolower($hit));
        }

        return '';
    }

    private function compactTopic(string $text, int $maxWords): string
    {
        $words = preg_split('/\s+/', trim($text)) ?: [];
        $slice = array_slice($words, 0, $maxWords);

        return ucwords(strtolower(implode(' ', $slice)));
    }
}
