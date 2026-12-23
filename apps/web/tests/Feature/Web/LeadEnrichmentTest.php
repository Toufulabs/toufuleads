<?php

namespace Tests\Feature\Web;

use App\Models\Campaign;
use App\Models\Lead;
use App\Models\User;
use App\Models\UserAiSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class LeadEnrichmentTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.gemini.api_key' => null,
            'services.serper.api_key' => null,
            'services.tavily.api_key' => null,
        ]);
    }

    public function test_guests_cannot_enrich_and_users_cannot_enrich_other_users_leads(): void
    {
        $this->postJson('/leads/enrich', ['ids' => [1]])->assertUnauthorized();

        $owner = User::factory()->create();
        $other = User::factory()->create();

        $campaign = Campaign::create([
            'user_id' => $owner->id,
            'name' => 'Owner DB',
            'mode' => 'ai',
            'status' => 'active',
        ]);

        $lead = Lead::create([
            'user_id' => $owner->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ai:web:owner-lead',
            'name' => 'Owner Lead',
            'status' => 'cold',
            'entity_type' => 'person',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
        ]);

        $this->actingAs($other)
            ->postJson('/leads/enrich', ['ids' => [$lead->id]])
            ->assertForbidden();
    }

    public function test_enrich_rejects_batches_over_10_leads(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson('/leads/enrich', ['ids' => range(1, 11)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('ids');
    }

    public function test_waterfall_hop1_crawls_direct_profile_and_hop2_finds_targeted_person_email(): void
    {
        $user = User::factory()->create();
        UserAiSetting::create([
            'user_id' => $user->id,
            'web_search_provider' => UserAiSetting::SEARCH_SERPER,
            'web_search_api_key' => 'serper-test-key',
        ]);

        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Dosen UPI',
            'mode' => 'ai',
            'status' => 'active',
        ]);

        // Lead A has a direct profile URL (Hop 1 should solve it without Serper)
        $leadA = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ai:web:dr-maulana',
            'name' => 'Dr. Maulana, M.Pd.',
            'status' => 'warm',
            'notes' => 'Keep my CRM note',
            'entity_type' => 'person',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'website' => 'https://pgsd-sumedang.upi.edu/dosen',
            'meta' => [
                'role_or_type' => 'Dosen',
                'company_or_org' => 'UPI Sumedang',
                'contact_url' => 'https://pgsd-sumedang.upi.edu/dosen/maulana',
                'source_url' => 'https://pgsd-sumedang.upi.edu/dosen',
            ],
        ]);

        // Lead B has no direct profile URL -> Hop 2 runs targeted Serper lookup & rejects generic office emails
        $leadB = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ai:web:irena-novarlia',
            'name' => 'Dr. Irena Novarlia',
            'status' => 'cold',
            'entity_type' => 'person',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'website' => 'https://kd-sumedang.upi.edu/dosen',
            'meta' => [
                'role_or_type' => 'Dosen',
                'company_or_org' => 'UPI Sumedang',
                'source_url' => 'https://kd-sumedang.upi.edu/dosen',
            ],
        ]);

        Http::fake([
            'pgsd-sumedang.upi.edu/dosen/maulana' => Http::response(
                '<html><body><h1>Dr. Maulana, M.Pd.</h1><p>Email: <a href="mailto:maulana@upi.edu">maulana@upi.edu</a> | WA: 081234561111</p></body></html>',
                200,
                ['Content-Type' => 'text/html']
            ),
            'google.serper.dev/*' => Http::response([
                'organic' => [
                    [
                        'title' => 'Irena Novarlia - SINTA / UPI',
                        'link' => 'https://profil-dosen.test/irena-novarlia',
                        'snippet' => 'Dr. Irena Novarlia - Universitas Pendidikan Indonesia.',
                    ],
                ],
            ], 200),
            'profil-dosen.test/irena-novarlia' => Http::response(
                '<html><body><p>Dr. Irena Novarlia. Admin kantor: dirkamda_sumedang@upi.edu. Email pribadi: irena.novarlia@upi.edu</p></body></html>',
                200,
                ['Content-Type' => 'text/html']
            ),
        ]);

        $this->actingAs($user)
            ->postJson('/leads/enrich', [
                'ids' => [$leadA->id, $leadB->id],
            ])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('processed', 2)
            ->assertJsonPath('found_count', 2)
            ->assertJsonPath('not_found_count', 0);

        $leadA->refresh();
        $this->assertSame('6281234561111', $leadA->phone_wa);
        $this->assertSame('maulana@upi.edu', $leadA->meta['email']);
        $this->assertSame('found', $leadA->meta['enrichment_status']);
        $this->assertSame('profile_page', $leadA->meta['enrichment_source']);
        $this->assertSame('warm', $leadA->status);
        $this->assertSame('Keep my CRM note', $leadA->notes);

        $leadB->refresh();
        // Generic dirkamda_sumedang@upi.edu must be ignored in favor of personal irena.novarlia@upi.edu
        $this->assertSame('irena.novarlia@upi.edu', $leadB->meta['email']);
        $this->assertSame('found', $leadB->meta['enrichment_status']);
        $this->assertSame('web_lookup', $leadB->meta['enrichment_source']);
    }

    public function test_enrich_upgrades_aggregator_website_and_probes_official_contact_page_and_footer(): void
    {
        $user = User::factory()->create();
        UserAiSetting::create([
            'user_id' => $user->id,
            'web_search_provider' => UserAiSetting::SEARCH_SERPER,
            'web_search_api_key' => 'serper-test-key',
        ]);

        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Agencies',
            'mode' => 'ai',
            'status' => 'active',
        ]);

        // Extracted from slice.id listicle and tagged 'person' with company_or_org = name
        $agency = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ai:web:sasana-digital',
            'name' => 'Sasana Digital',
            'status' => 'cold',
            'entity_type' => 'person',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'website' => 'https://slice.id/blog/12-digital-marketing-agency-bandung',
            'meta' => [
                'role_or_type' => 'Digital Marketing Agency',
                'company_or_org' => 'Sasana Digital',
                'source_url' => 'https://slice.id/blog/12-digital-marketing-agency-bandung',
            ],
        ]);

        Http::fake([
            'google.serper.dev/*' => Http::response([
                'organic' => [[
                    'title' => 'Sasana Digital - Digital Marketing Agency Bandung',
                    'link' => 'https://sasanadigital.com/',
                    'snippet' => 'Solusi digital marketing Bandung.',
                ]],
            ], 200),
            'sasanadigital.com/' => Http::response(
                '<html><body><h1>Sasana Digital</h1><a href="/hubungi-kami">Hubungi Kami</a></body></html>',
                200,
                ['Content-Type' => 'text/html']
            ),
            'sasanadigital.com/hubungi-kami' => Http::response(
                '<html><body><footer><a href="https://wa.me/6281122334455">Chat WA</a><a href="mailto:hello@sasanadigital.com">Email</a></footer></body></html>',
                200,
                ['Content-Type' => 'text/html']
            ),
        ]);

        $this->actingAs($user)
            ->postJson('/leads/enrich', ['ids' => [$agency->id]])
            ->assertOk()
            ->assertJsonPath('found_count', 1);

        $agency->refresh();
        $this->assertSame('6281122334455', $agency->phone_wa);
        $this->assertSame('hello@sasanadigital.com', $agency->meta['email']);
        $this->assertSame('https://sasanadigital.com', $agency->website);
    }

    public function test_enrich_reports_not_found_when_creator_only_has_existing_handle_and_no_new_contact(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Creators',
            'mode' => 'ai',
            'status' => 'active',
        ]);

        $creator = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ai:web:portfolio-ananda',
            'name' => 'Ananda Rakha',
            'status' => 'cold',
            'entity_type' => 'creator',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'website' => 'https://linktr.ee/anandarakha',
            'meta' => [
                'platform' => 'web',
                'handle' => 'portfolio_anandarakha',
                'source_url' => 'https://linktr.ee/anandarakha',
            ],
        ]);

        Http::fake([
            '*' => Http::response('<html><body><p>Portfolio only, no phone or email.</p></body></html>', 200, ['Content-Type' => 'text/html']),
        ]);

        $this->actingAs($user)
            ->postJson('/leads/enrich', ['ids' => [$creator->id]])
            ->assertOk()
            ->assertJsonPath('found_count', 0)
            ->assertJsonPath('not_found_count', 1);

        $creator->refresh();
        $this->assertSame('not_found', $creator->meta['enrichment_status']);
    }

    public function test_enrich_follows_linktree_hop1_when_website_equals_source_url_and_uses_reader_on_429(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Video Editors',
            'mode' => 'ai',
            'status' => 'active',
        ]);

        $creator = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ai:web:tkae24',
            'name' => 'Cinematographer | Video Editor Official: Instagram, X, Facebook',
            'status' => 'cold',
            'entity_type' => 'creator',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'website' => 'https://linktr.ee/tkae24',
            'meta' => [
                'platform' => 'web',
                'handle' => 'tkae24',
                'source_url' => 'https://linktr.ee/tkae24',
            ],
        ]);

        $readerMarkdown = <<<'MD'
Title: Cinematographer | Video Editor Official | Linktree

URL Source: https://linktr.ee/tkae24

Markdown Content:
# Cinematographer | Video Editor
Explore @tkae24 links.
[WhatsApp](https://api.whatsapp.com/send?phone=263786273957 "WhatsApp")
MD;

        Http::fake([
            'r.jina.ai/*' => Http::response($readerMarkdown, 200, ['Content-Type' => 'text/plain']),
            'linktr.ee/tkae24' => Http::response('', 429),
        ]);

        $this->actingAs($user)
            ->postJson('/leads/enrich', ['ids' => [$creator->id]])
            ->assertOk()
            ->assertJsonPath('found_count', 1)
            ->assertJsonPath('not_found_count', 0);

        $creator->refresh();
        $this->assertSame('263786273957', $creator->phone_wa);
        $this->assertSame('found', $creator->meta['enrichment_status']);
        $this->assertSame('profile_page', $creator->meta['enrichment_source']);
    }

    public function test_enrich_does_not_report_found_when_only_same_linktree_or_social_link_exists(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Test DB',
            'mode' => 'ai',
            'status' => 'active',
        ]);

        $creator = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ai:web:jesicaprameswari',
            'name' => 'jesicaprameswari Official: Instagram',
            'status' => 'cold',
            'entity_type' => 'creator',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'website' => 'https://linktr.ee/jesicaprameswari',
            'meta' => [
                'handle' => 'jesicaprameswari',
                'source_url' => 'https://linktr.ee/jesicaprameswari',
            ],
        ]);

        $portfolioOnlyHtml = <<<'HTML'
<html><body>
    <h1>@jesicaprameswari</h1>
    <p>*Videographer *Video Editor</p>
    <a href="https://www.youtube.com/watch?v=UBaT3vA9g24">Showreel</a>
    <a href="https://www.instagram.com/reel/C1JBKmMpT41/">Reel</a>
    <a href="https://linktr.ee/jesicaprameswari">Share Linktree</a>
</body></html>
HTML;

        Http::fake([
            'linktr.ee/jesicaprameswari' => Http::response($portfolioOnlyHtml, 200, ['Content-Type' => 'text/html']),
            '*' => Http::response('', 200),
        ]);

        $this->actingAs($user)
            ->postJson('/leads/enrich', ['ids' => [$creator->id]])
            ->assertOk()
            ->assertJsonPath('found_count', 0)
            ->assertJsonPath('not_found_count', 1);

        $creator->refresh();
        $this->assertNull($creator->phone_wa);
        $this->assertArrayNotHasKey('email', $creator->meta);
        $this->assertSame('not_found', $creator->meta['enrichment_status']);
    }

    public function test_enrich_google_maps_lead_probes_contact_page_in_hop1_and_uses_city_hint_in_hop2(): void
    {
        $user = User::factory()->create();
        UserAiSetting::create([
            'user_id' => $user->id,
            'web_search_provider' => UserAiSetting::SEARCH_SERPER,
            'web_search_api_key' => 'serper-test-key',
        ]);

        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Coffee Shop · Bandung',
            'mode' => Lead::SOURCE_GOOGLE_MAPS,
            'status' => 'active',
        ]);

        $mapsWithSite = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ChIJ-kopinako',
            'name' => 'Kopi Nako Bandung',
            'category' => 'Coffee Shop',
            'status' => 'cold',
            'entity_type' => Lead::ENTITY_BUSINESS,
            'source_type' => Lead::SOURCE_GOOGLE_MAPS,
            'website' => 'https://kopinako.id',
            'google_maps_url' => 'https://www.google.com/maps/place/kopinako',
        ]);

        $mapsNoSite = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ChIJ-bragabrew',
            'name' => 'Braga Brew Coffee',
            'category' => 'Coffee Shop',
            'address' => 'Jl. Braga No. 10, Sumur Bandung, Bandung, Jawa Barat 40111',
            'status' => 'cold',
            'entity_type' => Lead::ENTITY_BUSINESS,
            'source_type' => Lead::SOURCE_GOOGLE_MAPS,
            'google_maps_url' => 'https://www.google.com/maps/place/bragabrew',
        ]);

        Http::fake([
            'kopinako.id/hubungi-kami' => Http::response(
                '<html><body><a href="https://wa.me/6281122003344">WA</a><a href="mailto:halo@kopinako.id">Email</a></body></html>',
                200,
                ['Content-Type' => 'text/html']
            ),
            'kopinako.id*' => Http::response('<html><body><h1>Kopi Nako</h1></body></html>', 200, ['Content-Type' => 'text/html']),
            'google.serper.dev/*' => Http::response([
                'organic' => [[
                    'title' => 'Braga Brew Bandung WA',
                    'link' => 'https://bragabrew.id/kontak',
                    'snippet' => 'Braga Brew Coffee Bandung WA 081911223344.',
                ]],
            ], 200),
            'bragabrew.id/*' => Http::response('<html><body><p>Braga Brew Coffee WA: 081911223344</p></body></html>', 200, ['Content-Type' => 'text/html']),
        ]);

        $this->actingAs($user)
            ->postJson('/leads/enrich', ['ids' => [$mapsWithSite->id, $mapsNoSite->id]])
            ->assertOk()
            ->assertJsonPath('found_count', 2);

        Http::assertSent(function ($request): bool {
            if (! str_contains($request->url(), 'google.serper.dev')) {
                return false;
            }

            return str_contains($request->body(), 'Braga Brew Coffee Bandung');
        });

        $mapsWithSite->refresh();
        $this->assertSame('6281122003344', $mapsWithSite->phone_wa);
        $this->assertSame('halo@kopinako.id', $mapsWithSite->meta['email']);
        $this->assertSame('profile_page', $mapsWithSite->meta['enrichment_source']);

        $mapsNoSite->refresh();
        $this->assertSame('6281911223344', $mapsNoSite->phone_wa);
    }
}
