<?php

namespace App\Services;

use App\Models\Lead;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Throwable;

class LeadEnrichmentService
{
    private const GENERIC_PERSON_EMAIL_PREFIXES = [
        'info', 'admin', 'administrator', 'humas', 'sekretariat', 'dirkamda',
        'cs', 'support', 'help', 'helpdesk', 'noreply', 'no-reply', 'office',
        'contact', 'kontak', 'redaksi', 'editor', 'marketing', 'sales', 'hr',
    ];

    public function __construct(
        private readonly WebPageEnricher $enricher = new WebPageEnricher(),
    ) {}

    /**
     * Run 2-stage Waterfall Enrichment on selected leads (max 10):
     *   Hop 1: Crawl dedicated profile/contact/bio URLs directly.
     *   Hop 2: Targeted per-lead web search + page extraction when contacts are still missing.
     *
     * @param  Collection<int, Lead>  $leads
     * @return array{processed: int, found_count: int, not_found_count: int, leads: array<int, array<string, mixed>>}
     */
    public function enrichLeads(User $user, Collection $leads): array
    {
        if (function_exists('set_time_limit')) {
            @set_time_limit(90);
        }

        $batch = $leads->take(10)->values();
        if ($batch->isEmpty()) {
            return [
                'processed' => 0,
                'found_count' => 0,
                'not_found_count' => 0,
                'leads' => [],
            ];
        }

        $aiService = new AiDiscoveryService($user);
        $keys = $aiService->resolveKeys();

        // --- Hop 1: Parallel direct profile/bio URL crawl ---
        $hop1Items = [];
        $hop1IndexByLeadId = [];

        foreach ($batch as $lead) {
            if (! $this->needsContactEnrichment($lead)) {
                continue;
            }

            $profileUrl = $this->pickDirectProfileUrl($lead);
            if ($profileUrl === null) {
                continue;
            }

            $hop1IndexByLeadId[$lead->id] = count($hop1Items);
            $hop1Items[] = [
                'title' => $lead->name,
                'link' => $profileUrl,
                'snippet' => '',
            ];
        }

        $hop1Enriched = $hop1Items !== []
            ? $this->enricher->enrichSearchResults($hop1Items, count($hop1Items))
            : [];

        $hop1StateByLeadId = [];
        $hop1bItems = [];
        $hop1bSlicesByLeadId = [];

        foreach ($batch as $lead) {
            $meta = is_array($lead->meta) ? $lead->meta : [];
            $foundAnyNew = false;
            $sourceLabel = null;

            // Evaluate Hop 1 result for this lead
            if (isset($hop1IndexByLeadId[$lead->id])) {
                $row = $hop1Enriched[$hop1IndexByLeadId[$lead->id]] ?? null;
                if (is_array($row)) {
                    $applied = $this->applyBestMatchFromRows($lead, $meta, [$row]);
                    if ($applied['updated']) {
                        $meta = $applied['meta'];
                        $foundAnyNew = true;
                        $sourceLabel = 'profile_page';
                    }
                }

                // Queue Hop 1b (/contact, /hubungi-kami, /kontak) if the business homepage had no contact yet
                $profileUrl = (string) ($hop1Items[$hop1IndexByLeadId[$lead->id]]['link'] ?? '');
                if (
                    $profileUrl !== ''
                    && $this->needsContactEnrichment($lead, $meta)
                    && WebsiteClassifier::classify($profileUrl) === 'real'
                ) {
                    $parts = parse_url($profileUrl);
                    $path = trim((string) ($parts['path'] ?? ''), '/');
                    if (is_array($parts) && ! empty($parts['scheme']) && ! empty($parts['host']) && $path === '') {
                        $origin = $parts['scheme'].'://'.$parts['host'].(isset($parts['port']) ? ':'.$parts['port'] : '');
                        $probes = $this->buildOfficialContactProbeRows($origin, $lead->name);
                        $offset = count($hop1bItems);
                        $hop1bItems = array_merge($hop1bItems, $probes);
                        $hop1bSlicesByLeadId[$lead->id] = [$offset, count($probes)];
                    }
                }
            }

            $hop1StateByLeadId[$lead->id] = [
                'meta' => $meta,
                'found_any_new' => $foundAnyNew,
                'source_label' => $sourceLabel,
            ];
        }

        $hop1bEnriched = $hop1bItems !== []
            ? $this->enricher->enrichSearchResults($hop1bItems, count($hop1bItems))
            : [];

        $foundCount = 0;
        $notFoundCount = 0;
        $updatedModels = [];

        foreach ($batch as $lead) {
            $state = $hop1StateByLeadId[$lead->id];
            $meta = $state['meta'];
            $foundAnyNew = $state['found_any_new'];
            $sourceLabel = $state['source_label'];

            if (isset($hop1bSlicesByLeadId[$lead->id])) {
                [$offset, $len] = $hop1bSlicesByLeadId[$lead->id];
                $probeSlice = array_slice($hop1bEnriched, $offset, $len);
                $appliedProbe = $this->applyBestMatchFromRows($lead, $meta, $probeSlice);
                if ($appliedProbe['updated']) {
                    $meta = $appliedProbe['meta'];
                    $foundAnyNew = true;
                    $sourceLabel = $sourceLabel ?? 'profile_page';
                }
            }

            // --- Hop 2: Targeted per-lead web lookup if still missing WA/Email ---
            if ($this->needsContactEnrichment($lead, $meta)) {
                $query = $this->buildTargetedQuery($lead, $meta);

                if ($query !== '') {
                    try {
                        $searchResults = $aiService->searchWeb(
                            [$query],
                            $keys['search_provider'],
                            $keys['search'],
                            $keys['search_options'] ?? []
                        );

                        if ($searchResults !== []) {
                            $enrichedSearch = $this->enricher->enrichSearchResults(
                                array_slice($searchResults, 0, 5),
                                3
                            );

                            $applied = $this->applyBestMatchFromRows($lead, $meta, $enrichedSearch);
                            if ($applied['updated']) {
                                $meta = $applied['meta'];
                                $foundAnyNew = true;
                                $sourceLabel = $sourceLabel ?? 'web_lookup';
                            }

                            $officialSiteUrl = $this->detectOfficialSiteUrl($lead, $enrichedSearch);
                            if ($officialSiteUrl !== null) {
                                $this->upgradeOfficialWebsite($lead, $meta, $officialSiteUrl);
                            }

                            // Hop 2b: If we still lack phone/email, probe /contact or /hubungi-kami on matching official domain
                            if ($officialSiteUrl !== null && $this->needsContactEnrichment($lead, $meta)) {
                                $contactPages = $this->buildOfficialContactProbeRows($officialSiteUrl, $lead->name);
                                if ($contactPages !== []) {
                                    $enrichedContactPages = $this->enricher->enrichSearchResults($contactPages, count($contactPages));
                                    $appliedContact = $this->applyBestMatchFromRows($lead, $meta, $enrichedContactPages);
                                    if ($appliedContact['updated']) {
                                        $meta = $appliedContact['meta'];
                                        $foundAnyNew = true;
                                        $sourceLabel = $sourceLabel ?? 'web_lookup';
                                    }
                                }
                            }
                        }
                    } catch (Throwable $e) {
                        Log::warning('LeadEnrichmentService Hop 2 web lookup failed', [
                            'lead_id' => $lead->id,
                            'provider' => $keys['search_provider'] ?? null,
                            'exception' => $e::class,
                            'message' => mb_substr($e->getMessage(), 0, 200),
                        ]);
                    }
                }
            }

            $hasDirectContact = filled($lead->phone_wa) || filled($meta['email'] ?? null);

            $meta['enriched_at'] = now()->toIso8601String();
            $meta['enrichment_status'] = ($foundAnyNew || $hasDirectContact) ? 'found' : 'not_found';
            if ($sourceLabel !== null) {
                $meta['enrichment_source'] = $sourceLabel;
            }

            $lead->meta = $meta;
            $lead->save();

            if ($foundAnyNew) {
                $foundCount++;
            } else {
                $notFoundCount++;
            }

            $updatedModels[] = $lead->fresh()->toArray();
        }

        return [
            'processed' => $batch->count(),
            'found_count' => $foundCount,
            'not_found_count' => $notFoundCount,
            'leads' => $updatedModels,
        ];
    }

    private function needsContactEnrichment(Lead $lead, ?array $metaOverride = null): bool
    {
        $meta = $metaOverride ?? (is_array($lead->meta) ? $lead->meta : []);
        $hasPhone = filled($lead->phone_wa);
        $hasEmail = filled($meta['email'] ?? null);

        if ($lead->entity_type === 'person') {
            return ! $hasEmail && ! $hasPhone;
        }

        return ! $hasPhone && ! $hasEmail;
    }

    private function pickDirectProfileUrl(Lead $lead): ?string
    {
        $meta = is_array($lead->meta) ? $lead->meta : [];
        $contactUrl = is_string($meta['contact_url'] ?? null) ? trim($meta['contact_url']) : '';
        $sourceUrl = is_string($meta['source_url'] ?? null) ? trim($meta['source_url']) : '';
        $website = is_string($lead->website) ? trim($lead->website) : '';

        if ($contactUrl !== '' && $this->enricher->isCrawlableUrl($contactUrl)) {
            return $contactUrl;
        }

        if ($website !== '' && $this->enricher->isCrawlableUrl($website)) {
            if ($website !== $sourceUrl || $this->enricher->isBioUrl($website)) {
                return $website;
            }
        }

        if ($sourceUrl !== '' && $this->enricher->isBioUrl($sourceUrl) && $this->enricher->isCrawlableUrl($sourceUrl)) {
            return $sourceUrl;
        }

        return null;
    }

    private function buildTargetedQuery(Lead $lead, array $meta): string
    {
        $cleanName = $this->stripAcademicTitles($lead->name);
        if ($cleanName === '') {
            return '';
        }

        $org = trim((string) ($meta['company_or_org'] ?? ''));
        $sourceUrl = (string) ($meta['source_url'] ?? $lead->website ?? '');
        $orgHint = $this->extractInstitutionHint($org, $sourceUrl);
        if (strtolower($orgHint) === strtolower('"'.$cleanName.'"') || strtolower($orgHint) === strtolower($cleanName)) {
            $orgHint = '';
        }

        $handle = ltrim(trim((string) ($meta['handle'] ?? '')), '@');

        if ($this->isOrganizationLead($lead, $meta)) {
            $cityHint = $this->extractCityHint((string) ($lead->address ?? ''));

            return trim("{$cleanName} {$cityHint} kontak whatsapp email");
        }

        return match ($lead->entity_type) {
            'person' => trim("\"{$cleanName}\" {$orgHint} email OR \"@\""),
            'creator' => trim(
                ($handle !== '' ? "\"@{$handle}\" OR \"{$cleanName}\"" : "\"{$cleanName}\"")
                .' linktr.ee OR "wa.me" OR "gmail.com"'
            ),
            default => trim("{$cleanName} {$orgHint} whatsapp OR email"),
        };
    }

    private function isOrganizationLead(Lead $lead, array $meta): bool
    {
        if (in_array($lead->entity_type, [Lead::ENTITY_BUSINESS, Lead::ENTITY_ORGANIZATION], true)) {
            return true;
        }

        $name = trim($lead->name);
        $org = trim((string) ($meta['company_or_org'] ?? ''));
        $role = strtolower(trim((string) ($meta['role_or_type'] ?? $lead->category ?? '')));

        if ($org !== '' && strcasecmp($org, $name) === 0) {
            return true;
        }

        if (preg_match('/\b(agency|agensi|studio|digital|marketing|software|solusi|konsultan|company|perusahaan|clinic|klinik|coffee|cafe|pt\s|cv\s)\b/i', $name.' '.$role)) {
            return true;
        }

        return false;
    }

    private function detectOfficialSiteUrl(Lead $lead, array $rows): ?string
    {
        $nameCompact = strtolower((string) preg_replace('/[^a-z0-9]/i', '', $this->stripAcademicTitles($lead->name)));
        $tokens = $this->extractNameTokens($lead->name);

        if ($nameCompact === '' && $tokens === []) {
            return null;
        }

        $skippedAggregators = [
            'slice.id', 'instagram.com', 'tiktok.com', 'linkedin.com', 'facebook.com',
            'youtube.com', 'glints.com', 'kalibrr.com', 'jobstreet.co.id', 'kompas.com',
            'detik.com', 'idntimes.com', 'clutch.co', 'sortlist.com',
        ];

        foreach ($rows as $row) {
            $link = trim((string) ($row['link'] ?? ''));
            if ($link === '') {
                continue;
            }

            $host = strtolower((string) parse_url($link, PHP_URL_HOST));
            $cleanHost = (string) preg_replace('/^www\./', '', $host);
            $hostCompact = (string) preg_replace('/[^a-z0-9]/', '', explode('.', $cleanHost)[0] ?? '');

            foreach ($skippedAggregators as $agg) {
                if ($cleanHost === $agg || str_ends_with($cleanHost, '.'.$agg)) {
                    continue 2;
                }
            }

            $matchesDomain = ($nameCompact !== '' && strlen($nameCompact) >= 5 && (str_contains($hostCompact, $nameCompact) || str_contains($nameCompact, $hostCompact)))
                || ($tokens !== [] && collect($tokens)->every(fn (string $t) => str_contains($cleanHost, $t)));

            if ($matchesDomain) {
                $scheme = (string) (parse_url($link, PHP_URL_SCHEME) ?: 'https');

                return "{$scheme}://{$host}";
            }
        }

        return null;
    }

    private function upgradeOfficialWebsite(Lead $lead, array &$meta, string $officialOrigin): void
    {
        $sourceUrl = (string) ($meta['source_url'] ?? '');
        $currentHost = strtolower((string) parse_url((string) $lead->website, PHP_URL_HOST));
        $officialHost = strtolower((string) parse_url($officialOrigin, PHP_URL_HOST));

        if (blank($lead->website) || $lead->website === $sourceUrl || ($currentHost !== '' && $currentHost !== $officialHost)) {
            $lead->website = $officialOrigin;
            $lead->website_type = WebsiteClassifier::classify($officialOrigin);
        }
    }

    /**
     * @return array<int, array{title: string, link: string, snippet: string}>
     */
    private function buildOfficialContactProbeRows(string $officialOrigin, string $name): array
    {
        $origin = rtrim($officialOrigin, '/');

        return [
            ['title' => "{$name} Contact", 'link' => "{$origin}/contact", 'snippet' => ''],
            ['title' => "{$name} Contact Us", 'link' => "{$origin}/contact-us", 'snippet' => ''],
            ['title' => "{$name} Hubungi Kami", 'link' => "{$origin}/hubungi-kami", 'snippet' => ''],
            ['title' => "{$name} Kontak", 'link' => "{$origin}/kontak", 'snippet' => ''],
        ];
    }

    /**
     * Attribute verified phones, emails, bio links, or social handles from enriched search rows.
     *
     * @param  array<string, mixed>  $meta
     * @param  array<int, array<string, mixed>>  $rows
     * @return array{updated: bool, meta: array<string, mixed>}
     */
    private function applyBestMatchFromRows(Lead $lead, array $meta, array $rows): array
    {
        $updated = false;
        $nameTokens = $this->extractNameTokens($lead->name);
        $isPerson = $lead->entity_type === 'person' && ! $this->isOrganizationLead($lead, $meta);

        $candidateEmails = [];
        $candidatePhones = [];
        $candidateBioLinks = [];
        $candidateSocialUrls = [];

        foreach ($rows as $row) {
            $contacts = is_array($row['found_contacts'] ?? null) ? $row['found_contacts'] : [];
            $snippet = (string) ($row['snippet'] ?? '');
            $excerpt = (string) ($row['page_excerpt'] ?? '');
            $link = (string) ($row['link'] ?? '');
            $host = strtolower((string) parse_url($link, PHP_URL_HOST));
            $hostCompact = (string) preg_replace('/[^a-z0-9]/', '', explode('.', (string) preg_replace('/^www\./', '', $host))[0] ?? '');
            $nameCompact = strtolower((string) preg_replace('/[^a-z0-9]/i', '', $this->stripAcademicTitles($lead->name)));
            $isOfficialHost = $nameCompact !== '' && strlen($nameCompact) >= 5 && (str_contains($hostCompact, $nameCompact) || str_contains($nameCompact, $hostCompact));
            $combinedText = strtolower(($row['title'] ?? '').' '.$snippet.' '.$excerpt);

            $mentionsLead = $isOfficialHost || $this->textMentionsLead($combinedText, $nameTokens, (string) ($meta['handle'] ?? ''));

            // Collect emails (including simple regex on snippet if page wasn't crawled)
            $rowEmails = is_array($contacts['emails'] ?? null) ? $contacts['emails'] : [];
            if (preg_match_all('/\b([a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,12})\b/i', $snippet, $sm)) {
                $rowEmails = array_values(array_unique(array_merge($rowEmails, array_map('strtolower', $sm[1]))));
            }

            foreach ($rowEmails as $email) {
                $score = $this->scoreEmailAttribution($email, $nameTokens, $combinedText, $mentionsLead, $isPerson);
                if ($score > 0) {
                    $candidateEmails[] = ['email' => $email, 'score' => $score];
                }
            }

            // Collect phones only when page clearly belongs to this entity (small contact count or snippet mention)
            $rowPhones = is_array($contacts['phones'] ?? null) ? $contacts['phones'] : [];
            if (preg_match_all('/(?<!\d)(?:\+?62|0)8\d{1,3}[\s\-\.]?\d{3,4}[\s\-\.]?\d{2,5}(?!\d)/', $snippet, $pm)) {
                foreach ($pm[0] as $rawP) {
                    $norm = PhoneNormalizer::normalize($rawP);
                    if ($norm !== null && ! in_array($norm, $rowPhones, true)) {
                        $rowPhones[] = $norm;
                    }
                }
            }

            if ($rowPhones !== [] && count($rowPhones) <= 3 && ($mentionsLead || count($rows) === 1)) {
                foreach ($rowPhones as $phone) {
                    $candidatePhones[] = $phone;
                }
            }

            foreach ((array) ($contacts['bio_links'] ?? []) as $bio) {
                if ($mentionsLead) {
                    $candidateBioLinks[] = $bio;
                }
            }

            if (preg_match('/^https?:\/\/(?:www\.)?(?:linkedin\.com\/in|instagram\.com|tiktok\.com|sinta\.kemdikbud\.go\.id|scholar\.google\.com)/i', $link) && $mentionsLead) {
                $candidateSocialUrls[] = $link;
            }
        }

        if (blank($meta['email'] ?? null) && $candidateEmails !== []) {
            usort($candidateEmails, fn ($a, $b) => $b['score'] <=> $a['score']);
            $meta['email'] = $candidateEmails[0]['email'];
            $updated = true;
        }

        if (blank($lead->phone_wa) && $candidatePhones !== []) {
            $bestPhone = $candidatePhones[0];
            $lead->phone_raw = $lead->phone_raw ?: $bestPhone;
            $lead->phone_wa = $bestPhone;
            $updated = true;
        }

        if (blank($meta['contact_url'] ?? null)) {
            $bestContactUrl = $candidateBioLinks[0] ?? $candidateSocialUrls[0] ?? null;
            if (
                $bestContactUrl !== null
                && $bestContactUrl !== $lead->website
                && $bestContactUrl !== ($meta['source_url'] ?? null)
            ) {
                $meta['contact_url'] = $bestContactUrl;
                if (blank($lead->website) || $lead->website === ($meta['source_url'] ?? null)) {
                    $lead->website = $bestContactUrl;
                    $lead->website_type = WebsiteClassifier::classify($bestContactUrl);
                }
            }
        }

        // Persist newly found contact_url if any, while reporting "found" ($updated = true)
        // strictly when a direct contact (phone_wa or email) is discovered.
        $lead->meta = $meta;

        return ['updated' => $updated, 'meta' => $meta];
    }

    private function scoreEmailAttribution(
        string $email,
        array $nameTokens,
        string $combinedText,
        bool $mentionsLead,
        bool $isPerson
    ): int {
        $localPart = strtolower(explode('@', $email)[0] ?? '');

        if ($isPerson) {
            foreach (self::GENERIC_PERSON_EMAIL_PREFIXES as $prefix) {
                if ($localPart === $prefix || str_starts_with($localPart, $prefix.'_') || str_starts_with($localPart, $prefix.'.')) {
                    return 0;
                }
            }
        }

        $score = $mentionsLead ? 20 : 0;

        // Strong match if email local-part directly contains any of the person's name tokens
        foreach ($nameTokens as $token) {
            if (strlen($token) >= 3 && str_contains($localPart, $token)) {
                $score += 60;
            }
        }

        // Check proximity if the email sits in a single-entity page (few emails total)
        if ($score === 0 && $mentionsLead && substr_count($combinedText, '@') <= 3) {
            $score += 25;
        }

        if ($isPerson && $score < 20) {
            return 0;
        }

        return $score;
    }

    private function textMentionsLead(string $lowerText, array $nameTokens, string $handle): bool
    {
        $cleanHandle = strtolower(ltrim(trim($handle), '@'));
        if ($cleanHandle !== '' && str_contains($lowerText, $cleanHandle)) {
            return true;
        }

        if ($nameTokens === []) {
            return false;
        }

        $hits = 0;
        foreach ($nameTokens as $token) {
            if (str_contains($lowerText, $token)) {
                $hits++;
            }
        }

        return count($nameTokens) === 1 ? $hits === 1 : $hits >= min(2, count($nameTokens));
    }

    private function stripAcademicTitles(string $name): string
    {
        $clean = preg_replace('/^(?:Prof\.|Dr\.|Drs\.|Dra\.|Ir\.|H\.|Hj\.)\s+/iu', '', trim($name));
        $clean = preg_replace('/\b(?:Prof|Dr|Drs|Dra|Ir)\.\s*/iu', '', (string) $clean);
        $clean = preg_replace('/,\s*(?:S\.Pd|S\.T|S\.Kom|S\.Si|S\.E|S\.Sos|S\.H|M\.Pd|M\.T|M\.Kom|M\.Si|M\.M|M\.Ed|M\.Sc|M\.S\.A|Ph\.D|Ak|IPM|ASEAN Eng)\.?/iu', '', (string) $clean);

        return trim((string) preg_replace('/\s+/', ' ', (string) $clean), " ,.");
    }

    /**
     * @return array<int, string>
     */
    private function extractNameTokens(string $name): array
    {
        $stripped = strtolower($this->stripAcademicTitles($name));
        $parts = preg_split('/[\s.\-_]+/', $stripped) ?: [];

        return array_values(array_filter(
            $parts,
            fn (string $p) => strlen($p) >= 3 && ! in_array($p, ['bin', 'binti', 'dan', 'the'], true)
        ));
    }

    private function extractInstitutionHint(string $org, string $sourceUrl): string
    {
        if (preg_match('/\b(upi|itb|ui|ugm|unpad|ipb|undip|ub|its)\b/i', $org, $m)) {
            return strtoupper($m[1]);
        }

        $host = strtolower((string) parse_url($sourceUrl, PHP_URL_HOST));
        if (str_contains($host, 'upi.edu')) {
            return 'UPI';
        }

        if ($org !== '' && ! str_contains($org, '.')) {
            return '"'.$org.'"';
        }

        return '';
    }

    private function extractCityHint(string $address): string
    {
        $address = trim($address);
        if ($address === '') {
            return '';
        }

        if (preg_match('/\b(Jakarta(?:\s+(?:Selatan|Barat|Timur|Utara|Pusat))?|Bandung|Surabaya|Yogyakarta|Jogja|Semarang|Medan|Makassar|Denpasar|Malang|Bogor|Depok|Tangerang(?:\s+Selatan)?|Bekasi|Solo|Surakarta|Palembang|Balikpapan|Batam|Seminyak|Canggu|Ubud|Sleman)\b/i', $address, $m)) {
            return $m[1];
        }

        if (preg_match('/\b(?:Kota|Kabupaten|Kab\.?)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)/i', $address, $m)) {
            return trim($m[1]);
        }

        $segments = array_values(array_filter(
            array_map('trim', explode(',', $address)),
            function (string $seg): bool {
                if ($seg === '' || preg_match('/^\d{4,}$/', $seg)) {
                    return false;
                }
                if (preg_match('/^(?:Jl\.|Jalan|No\.|RT|RW|Kec\.|Kel\.|Desa|Indonesia|Jawa\s+(?:Barat|Tengah|Timur)|DKI\s+Jakarta|Banten|Bali)/i', $seg)) {
                    return false;
                }

                return str_word_count($seg) <= 3;
            }
        ));

        if ($segments !== []) {
            $candidate = (string) preg_replace('/\s+\d{4,}.*$/', '', end($segments));

            return trim($candidate);
        }

        return '';
    }
}
