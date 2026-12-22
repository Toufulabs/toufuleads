<?php

namespace App\Services;

use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Throwable;

class WebPageEnricher
{
    private const MAX_BODY_BYTES = 1500000;
    private const MAX_EXCERPT_CHARS = 3500;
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
    public function enrichSearchResults(array $results, int $maxPages = 8): array
    {
        if ($results === [] || $maxPages <= 0) {
            return $results;
        }

        $candidates = [];

        foreach ($results as $index => $row) {
            $link = trim((string) ($row['link'] ?? ''));

            if (! $this->isCrawlableUrl($link)) {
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
        $selected = array_slice($candidates, 0, $maxPages);

        $pages = $this->fetchPages(array_column($selected, 'url'), 4);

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
                $leads[$index]['phone_wa'] = PhoneNormalizer::normalize($firstPhone);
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
    public function parseHtml(string $html): array
    {
        $html = mb_substr($html, 0, self::MAX_BODY_BYTES, 'UTF-8');

        $contacts = $this->extractContactsFromHtml($html);
        $excerpt = $this->htmlToCleanText($html, self::MAX_EXCERPT_CHARS);

        return [
            'excerpt' => $excerpt,
            'contacts' => $contacts,
        ];
    }

    public function isCrawlableUrl(string $url): bool
    {
        if ($url === '' || ! $this->isSafePublicUrl($url)) {
            return false;
        }

        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        $host = (string) preg_replace('/^www\./', '', $host);

        if ($this->hostMatchesAny($host, self::WALLED_HOSTS)) {
            return false;
        }

        $path = strtolower((string) parse_url($url, PHP_URL_PATH));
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
        $host = strtolower((string) ($parts['host'] ?? ''));

        if (! in_array($scheme, ['http', 'https'], true) || $host === '') {
            return false;
        }

        if (
            $host === 'localhost'
            || str_ends_with($host, '.localhost')
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.internal')
        ) {
            return false;
        }

        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            return filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
        }

        $resolved = gethostbyname($host);
        if ($resolved !== $host && filter_var($resolved, FILTER_VALIDATE_IP) !== false) {
            return filter_var($resolved, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
        }

        return true;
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

        foreach ($urls as $url) {
            $response = $responses[$url] ?? null;

            if (! $response instanceof Response || ! $response->successful()) {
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

            $body = (string) $response->body();
            if (trim($body) === '') {
                continue;
            }

            try {
                $parsed[$url] = $this->parseHtml($body);
            } catch (Throwable) {
                continue;
            }
        }

        return $parsed;
    }

    /**
     * @return array{phones: array<int, string>, emails: array<int, string>, bio_links: array<int, string>, social_urls: array<int, string>}
     */
    private function extractContactsFromHtml(string $html): array
    {
        $phones = [];
        $seenPhones = [];

        $addPhone = function (string $raw) use (&$phones, &$seenPhones): void {
            $normalized = PhoneNormalizer::normalize($raw);
            if ($normalized !== null && ! isset($seenPhones[$normalized])) {
                $seenPhones[$normalized] = true;
                $phones[] = $normalized;
            }
        };

        // 1. Explicit WhatsApp links inside HTML attributes or text.
        if (preg_match_all('/(?:api\.whatsapp\.com\/send\?[^"\'\s<>]*?phone=|wa\.me\/)(\+?\d[\d\-\s]{7,18})/i', $html, $waMatches)) {
            foreach ($waMatches[1] as $match) {
                $addPhone($match);
            }
        }

        $cleanText = $this->htmlToCleanText($html, 50000);

        // 2. Visible Indonesian mobile/WhatsApp numbers in cleaned text.
        if (preg_match_all('/(?<!\d)(?:\+?62|0)8\d{1,3}[\s\-\.]?\d{3,4}[\s\-\.]?\d{2,5}(?!\d)/', $cleanText, $phoneMatches)) {
            foreach ($phoneMatches[0] as $match) {
                $addPhone($match);
                if (count($phones) >= 10) {
                    break;
                }
            }
        }

        // 3. Public emails from mailto links or visible page text.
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

        if (preg_match_all('/\b([a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,12})\b/i', $cleanText, $emailMatches)) {
            foreach ($emailMatches[1] as $match) {
                $addEmail($match);
                if (count($emails) >= 10) {
                    break;
                }
            }
        }

        // 4. Bio aggregator links (Linktree, Lynk.id, Beacons, etc.).
        $bioLinks = [];
        if (preg_match_all('/(?:https?:\/\/)?(?:linktr\.ee|lynk\.id|beacons\.ai|s\.id|bio\.link|taplink\.cc|msha\.ke)\/[a-z0-9._\-]+/i', $html, $bioMatches)) {
            foreach ($bioMatches[0] as $rawBio) {
                $bioUrl = preg_match('/^https?:\/\//i', $rawBio) ? $rawBio : 'https://'.$rawBio;
                $bioUrl = rtrim($bioUrl, '/.');
                if (! in_array($bioUrl, $bioLinks, true)) {
                    $bioLinks[] = $bioUrl;
                }
                if (count($bioLinks) >= 8) {
                    break;
                }
            }
        }

        // 5. Social profile URLs referenced inside articles or bio pages.
        $socialUrls = [];
        if (preg_match_all('/https?:\/\/(?:www\.)?(?:instagram\.com|tiktok\.com|linkedin\.com\/in)\/(?!p\/|reel\/|reels\/|explore\/|accounts\/|share\/|tag\/|search\b)(@?[a-z0-9._\-]{2,50})/i', $html, $socialMatches)) {
            foreach ($socialMatches[0] as $rawSocial) {
                $cleanSocial = rtrim($rawSocial, '/.');
                if (! in_array($cleanSocial, $socialUrls, true)) {
                    $socialUrls[] = $cleanSocial;
                }
                if (count($socialUrls) >= 10) {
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

    private function htmlToCleanText(string $html, int $maxChars): string
    {
        $stripped = (string) preg_replace(
            '/<(script|style|noscript|svg|iframe|canvas)\b[^>]*>.*?<\/\1>/is',
            ' ',
            $html
        );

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
}
