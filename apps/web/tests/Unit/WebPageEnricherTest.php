<?php

namespace Tests\Unit;

use App\Services\WebPageEnricher;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class WebPageEnricherTest extends TestCase
{
    public function test_parse_html_extracts_whatsapp_emails_bio_links_and_strips_scripts(): void
    {
        $html = <<<'HTML'
<!doctype html>
<html>
<head>
    <style>.hidden { display: none; }</style>
    <script>var secret = "ignore@example.com 08111111111";</script>
</head>
<body>
    <h1>Daftar Food Creator Bandung</h1>
    <p>1. Raka Kuliner — <a href="https://wa.me/6281234567890?text=Halo">WA Endorse</a> | <a href="mailto:raka@kulinerbdg.id">Email</a></p>
    <p>Link bio: https://linktr.ee/rakakuliner dan Instagram https://instagram.com/rakakuliner</p>
    <p>2. Sinta Bites — Hubungi 0819-8877-6655 atau admin@sintabites.com</p>
    <img src="avatar@2x.png" alt="logo" />
</body>
</html>
HTML;

        $enricher = new WebPageEnricher();
        $parsed = $enricher->parseHtml($html);

        $this->assertStringContainsString('Daftar Food Creator Bandung', $parsed['excerpt']);
        $this->assertStringNotContainsString('var secret', $parsed['excerpt']);
        $this->assertSame(['6281234567890', '6281988776655'], $parsed['contacts']['phones']);
        $this->assertSame(['raka@kulinerbdg.id', 'admin@sintabites.com'], $parsed['contacts']['emails']);
        $this->assertSame(['https://linktr.ee/rakakuliner'], $parsed['contacts']['bio_links']);
        $this->assertSame(['https://instagram.com/rakakuliner'], $parsed['contacts']['social_urls']);
    }

    public function test_skips_login_walled_domains_and_blocks_ssrf_targets(): void
    {
        $enricher = new WebPageEnricher();

        $this->assertFalse($enricher->isCrawlableUrl('https://www.instagram.com/kopinusantara/'));
        $this->assertFalse($enricher->isCrawlableUrl('https://tiktok.com/@foodie'));
        $this->assertFalse($enricher->isCrawlableUrl('https://www.linkedin.com/in/founder'));
        $this->assertFalse($enricher->isCrawlableUrl('https://example.com/catalog.pdf'));

        $this->assertFalse($enricher->isSafePublicUrl('http://127.0.0.1:8000/admin'));
        $this->assertFalse($enricher->isSafePublicUrl('http://169.254.169.254/latest/meta-data/'));
        $this->assertFalse($enricher->isSafePublicUrl('http://10.0.0.5/internal'));
        $this->assertFalse($enricher->isSafePublicUrl('http://localhost/test'));
        $this->assertFalse($enricher->isSafePublicUrl('file:///etc/passwd'));

        $this->assertTrue($enricher->isCrawlableUrl('https://linktr.ee/bandungcreators'));
    }

    public function test_enrich_search_results_fetches_crawlable_pages_in_parallel(): void
    {
        Http::fake([
            'blogkuliner.test/*' => Http::response(
                '<html><body><h2>5 Food Vlogger Bandung</h2><p>Budi (@budimakan) WA: 081322223333</p></body></html>',
                200,
                ['Content-Type' => 'text/html']
            ),
        ]);

        $enricher = new WebPageEnricher();

        $enriched = $enricher->enrichSearchResults([
            [
                'title' => 'Instagram Budi',
                'link' => 'https://instagram.com/budimakan',
                'snippet' => 'Food vlogger',
            ],
            [
                'title' => '5 Food Vlogger Bandung',
                'link' => 'https://blogkuliner.test/vlogger-bandung',
                'snippet' => 'Artikel kuliner Bandung...',
            ],
        ]);

        $this->assertArrayNotHasKey('page_excerpt', $enriched[0]);
        $this->assertStringContainsString('Budi (@budimakan)', $enriched[1]['page_excerpt']);
        $this->assertSame(['6281322223333'], $enriched[1]['found_contacts']['phones']);
    }

    public function test_enrich_missing_contacts_follows_bio_link_and_ignores_directory_mixup(): void
    {
        Http::fake([
            'linktr.ee/creator_a' => Http::response(
                '<html><body><a href="https://wa.me/6285511112222">Business WA</a><a href="mailto:hi@creatora.id">Email</a></body></html>',
                200,
                ['Content-Type' => 'text/html']
            ),
            'directory.test/list' => Http::response(
                '<html><body>08111111111 08222222222 08333333333 08444444444</body></html>',
                200,
                ['Content-Type' => 'text/html']
            ),
        ]);

        $enricher = new WebPageEnricher();

        $leads = $enricher->enrichMissingContacts([
            [
                'name' => 'Creator A',
                'phone_raw' => null,
                'phone_wa' => null,
                'website' => 'https://linktr.ee/creator_a',
                'meta' => [
                    'contact_url' => 'https://linktr.ee/creator_a',
                    'email' => null,
                ],
            ],
            [
                'name' => 'Creator B',
                'phone_raw' => null,
                'phone_wa' => null,
                'website' => 'https://directory.test/list',
                'meta' => [
                    'contact_url' => null,
                    'source_url' => 'https://directory.test/list',
                    'email' => null,
                ],
            ],
        ]);

        $this->assertSame('6285511112222', $leads[0]['phone_wa']);
        $this->assertSame('hi@creatora.id', $leads[0]['meta']['email']);

        // Directory with >3 numbers should not arbitrarily assign someone else's phone
        $this->assertNull($leads[1]['phone_wa']);
    }
}
