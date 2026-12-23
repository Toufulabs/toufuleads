<?php

namespace App\Services;

use App\Models\Lead;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Throwable;

class LeadCleanupService
{
    private const KNOWN_INVALID_EMAIL_TLDS = [
        'burriss', 'official', 'whyte', 'tcg', 'png', 'jpg', 'jpeg', 'webp',
        'gif', 'svg', 'css', 'js', 'ico', 'mp4', 'local', 'internal',
    ];

    /**
     * Normalize & tidy selected leads (max 10) using the campaign's search keyword,
     * database schema, and raw lead metadata, with a deterministic fallback if Gemini
     * is unavailable or not configured.
     *
     * @param  Collection<int, Lead>  $leads
     * @return array{processed: int, updated_count: int, used_ai: bool, leads: array<int, array<string, mixed>>}
     */
    public function cleanLeads(User $user, Collection $leads, ?string $keywordHint = null): array
    {
        if (function_exists('set_time_limit')) {
            @set_time_limit(60);
        }

        $batch = $leads->take(10)->values();
        if ($batch->isEmpty()) {
            return [
                'processed' => 0,
                'updated_count' => 0,
                'used_ai' => false,
                'leads' => [],
            ];
        }

        $batch->loadMissing('campaign');

        $aiService = new AiDiscoveryService($user);
        $keys = $aiService->resolveKeys();
        $aiKey = trim((string) ($keys['ai_key'] ?? ''));

        $aiItemsById = [];
        $usedAi = false;

        if (! empty($keys['ai_ready'])) {
            try {
                $aiItemsById = $this->requestAiCleanup($aiService, $aiKey, $batch, $keywordHint);
                $usedAi = $aiItemsById !== [];
            } catch (Throwable $e) {
                Log::warning('LeadCleanupService AI cleanup fallback', [
                    'user_id' => $user->id,
                    'exception' => $e::class,
                    'message' => mb_substr($e->getMessage(), 0, 200),
                ]);
                $aiItemsById = [];
                $usedAi = false;
            }
        }

        $updatedCount = 0;
        $updatedModels = [];

        foreach ($batch as $lead) {
            $isGoogleMaps = $lead->source_type === Lead::SOURCE_GOOGLE_MAPS;
            $det = $this->cleanDeterministically($lead, $keywordHint);
            $aiItem = $aiItemsById[$lead->id] ?? null;
            $changed = false;

            $newName = $this->pickCleanName($aiItem['name'] ?? null, $det['name'], $lead->name, $isGoogleMaps);
            if ($newName !== $lead->name) {
                $lead->name = $newName;
                $changed = true;
            }

            $newCategory = $this->cleanShortText($aiItem['category'] ?? null, 120)
                ?? $det['category']
                ?? ($lead->category !== $lead->campaign?->name ? $lead->category : null);
            if ($newCategory !== $lead->category) {
                $lead->category = $newCategory;
                $changed = true;
            }

            if ($isGoogleMaps) {
                $cleanAddress = $this->cleanShortText($aiItem['address'] ?? null, 350) ?? $det['address'];
                if ($cleanAddress !== null && $cleanAddress !== $lead->address) {
                    $lead->address = $cleanAddress;
                    $changed = true;
                }

                $existingNotes = trim((string) ($lead->notes ?? ''));
                if ($existingNotes !== '') {
                    $cleanNotes = $this->cleanSummaryText($aiItem['notes'] ?? null, 600) ?? $det['notes'];
                    if ($cleanNotes !== null && $cleanNotes !== $lead->notes) {
                        $lead->notes = $cleanNotes;
                        $changed = true;
                    }
                }

                $meta = is_array($lead->meta) ? $lead->meta : [];
                $originalMeta = $meta;
                if (($meta['platform'] ?? null) === 'google_maps') {
                    unset($meta['platform']);
                }
                unset($meta['ai_reason']);
                $meta['ai_cleaned_at'] = now()->toIso8601String();

                if ($meta !== $originalMeta) {
                    $lead->meta = $meta;
                    $changed = true;
                }

                if ($changed) {
                    $lead->save();
                    $updatedCount++;
                }

                $updatedModels[] = $lead->fresh()->toArray();
                continue;
            }

            $allowedEntityTypes = ['business', 'creator', 'person', 'organization'];
            $candidateEntityType = is_string($aiItem['entity_type'] ?? null)
                ? strtolower(trim($aiItem['entity_type']))
                : '';
            if (in_array($candidateEntityType, $allowedEntityTypes, true) && $candidateEntityType !== $lead->entity_type) {
                $lead->entity_type = $candidateEntityType;
                $changed = true;
            }

            $newNotes = $this->cleanSummaryText($aiItem['notes'] ?? null, 600)
                ?? $det['notes'];
            if ($newNotes !== null && $newNotes !== $lead->notes) {
                $lead->notes = $newNotes;
                $changed = true;
            }

            $meta = is_array($lead->meta) ? $lead->meta : [];
            $originalMeta = $meta;

            if ($det['clear_bogus_email'] || (! empty($aiItem['clear_bogus_email']) && isset($meta['email']) && $this->looksBogusEmail((string) $meta['email']))) {
                unset($meta['email']);
            }

            $cleanRole = $this->cleanShortText($aiItem['role_or_type'] ?? null, 120) ?? $det['role_or_type'];
            if ($cleanRole !== null) {
                $meta['role_or_type'] = $cleanRole;
            }

            $cleanOrg = $this->cleanShortText($aiItem['company_or_org'] ?? null, 150) ?? $det['company_or_org'];
            if ($cleanOrg !== null) {
                $meta['company_or_org'] = $cleanOrg;
            }

            $cleanPlatform = $this->cleanShortText($aiItem['platform'] ?? null, 40) ?? $det['platform'];
            if ($cleanPlatform !== null) {
                $meta['platform'] = strtolower($cleanPlatform);
            }

            $cleanHandle = $this->cleanHandle($aiItem['handle'] ?? null) ?? $det['handle'];
            if ($cleanHandle !== null) {
                $meta['handle'] = $cleanHandle;
            }

            $cleanReason = $this->cleanSummaryText($aiItem['ai_reason'] ?? null, 240) ?? $det['ai_reason'];
            if ($cleanReason !== null) {
                $meta['ai_reason'] = $cleanReason;
            } elseif (isset($meta['ai_reason']) && $det['clear_stale_reason']) {
                unset($meta['ai_reason']);
            }

            $meta['ai_cleaned_at'] = now()->toIso8601String();

            if ($meta !== $originalMeta) {
                $lead->meta = $meta;
                $changed = true;
            }

            if ($changed) {
                $lead->save();
                $updatedCount++;
            }

            $updatedModels[] = $lead->fresh()->toArray();
        }

        return [
            'processed' => $batch->count(),
            'updated_count' => $updatedCount,
            'used_ai' => $usedAi,
            'leads' => $updatedModels,
        ];
    }

    /**
     * @param  Collection<int, Lead>  $batch
     * @return array<int, array<string, mixed>>
     */
    private function requestAiCleanup(
        AiDiscoveryService $aiService,
        string $apiKey,
        Collection $batch,
        ?string $keywordHint
    ): array {
        $payload = $batch->map(function (Lead $lead) use ($keywordHint): array {
            $meta = is_array($lead->meta) ? $lead->meta : [];
            $campaign = $lead->campaign;
            $campaignName = trim((string) ($campaign?->name ?? ''));
            $effectiveKeyword = trim((string) ($keywordHint ?: ($meta['search_keyword'] ?? '') ?: ($campaign?->keyword ?? '')));
            if ($campaignName !== '' && strcasecmp($effectiveKeyword, $campaignName) === 0) {
                $effectiveKeyword = '';
            }

            return [
                'id' => $lead->id,
                'source_type' => $lead->source_type,
                'is_google_maps' => $lead->source_type === Lead::SOURCE_GOOGLE_MAPS,
                'database_name' => $campaignName !== '' ? $campaignName : null,
                'search_keyword' => $effectiveKeyword !== '' ? $effectiveKeyword : null,
                'database_columns' => $campaign ? array_map(
                    fn (array $col) => $col['key'] ?? '',
                    $campaign->resolvedSchema()
                ) : [],
                'raw_name' => $lead->name,
                'category' => $lead->category !== $campaignName ? $lead->category : null,
                'entity_type' => $lead->entity_type,
                'website' => $lead->website,
                'phone_wa' => $lead->phone_wa,
                'address' => $lead->address,
                'raw_notes' => mb_substr((string) ($lead->notes ?? ''), 0, 450, 'UTF-8'),
                'email' => $meta['email'] ?? null,
                'handle' => $meta['handle'] ?? null,
                'platform' => $meta['platform'] ?? null,
                'role_or_type' => $meta['role_or_type'] ?? null,
                'company_or_org' => $meta['company_or_org'] ?? null,
                'source_url' => $meta['source_url'] ?? null,
                'ai_reason' => $meta['ai_reason'] ?? null,
            ];
        })->values()->all();

        $instructions = implode("\n", [
            'You are a CRM Lead Data Cleaner & Normalizer.',
            'Clean and enrich ONLY from the provided raw record and its database_name / search_keyword context.',
            'NEVER invent or hallucinate phone numbers, emails, URLs, or street addresses.',
            'Return strict JSON: {"items":[{"id":123,"name":"...","category":"...","address":"...","entity_type":"business|creator|person|organization","role_or_type":"...","company_or_org":"...","platform":"...","handle":"...","notes":"...","ai_reason":"...","clear_bogus_email":false}]}.',
            'Rules:',
            '1. "name": Extract the crisp real brand, business, or person name. Strip SEO/platform boilerplate such as "Official: TikTok, Instagram, Facebook", "| Linktree", "| Instagram", "- LinkedIn", "- Official Store", or trailing "...". Keep real academic titles if the lead is a lecturer/doctor.',
            '2. "category" & "role_or_type": Normalize into a concise category aligned with search_keyword if given, OTHERWISE infer directly from raw_name / raw_notes / source_url (e.g. "Video Editor", "Digital Workshop", "Digital Marketing Agency", "Dosen"). NEVER copy placeholder folder names like "Test Database AI 2" as category or role.',
            '3. "company_or_org": Brand, agency, studio, or institution name if clear from the record, else null (never repeat database_name).',
            '4. "platform" & "handle": Clean handle without leading "@" (ignore reserved slugs like p, reel, share); detect platform (instagram, tiktok, linktree, web, google_maps) accurately.',
            '5. "notes": Rewrite noisy truncated SERP/bio snippets ("... Indonesia • TikTok Ads • ...") into 1 crisp, natural sentence summarizing what the lead offers, preserving real concrete facts. Do NOT invent unmentioned services.',
            '6. "ai_reason": If search_keyword is present, write 1 short sentence explaining relevance to search_keyword. If search_keyword is null, write 1 short sentence summarizing the lead\'s core specialty from their own bio/profile WITHOUT claiming a fake search query.',
            '7. "clear_bogus_email": Set true ONLY if "email" looks like a scraped social handle glitch (e.g. "burriss@aaron.burriss" with a non-domain TLD), else false.',
            '8. If is_google_maps=true: ONLY clean "name" (convert ALL-CAPS to clean Title Case and strip promo clutter), normalize "category", and tidy "address" if messy. Return null for platform, handle, company_or_org, role_or_type, ai_reason, and return null for notes if raw_notes is empty.',
        ]);

        $userText = json_encode(['leads' => $payload], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}';
        $decoded = $aiService->generateJson($apiKey, $instructions, $userText, 12, 4096, 2);

        $rows = $decoded['items'] ?? $decoded['leads'] ?? [];
        if (! is_array($rows)) {
            return [];
        }

        $byId = [];
        foreach ($rows as $row) {
            if (! is_array($row) || ! isset($row['id'])) {
                continue;
            }
            $byId[(int) $row['id']] = $row;
        }

        return $byId;
    }

    /**
     * @return array{name: string, category: ?string, address: ?string, notes: ?string, role_or_type: ?string, company_or_org: ?string, platform: ?string, handle: ?string, ai_reason: ?string, clear_bogus_email: bool, clear_stale_reason: bool}
     */
    private function cleanDeterministically(Lead $lead, ?string $keywordHint): array
    {
        $meta = is_array($lead->meta) ? $lead->meta : [];
        $isGoogleMaps = $lead->source_type === Lead::SOURCE_GOOGLE_MAPS;
        $cleanName = $this->stripTitleBoilerplate((string) $lead->name, $isGoogleMaps);
        $cleanAddress = $this->cleanShortText($lead->address, 350);
        $campaignName = trim((string) ($lead->campaign?->name ?? ''));
        $effectiveKeyword = trim((string) ($keywordHint ?: ($meta['search_keyword'] ?? '') ?: ($lead->campaign?->keyword ?? '')));
        if ($campaignName !== '' && strcasecmp($effectiveKeyword, $campaignName) === 0) {
            $effectiveKeyword = '';
        }

        $notes = $this->cleanRawNotes((string) ($lead->notes ?? ''));

        if ($isGoogleMaps) {
            $cleanCat = $this->cleanShortText($lead->category, 120);
            if ($cleanCat !== null && strtoupper($cleanCat) === $cleanCat && preg_match('/[A-Z]{4,}/', $cleanCat)) {
                $cleanCat = $this->toSmartTitleCase($cleanCat);
            }

            return [
                'name' => $cleanName !== '' ? $cleanName : (string) $lead->name,
                'category' => $cleanCat,
                'address' => $cleanAddress,
                'notes' => $notes,
                'role_or_type' => null,
                'company_or_org' => null,
                'platform' => null,
                'handle' => null,
                'ai_reason' => null,
                'clear_bogus_email' => false,
                'clear_stale_reason' => true,
            ];
        }

        $email = is_string($meta['email'] ?? null) ? trim($meta['email']) : '';
        $clearBogusEmail = $email !== '' && $this->looksBogusEmail($email);

        $platform = $this->inferPlatform($lead, $meta);
        $handle = $this->cleanHandle($meta['handle'] ?? null);

        $existingCategory = $this->cleanShortText($lead->category, 120);
        if ($existingCategory !== null && $campaignName !== '' && strcasecmp($existingCategory, $campaignName) === 0) {
            $existingCategory = null;
        }

        $existingRole = $this->cleanShortText($meta['role_or_type'] ?? null, 120);
        if ($existingRole !== null && $campaignName !== '' && strcasecmp($existingRole, $campaignName) === 0) {
            $existingRole = null;
        }

        $inferredRole = $this->inferCategoryFromContent($cleanName, $notes ?? '');
        $category = $existingCategory ?? $existingRole ?? $inferredRole;

        if ($category === null && $effectiveKeyword !== '') {
            $category = mb_substr($effectiveKeyword, 0, 80, 'UTF-8');
        }

        $existingReason = trim((string) ($meta['ai_reason'] ?? ''));
        $isStaleFallbackReason = $existingReason === ''
            || str_contains(strtolower($existingReason), 'mode fallback')
            || ($campaignName !== '' && str_contains(strtolower($existingReason), strtolower($campaignName)));

        $aiReason = $existingReason;
        $clearStaleReason = false;
        if ($isStaleFallbackReason) {
            if ($effectiveKeyword !== '') {
                $aiReason = "Relevan dengan pencarian \"{$effectiveKeyword}\".";
            } elseif ($category !== null) {
                $aiReason = "Profil teridentifikasi: {$category}.";
            } else {
                $aiReason = null;
                $clearStaleReason = true;
            }
        }

        return [
            'name' => $cleanName !== '' ? $cleanName : (string) $lead->name,
            'category' => $category,
            'address' => $cleanAddress,
            'notes' => $notes,
            'role_or_type' => $existingRole ?? $category,
            'company_or_org' => $this->cleanShortText($meta['company_or_org'] ?? null, 150),
            'platform' => $platform,
            'handle' => $handle,
            'ai_reason' => $aiReason,
            'clear_bogus_email' => $clearBogusEmail,
            'clear_stale_reason' => $clearStaleReason,
        ];
    }

    private function inferCategoryFromContent(string $name, string $notes): ?string
    {
        $haystack = $name.' '.$notes;
        $patterns = [
            '/\b(?:video\s*editor|film\s*editor)\b/i' => 'Video Editor',
            '/\b(?:cinematographer|videographer|dop|director of photography)\b/i' => 'Cinematographer / Videographer',
            '/\b(?:motion\s*designer|motion\s*graphic)\b/i' => 'Motion Designer',
            '/\b(?:graphic\s*designer|desainer\s*grafis)\b/i' => 'Graphic Designer',
            '/\b(?:ui\/ux|ux\s*designer|ui\s*designer|product\s*designer)\b/i' => 'UI/UX Designer',
            '/\b(?:creative\s*director)\b/i' => 'Creative Director',
            '/\b(?:digital\s*marketing\s*agency|marketing\s*agency|agensi\s*digital)\b/i' => 'Digital Marketing Agency',
            '/\b(?:digital\s*workshop|workshop)\b/i' => 'Digital Workshop',
            '/\b(?:content\s*creator|kol|influencer|food\s*vlogger|podcaster)\b/i' => 'Content Creator',
            '/\b(?:photographer|fotografer)\b/i' => 'Photographer',
            '/\b(?:dosen|lecturer|professor|akademisi)\b/i' => 'Dosen / Akademisi',
            '/\b(?:web\s*developer|software\s*engineer|full[\s\-]*stack)\b/i' => 'Software / Web Developer',
        ];

        $matched = [];
        foreach ($patterns as $regex => $label) {
            if (preg_match($regex, $haystack)) {
                $matched[] = $label;
            }
            if (count($matched) >= 2) {
                break;
            }
        }

        return $matched !== [] ? implode(' · ', $matched) : null;
    }

    private function stripTitleBoilerplate(string $name, bool $isGoogleMaps = false): string
    {
        $clean = trim($name);

        $clean = (string) preg_replace(
            '/\s*(?:Official\s*:\s*|[-–—\|•:]\s*)?(?:Instagram|TikTok|Facebook|Threads|YouTube|X|Twitter|LinkedIn|Linktree)(?:\s*,\s*(?:Instagram|TikTok|Facebook|Threads|YouTube|X|Twitter|LinkedIn|Linktree))*\s*(?:\.\.\.)?$/iu',
            '',
            $clean
        );
        $clean = (string) preg_replace('/\s+Official$/iu', '', $clean);
        if ($isGoogleMaps) {
            $clean = (string) preg_replace('/\s*[\(\[]\s*(?:promo|diskon|buka\s*24\s*jam|termurah)[^\)\]]*[\)\]]\s*/iu', ' ', $clean);
            if ($clean !== '' && strtoupper($clean) === $clean && preg_match('/[A-Z]{4,}/', $clean)) {
                $clean = $this->toSmartTitleCase($clean);
            }
        }
        $clean = (string) preg_replace('/\s*[\|\-–—]\s*$/u', '', $clean);
        $clean = (string) preg_replace('/\s{2,}/', ' ', $clean);
        $clean = trim($clean, " \t\n\r\0\x0B.:-|");

        return $clean !== '' ? mb_substr($clean, 0, 160, 'UTF-8') : trim($name);
    }

    private function toSmartTitleCase(string $text): string
    {
        $preserveUpper = ['PT', 'CV', 'UD', 'TB', 'RS', 'RSUD', 'AI', 'IT', 'HR', 'TV', 'AC', 'ID', 'ABC', 'UI', 'ITB', 'UGM', 'UPI'];
        $words = preg_split('/\s+/', trim($text)) ?: [];

        $converted = array_map(function (string $word) use ($preserveUpper): string {
            $upper = strtoupper(preg_replace('/[^A-Z0-9]/i', '', $word) ?? '');
            if ($upper !== '' && in_array($upper, $preserveUpper, true)) {
                return strtoupper($word);
            }

            return mb_convert_case(mb_strtolower($word, 'UTF-8'), MB_CASE_TITLE, 'UTF-8');
        }, $words);

        return implode(' ', $converted);
    }

    private function cleanRawNotes(string $rawNotes): ?string
    {
        $text = trim($rawNotes);
        if ($text === '') {
            return null;
        }

        $text = (string) preg_replace('/^\.{2,}\s*/u', '', $text);
        $text = (string) preg_replace('/\s*(?:Read more|Lihat selengkapnya|\.{3,})\s*$/iu', '', $text);
        $text = (string) preg_replace('/\s*[•·\|]+\s*/u', ', ', $text);
        $text = (string) preg_replace('/^[,\s]+|[,\s]+$/u', '', $text);
        $text = (string) preg_replace('/\s{2,}/', ' ', $text);
        $text = trim($text);

        return $text !== '' ? mb_substr($text, 0, 600, 'UTF-8') : null;
    }

    private function pickCleanName(mixed $aiName, string $detName, string $originalName, bool $isGoogleMaps = false): string
    {
        $candidate = $this->cleanShortText($aiName, 160);
        if ($candidate !== null && mb_strlen($candidate, 'UTF-8') >= 2) {
            return $this->stripTitleBoilerplate($candidate, $isGoogleMaps);
        }

        return $detName !== '' ? $detName : $originalName;
    }

    private function cleanShortText(mixed $value, int $maxLength): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $cleaned = trim((string) preg_replace('/\s+/', ' ', $value));
        if ($cleaned === '' || $cleaned === '-' || $cleaned === '—') {
            return null;
        }

        return mb_substr($cleaned, 0, $maxLength, 'UTF-8');
    }

    private function cleanSummaryText(mixed $value, int $maxLength): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $cleaned = trim((string) preg_replace('/\s+/', ' ', $value));
        if ($cleaned === '') {
            return null;
        }

        return mb_substr($cleaned, 0, $maxLength, 'UTF-8');
    }

    private function cleanHandle(mixed $handle): ?string
    {
        if (! is_string($handle)) {
            return null;
        }

        $clean = ltrim(trim($handle), '@');
        if ($clean === '' || strlen($clean) < 2) {
            return null;
        }

        if (in_array(strtolower($clean), ['p', 'reel', 'reels', 'share', 'explore', 'discover'], true)) {
            return null;
        }

        return mb_substr($clean, 0, 80, 'UTF-8');
    }

    private function inferPlatform(Lead $lead, array $meta): ?string
    {
        $url = strtolower((string) ($lead->website ?: $meta['source_url'] ?: ''));

        if (str_contains($url, 'linktr.ee') || str_contains($url, 'lynk.id') || str_contains($url, 'beacons.ai')) {
            return 'linktree';
        }
        if (str_contains($url, 'instagram.com')) {
            return 'instagram';
        }
        if (str_contains($url, 'tiktok.com')) {
            return 'tiktok';
        }
        if (str_contains($url, 'linkedin.com')) {
            return 'linkedin';
        }
        if (str_contains($url, 'youtube.com') || str_contains($url, 'youtu.be')) {
            return 'youtube';
        }
        if ($lead->google_maps_url) {
            return 'google_maps';
        }

        return $this->cleanShortText($meta['platform'] ?? null, 40);
    }

    private function looksBogusEmail(string $email): bool
    {
        $email = strtolower(trim($email));
        if (! str_contains($email, '@')) {
            return true;
        }

        $domain = substr(strrchr($email, '@') ?: '', 1);
        $tld = substr(strrchr($domain, '.') ?: '', 1);

        if ($domain === '' || $tld === '' || in_array($tld, self::KNOWN_INVALID_EMAIL_TLDS, true)) {
            return true;
        }

        // Reject common scraped "@handle" artifacts merged with an author's name (e.g. burriss@aaron.burriss)
        if (! str_contains($domain, '.') || strlen($tld) > 6) {
            return true;
        }

        return false;
    }
}
