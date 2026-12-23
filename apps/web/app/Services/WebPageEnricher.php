<?php

namespace App\Services;

use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Throwable;

class WebPageEnricher
{
    private const MAX_BODY_BYTES = 1500000;
    private const MAX_EXCERPT_CHARS = 5500;
    private const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

    private const WALLED_HOSTS = [
        'instagram.com',
        'tiktok.com',
        'linkedin.com',
        'facebook.com',
        'fb.com',
        'threads.net',
        'threads.com',
        'twitter.com',
        'x.com',
        'youtube.com',
        'youtu.be',
    ];

    private const BIO_HOSTS = [
        'linktr.ee',
        'lynk.id',
        'beacons.ai',
        's.id',
        'bio.link',
        'taplink.cc',
        'msha.ke',
        'carrd.co',
    ];

    private const SKIP_EXTENSIONS = [
        'pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'ico',
        'mp4', 'mp3', 'mov', 'zip', 'rar', 'xlsx', 'xls', 'docx', 'doc', 'pptx',
    ];

    private const IGNORED_EMAIL_DOMAINS = [
        'example.com',
        'domain.com',
        'email.com',
        'sentry.io',
        'wixpress.com',
        'schema.org',
        'w3.org',
    ];

    /**
     * Fetch crawlable web search URLs in parallel and attach clean page excerpts
     * and extracted contacts to the search result items.
     *
     * @param  array<int, array<string, mixed>>  $results
     * @return array<int, array<string, mixed>>
     */
    public function enrichSearchResults(array $results, int $maxPages = 5): array
    {
        if ($results === [] || $maxPages <= 0) {
            return $results;
        }

        $candidates = [];

        foreach ($results as $index => $row) {
            $link = trim((string) ($row['link'] ?? ''));

            if (! $this->isCrawlableCandidateSyntax($link)) {
                continue;
            }

            $candidates[] = [
                'index' => $index,
                'url' => $link,
                'priority' => $this->scoreUrlPriority($link, (string) ($row['title'] ?? '')),
            ];
        }

        if ($candidates === []) {
            return $results;
        }

        usort($candidates, fn (array $a, array $b) => $b['priority'] <=> $a['priority']);
        $selected = array_values(array_filter(
            array_slice($candidates, 0, $maxPages * 2),
            fn (array $item) => $this->isSafePublicUrl($item['url'])
        ));
        $selected = array_slice($selected, 0, $maxPages);

        $pages = $this->fetchPages(array_column($selected, 'url'), 3);

        foreach ($selected as $item) {
            $url = $item['url'];
            $idx = $item['index'];

            if (! isset($pages[$url])) {
                continue;
            }

            $parsed = $pages[$url];

            if ($parsed['excerpt'] !== '') {
                $results[$idx]['page_excerpt'] = $parsed['excerpt'];
            }

            $contacts = $parsed['contacts'];
            $hasContacts = $contacts['phones'] !== []
                || $contacts['emails'] !== []
                || $contacts['bio_links'] !== []
                || $contacts['social_urls'] !== [];

            if ($hasContacts) {
                $results[$idx]['found_contacts'] = $contacts;
            }
        }

        return $results;
    }

    /**
     * Second-pass enrichment for extracted leads missing both phone and email
     * by crawling their personal bio link or dedicated contact website.
     *
     * @param  array<int, array<string, mixed>>  $leads
     * @return array<int, array<string, mixed>>
     */
    public function enrichMissingContacts(array $leads, int $maxFollow = 6): array
    {
        if ($leads === [] || $maxFollow <= 0) {
            return $leads;
        }

        $targets = [];

        foreach ($leads as $index => $lead) {
            $meta = is_array($lead['meta'] ?? null) ? $lead['meta'] : [];
            $hasPhone = filled($lead['phone_wa'] ?? null) || filled($lead['phone_raw'] ?? null);
            $hasEmail = filled($meta['email'] ?? null);

            if ($hasPhone && $hasEmail) {
                continue;
            }

            $candidateUrl = $this->pickFollowUrl($lead, $meta);

            if ($candidateUrl === null) {
                continue;
            }

            $targets[$index] = $candidateUrl;

            if (count($targets) >= $maxFollow) {
                break;
            }
        }

        if ($targets === []) {
            return $leads;
        }

        $pages = $this->fetchPages(array_values(array_unique($targets)), 3);

        foreach ($targets as $index => $url) {
            $contacts = $pages[$url]['contacts'] ?? null;

            if (! is_array($contacts)) {
                continue;
            }

            // Guard against multi-entity directory/article pages mixing contacts
            // onto a single lead; bio links and contact pages normally hold 1-2 contacts.
            if (count($contacts['phones']) > 3 || count($contacts['emails']) > 3) {
                continue;
            }

            $meta = is_array($leads[$index]['meta'] ?? null) ? $leads[$index]['meta'] : [];

            if (blank($leads[$index]['phone_wa'] ?? null) && $contacts['phones'] !== []) {
                $firstPhone = $contacts['phones'][0];
                $leads[$index]['phone_raw'] = $leads[$index]['phone_raw'] ?: $firstPhone;
                $leads[$index]['phone_wa'] = PhoneNormalizer::normalize($firstPhone) ?? $firstPhone;
            }

            if (blank($meta['email'] ?? null) && $contacts['emails'] !== []) {
                $meta['email'] = $contacts['emails'][0];
            }

            if (blank($meta['contact_url'] ?? null) && $contacts['bio_links'] !== []) {
                $meta['contact_url'] = $contacts['bio_links'][0];
                if (blank($leads[$index]['website'] ?? null)) {
                    $leads[$index]['website'] = $contacts['bio_links'][0];
                }
            }

            $leads[$index]['meta'] = $meta;
        }

        return $leads;
    }

    /**
     * Extract clean readable text and deterministic contact info from raw HTML.
     *
     * @return array{excerpt: string, contacts: array{phones: array<int, string>, emails: array<int, string>, bio_links: array<int, string>, social_urls: array<int, string>}}
     */
    public function parseHtml(string $html, string $sourceUrl = ''): array
    {
        $html = mb_substr($html, 0, self::MAX_BODY_BYTES, 'UTF-8');

        // Remove Linktree's "Explore other Linktrees" carousel from both HTML and Reader Markdown
        // before extracting contacts so unrelated creator handles never leak into leads.
        if (str_contains($html, 'Explore other Linktrees')) {
            $split = preg_split('/(?:<h[1-6][^>]*>\s*|#{1,3}\s*)Explore other Linktrees\b/i', $html);
            if (is_array($split) && trim((string) ($split[0] ?? '')) !== '') {
                $html = (string) $split[0];
            }
        }

        $contacts = $this->extractContactsFromHtml($html, $sourceUrl);
        $contentHtml = (string) preg_replace(
            '/<(header|nav|footer|aside)\b[^>]*>.*?<\/\1>/is',
            ' ',
            $html
        );
        $excerpt = $this->htmlToCleanText(
            trim($contentHtml) !== '' ? $contentHtml : $html,
            self::MAX_EXCERPT_CHARS,
            $sourceUrl
        );

        return [
            'excerpt' => $excerpt,
            'contacts' => $contacts,
        ];
    }

    public function isCrawlableUrl(string $url): bool
    {
        return $this->isCrawlableCandidateSyntax($url) && $this->isSafePublicUrl($url);
    }

    public function isBioUrl(string $url): bool
    {
        $parts = parse_url(trim($url));
        if (! is_array($parts)) {
            return false;
        }

        $host = strtolower((string) ($parts['host'] ?? ''));
        $cleanHost = (string) preg_replace('/^www\./', '', $host);
        $path = trim((string) ($parts['path'] ?? ''), '/');

        if ($cleanHost === '' || $path === '' || ! $this->hostMatchesAny($cleanHost, self::BIO_HOSTS)) {
            return false;
        }

        $firstSegment = strtolower(explode('/', $path)[0] ?? '');

        return ! $this->isReservedBioSlug($firstSegment);
    }

    private function isCrawlableCandidateSyntax(string $url): bool
    {
        if ($url === '') {
            return false;
        }

        $parts = parse_url(trim($url));
        if (! is_array($parts)) {
            return false;
        }

        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        $host = trim(strtolower((string) ($parts['host'] ?? '')), '[]');
        if (! in_array($scheme, ['http', 'https'], true) || $host === '') {
            return false;
        }

        if (
            $host === 'localhost'
            || str_ends_with($host, '.localhost')
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.internal')
            || AiProviderCatalog::isMetadataHost($host)
        ) {
            return false;
        }

        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            if (! AiProviderCatalog::isPublicIp($host)) {
                return false;
            }
        }

        $cleanHost = (string) preg_replace('/^www\./', '', $host);

        if ($this->hostMatchesAny($cleanHost, self::WALLED_HOSTS)) {
            return false;
        }

        $path = strtolower((string) ($parts['path'] ?? ''));
        $ext = pathinfo($path, PATHINFO_EXTENSION);

        if ($ext !== '' && in_array($ext, self::SKIP_EXTENSIONS, true)) {
            return false;
        }

        return true;
    }

    public function isSafePublicUrl(string $url): bool
    {
        $parts = parse_url(trim($url));

        if (! is_array($parts)) {
            return false;
        }

        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        $host = trim(strtolower((string) ($parts['host'] ?? '')), '[]');

        if (! in_array($scheme, ['http', 'https'], true) || $host === '') {
            return false;
        }

        if (
            $host === 'localhost'
            || str_ends_with($host, '.localhost')
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.internal')
            || AiProviderCatalog::isMetadataHost($host)
        ) {
            return false;
        }

        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            return AiProviderCatalog::isPublicIp($host);
        }

        return AiProviderCatalog::hostResolvesToPublicIps($host);
    }

    /**
     * @param  array<int, string>  $urls
     * @return array<string, array{excerpt: string, contacts: array<string, array<int, string>>}>
     */
    private function fetchPages(array $urls, int $timeoutSeconds): array
    {
        $urls = array_values(array_unique(array_filter($urls, fn (string $u) => $this->isCrawlableUrl($u))));

        if ($urls === []) {
            return [];
        }

        $responses = Http::pool(function (Pool $pool) use ($urls, $timeoutSeconds) {
            $requests = [];

            foreach ($urls as $url) {
                $pending = $pool->as($url)
                    ->timeout($timeoutSeconds)
                    ->connectTimeout(min(3, $timeoutSeconds))
                    ->withOptions([
                        'allow_redirects' => [
                            'max' => 3,
                            'strict' => false,
                            'on_redirect' => function ($req, $resp, $uri): void {
                                if (! $this->isSafePublicUrl((string) $uri)) {
                                    throw new \RuntimeException('Blocked unsafe redirect target.');
                                }
                            },
                        ],
                    ])
                    ->withHeaders([
                        'User-Agent' => self::USER_AGENT,
                        'Accept-Language' => 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
                    ])
                    ->accept('text/html,application/xhtml+xml,text/plain;q=0.9');

                if (app()->isLocal()) {
                    $pending = $pending->withoutVerifying();
                }

                $requests[] = $pending->get($url);
            }

            return $requests;
        });

        $parsed = [];
        $fallbackUrls = [];

        foreach ($urls as $url) {
            $response = $responses[$url] ?? null;

            if (! $response instanceof Response) {
                if ($this->isBioUrl($url)) {
                    $fallbackUrls[] = $url;
                }
                continue;
            }

            $status = $response->status();
            $body = (string) $response->body();

            if (in_array($status, [403, 429, 503], true)) {
                $fallbackUrls[] = $url;
                continue;
            }

            if (! $response->successful()) {
                continue;
            }

            if ($this->looksLikeBotChallenge($body)) {
                $fallbackUrls[] = $url;
                continue;
            }

            $contentType = strtolower((string) $response->header('Content-Type'));
            if (
                $contentType !== ''
                && ! str_contains($contentType, 'text/html')
                && ! str_contains($contentType, 'text/plain')
                && ! str_contains($contentType, 'application/xhtml')
            ) {
                continue;
            }

            if (trim($body) === '') {
                continue;
            }

            try {
                $parsed[$url] = $this->parseHtml($body, $url);
            } catch (Throwable) {
                continue;
            }
        }

        $fallbackUrls = array_slice(array_values(array_unique($fallbackUrls)), 0, 6);
        if ($fallbackUrls !== []) {
            $readerResponses = Http::pool(function (Pool $pool) use ($fallbackUrls, $timeoutSeconds) {
                $requests = [];

                foreach ($fallbackUrls as $url) {
                    $pending = $pool->as($url)
                        ->timeout(max($timeoutSeconds + 5, 8))
                        ->connectTimeout(4)
                        ->withHeaders([
                            'User-Agent' => self::USER_AGENT,
                            'X-Return-Format' => 'markdown',
                        ])
                        ->accept('text/plain,text/markdown,*/*;q=0.8');

                    if (app()->isLocal()) {
                        $pending = $pending->withoutVerifying();
                    }

                    $requests[] = $pending->get('https://r.jina.ai/'.$url);
                }

                return $requests;
            });

            foreach ($fallbackUrls as $url) {
                $readerResponse = $readerResponses[$url] ?? null;

                if (! $readerResponse instanceof Response || ! $readerResponse->successful()) {
                    continue;
                }

                $readerBody = (string) $readerResponse->body();
                if (trim($readerBody) === '' || $this->looksLikeBotChallenge($readerBody)) {
                    continue;
                }

                try {
                    $parsed[$url] = $this->parseHtml($this->stripReaderChrome($readerBody), $url);
                } catch (Throwable) {
                    continue;
                }
            }
        }

        return $parsed;
    }

    /**
     * @return array{phones: array<int, string>, emails: array<int, string>, bio_links: array<int, string>, social_urls: array<int, string>}
     */
    private function extractContactsFromHtml(string $html, string $sourceUrl = ''): array
    {
        // Strip chrome only for social_urls so publisher footer links (e.g. idntimes.com -> @idntimes)
        // don't leak, while preserving company footer WhatsApp links, phone numbers, and emails.
        $contentHtml = (string) preg_replace(
            '/<(header|nav|footer|aside)\b[^>]*>.*?<\/\1>/is',
            ' ',
            $html
        );
        if (trim($contentHtml) === '') {
            $contentHtml = $html;
        }

        $phones = [];
        $seenPhones = [];

        $addPhone = function (string $raw) use (&$phones, &$seenPhones): void {
            $normalized = PhoneNormalizer::normalize($raw);
            if ($normalized !== null && ! isset($seenPhones[$normalized])) {
                $seenPhones[$normalized] = true;
                $phones[] = $normalized;
            }
        };

        $addExplicitWhatsAppPhone = function (string $raw) use (&$phones, &$seenPhones): void {
            $normalized = PhoneNormalizer::normalize($raw);
            if ($normalized === null) {
                $digits = preg_replace('/\D+/', '', $raw);
                if (is_string($digits) && preg_match('/^[1-9]\d{8,14}$/', $digits)) {
                    $normalized = $digits;
                }
            }

            if ($normalized !== null && ! isset($seenPhones[$normalized])) {
                $seenPhones[$normalized] = true;
                $phones[] = $normalized;
            }
        };

        // 1. Explicit WhatsApp links inside HTML attributes or markdown/text (including footer widgets).
        if (preg_match_all('/(?:(?:api\.)?whatsapp\.com\/send\/?\?[^"\'\s<>)]*?phone=|whatsapp:\/\/send\?[^"\'\s<>)]*?phone=|wa\.me\/)(\+?\d[\d\-\s]{7,18})/i', $html, $waMatches)) {
            foreach ($waMatches[1] as $match) {
                $addExplicitWhatsAppPhone($match);
            }
        }

        $fullCleanText = $this->htmlToCleanText($html, 50000);

        // 2. Visible Indonesian mobile/WhatsApp numbers in cleaned text (including footer).
        if (preg_match_all('/(?<!\d)(?:\+?62|0)8\d{1,3}[\s\-\.]?\d{3,4}[\s\-\.]?\d{2,5}(?!\d)/', $fullCleanText, $phoneMatches)) {
            foreach ($phoneMatches[0] as $match) {
                $addPhone($match);
                if (count($phones) >= 10) {
                    break;
                }
            }
        }

        // 3. Public emails from mailto links or visible page text (including footer).
        $emails = [];
        $seenEmails = [];
        $addEmail = function (string $candidate) use (&$emails, &$seenEmails): void {
            $email = strtolower(trim($candidate));
            if ($email === '' || isset($seenEmails[$email])) {
                return;
            }

            $domain = substr(strrchr($email, '@') ?: '', 1);
            if ($domain === '' || in_array($domain, self::IGNORED_EMAIL_DOMAINS, true)) {
                return;
            }

            if (preg_match('/\.(png|jpe?g|webp|gif|svg|css|js|ico|woff2?)$/i', $email)) {
                return;
            }

            $seenEmails[$email] = true;
            $emails[] = $email;
        };

        if (preg_match_all('/mailto:([a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,12})/i', $html, $mailtoMatches)) {
            foreach ($mailtoMatches[1] as $match) {
                $addEmail($match);
            }
        }

        // Decode Cloudflare data-cfemail protected emails often used on .ac.id & blogs.
        if (preg_match_all('/data-cfemail=["\']([0-9a-f]{6,})["\']/i', $html, $cfMatches)) {
            foreach ($cfMatches[1] as $hex) {
                $decoded = $this->decodeCloudflareEmail($hex);
                if ($decoded !== null) {
                    $addEmail($decoded);
                }
            }
        }

        // De-obfuscate "name [at] domain [dot] ac.id" patterns.
        $deobfuscatedText = (string) preg_replace('/\s*(?:\[at\]|\(at\))\s*/i', '@', $fullCleanText);
        $deobfuscatedText = (string) preg_replace('/\s*(?:\[dot\]|\(dot\))\s*/i', '.', $deobfuscatedText);

        if (preg_match_all('/\b([a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,12})\b/i', $deobfuscatedText, $emailMatches)) {
            foreach ($emailMatches[1] as $match) {
                $addEmail($match);
                if (count($emails) >= 12) {
                    break;
                }
            }
        }

        // 4. Bio aggregator links (Linktree, Lynk.id, Beacons, etc.).
        $bioLinks = [];
        $normalizedSourcePathUrl = $sourceUrl !== ''
            ? rtrim(strtolower((string) strtok($sourceUrl, '?')), '/')
            : '';

        if (preg_match_all('/(?<![a-z0-9.\-])(?:https?:\/\/)?(?:www\.)?(?:linktr\.ee|lynk\.id|beacons\.ai|s\.id|bio\.link|taplink\.cc|msha\.ke)\/([a-z0-9._\-]+)/i', $contentHtml, $bioMatches, PREG_SET_ORDER)) {
            foreach ($bioMatches as $match) {
                $slug = strtolower(trim($match[1], '/.'));
                if (
                    $slug === ''
                    || $this->isReservedBioSlug($slug)
                    || preg_match('/\.(png|jpe?g|webp|gif|svg|css|js|ico|mp4|pdf)$/i', $slug)
                ) {
                    continue;
                }

                $rawBio = preg_replace('/^https?:\/\/www\./i', 'https://', $match[0]);
                $bioUrl = preg_match('/^https?:\/\//i', (string) $rawBio) ? (string) $rawBio : 'https://'.ltrim((string) $rawBio, '/');
                $bioUrl = rtrim($bioUrl, '/.');

                if ($normalizedSourcePathUrl !== '' && strtolower($bioUrl) === $normalizedSourcePathUrl) {
                    continue;
                }

                if (! in_array($bioUrl, $bioLinks, true)) {
                    $bioLinks[] = $bioUrl;
                }
                if (count($bioLinks) >= 8) {
                    break;
                }
            }
        }

        // 5. Real creator/person social profile URLs referenced inside the article body.
        $sourceHost = strtolower((string) parse_url($sourceUrl, PHP_URL_HOST));
        $sourceRoot = strtolower(explode('.', (string) preg_replace('/^www\./', '', $sourceHost))[0] ?? '');
        $reservedHandles = [
            'p', 'reel', 'reels', 'stories', 'explore', 'popular', 'discover',
            'accounts', 'direct', 'tv', 'channel', 'about', 'legal', 'privacy',
            'terms', 'developer', 'share', 'sharer', 'tag', 'tags', 'hashtag',
            'search', 'foryou', 'following', 'music', 'business', 'login',
            'signup', 'help', 'support', 'fb-answers', 'groups', 'events',
        ];

        $socialUrls = [];
        if (preg_match_all('/https?:\/\/(?:www\.)?(?:instagram\.com|tiktok\.com|linkedin\.com\/in|threads\.net)\/(@?[a-z0-9._\-]{2,50})/i', $contentHtml, $socialMatches, PREG_SET_ORDER)) {
            foreach ($socialMatches as $match) {
                $rawSocial = rtrim($match[0], '/.');
                $handleSegment = strtolower(ltrim($match[1], '@'));

                if ($handleSegment === '' || in_array($handleSegment, $reservedHandles, true)) {
                    continue;
                }

                // Skip publisher/media brand self-links (e.g. idntimes.com linking to @idntimes).
                if ($sourceRoot !== '' && strlen($sourceRoot) >= 4 && (str_contains($handleSegment, $sourceRoot) || str_contains($sourceRoot, $handleSegment))) {
                    continue;
                }

                if (! in_array($rawSocial, $socialUrls, true)) {
                    $socialUrls[] = $rawSocial;
                }
                if (count($socialUrls) >= 12) {
                    break;
                }
            }
        }

        return [
            'phones' => array_slice($phones, 0, 10),
            'emails' => array_slice($emails, 0, 10),
            'bio_links' => $bioLinks,
            'social_urls' => $socialUrls,
        ];
    }

    private function htmlToCleanText(string $html, int $maxChars, string $baseUrl = ''): string
    {
        $stripped = (string) preg_replace(
            '/<(script|style|noscript|svg|iframe|canvas)\b[^>]*>.*?<\/\1>/is',
            ' ',
            $html
        );

        if ($baseUrl !== '') {
            $stripped = (string) preg_replace_callback(
                '/<a\b[^>]*href=["\']([^"\']+)["\'][^>]*>(.*?)<\/a>/is',
                function (array $match) use ($baseUrl): string {
                    $rawHref = trim(html_entity_decode($match[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'));
                    $label = trim((string) preg_replace('/\s+/', ' ', strip_tags($match[2])));
                    $label = html_entity_decode($label, ENT_QUOTES | ENT_HTML5, 'UTF-8');

                    if ($label === '') {
                        return ' ';
                    }

                    $resolved = $this->resolveRelativeUrl($rawHref, $baseUrl);
                    if (
                        $resolved === null
                        || ! $this->isCrawlableCandidateSyntax($resolved)
                        || rtrim($resolved, '/') === rtrim($baseUrl, '/')
                        || preg_match('/\/(?:login|register|privacy|terms|cookie|wp-login|tag|category|feed)\b/i', $resolved)
                    ) {
                        return $label;
                    }

                    if (mb_strlen($label) < 3 || str_starts_with($label, 'http')) {
                        return $label;
                    }

                    return "{$label} [{$resolved}]";
                },
                $stripped
            );
        }

        $stripped = (string) preg_replace(
            '/<\/?(?:br|p|div|li|tr|td|th|h[1-6]|section|article|header)\b[^>]*>/i',
            "\n",
            $stripped
        );

        $text = strip_tags($stripped);
        $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = (string) preg_replace('/[ \t]+/', ' ', $text);
        $text = (string) preg_replace('/\n{3,}/', "\n\n", $text);
        $text = trim($text);

        if (mb_strlen($text, 'UTF-8') > $maxChars) {
            return mb_substr($text, 0, $maxChars, 'UTF-8');
        }

        return $text;
    }

    private function resolveRelativeUrl(string $href, string $baseUrl): ?string
    {
        if ($href === '' || str_starts_with($href, '#') || preg_match('/^(?:javascript|mailto|tel|data):/i', $href)) {
            return null;
        }

        if (preg_match('/^https?:\/\//i', $href)) {
            return $href;
        }

        $parts = parse_url($baseUrl);
        if (! is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
            return null;
        }

        $origin = $parts['scheme'].'://'.$parts['host'].(isset($parts['port']) ? ':'.$parts['port'] : '');

        if (str_starts_with($href, '//')) {
            return $parts['scheme'].':'.$href;
        }

        if (str_starts_with($href, '/')) {
            return $origin.$href;
        }

        $basePath = (string) ($parts['path'] ?? '/');
        $dir = rtrim(str_replace('\\', '/', dirname($basePath)), '/');

        return $origin.($dir !== '' ? $dir : '').'/'.$href;
    }

    private function scoreUrlPriority(string $url, string $title): int
    {
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        $host = (string) preg_replace('/^www\./', '', $host);
        $haystack = strtolower($url.' '.$title);
        $score = 10;

        if ($this->hostMatchesAny($host, self::BIO_HOSTS)) {
            $score += 35;
        }

        if (preg_match('/\b(daftar|rekomendasi|list|direktori|directory|dosen|staff|team|founder|kontak|contact|about|tentang|kol|influencer)\b/i', $haystack)) {
            $score += 20;
        }

        if (str_ends_with($host, '.ac.id') || str_ends_with($host, '.or.id')) {
            $score += 15;
        }

        return $score;
    }

    private function pickFollowUrl(array $lead, array $meta): ?string
    {
        $candidates = [
            $meta['contact_url'] ?? null,
            $lead['website'] ?? null,
            $meta['source_url'] ?? null,
        ];

        foreach ($candidates as $raw) {
            if (! is_string($raw)) {
                continue;
            }

            $url = trim($raw);
            if ($url === '' || ! $this->isCrawlableUrl($url)) {
                continue;
            }

            $host = strtolower((string) parse_url($url, PHP_URL_HOST));
            $host = (string) preg_replace('/^www\./', '', $host);
            $path = strtolower((string) parse_url($url, PHP_URL_PATH));

            $isBio = $this->hostMatchesAny($host, self::BIO_HOSTS);
            $isContactPath = $path === '' || $path === '/' || preg_match('/\/(contact|kontak|about|tentang|bio|link)/i', $path);

            if ($isBio || $isContactPath || filled($meta['contact_url'] ?? null)) {
                return $url;
            }
        }

        return null;
    }

    /**
     * @param  array<int, string>  $patterns
     */
    private function hostMatchesAny(string $host, array $patterns): bool
    {
        foreach ($patterns as $pattern) {
            if ($host === $pattern || str_ends_with($host, '.'.$pattern)) {
                return true;
            }
        }

        return false;
    }

    private function looksLikeBotChallenge(string $body): bool
    {
        $trimmed = trim($body);
        if ($trimmed === '') {
            return true;
        }

        $lower = strtolower(mb_substr($trimmed, 0, 2500, 'UTF-8'));

        return str_contains($lower, 'cf-browser-verification')
            || str_contains($lower, 'just a moment...')
            || str_contains($lower, 'attention required! | cloudflare')
            || str_contains($lower, 'enable javascript and cookies to continue');
    }

    private function stripReaderChrome(string $markdown): string
    {
        $cleaned = $markdown;

        if (preg_match('/Markdown Content:\s*(.+)$/is', $cleaned, $m)) {
            $cleaned = $m[1];
        }

        // Strip Linktree's recommendation/marketing footer blocks returned by reader proxies
        // so unrelated creators ("Explore other Linktrees") and handles don't leak into contacts.
        $cleaned = (string) preg_split('/\n#{1,3}\s*Explore other Linktrees\b|\nLink in bio \+ tools\b/i', $cleaned)[0];

        return trim($cleaned) !== '' ? $cleaned : $markdown;
    }

    private function isReservedBioSlug(string $slug): bool
    {
        return in_array(strtolower($slug), [
            'link-in-bio', 'features', 'blog', 'solutions', 'help', 'tools',
            'pricing', 'about', 'login', 'register', 'signup', 'marketplace',
            'discover', 'terms', 'privacy', 'legal', 'contact', 's',
        ], true);
    }

    private function decodeCloudflareEmail(string $hex): ?string
    {
        if (strlen($hex) < 4 || strlen($hex) % 2 !== 0) {
            return null;
        }

        $key = hexdec(substr($hex, 0, 2));
        $email = '';

        for ($i = 2; $i < strlen($hex); $i += 2) {
            $email .= chr(hexdec(substr($hex, $i, 2)) ^ $key);
        }

        return filter_var($email, FILTER_VALIDATE_EMAIL) ? strtolower($email) : null;
    }
}
