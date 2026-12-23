<?php

namespace Tests\Feature\Web;

use App\Models\Campaign;
use App\Models\Lead;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class DashboardAndCampaignsTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_are_redirected_from_protected_routes(): void
    {
        $this->get('/dashboard')->assertRedirect('/login');
        $this->get('/campaigns')->assertRedirect('/login');
        $this->get('/dashboard/export')->assertRedirect('/login');
        $this->postJson('/dashboard/extension-token')->assertUnauthorized();
    }

    public function test_login_and_register_pages_render_and_authenticate_users(): void
    {
        $this->get('/login')->assertOk()->assertInertia(
            fn (Assert $page) => $page->component('Auth/Login')
        );

        $this->get('/register')->assertOk()->assertInertia(
            fn (Assert $page) => $page->component('Auth/Register')
        );

        $this->post('/register', [
            'name' => 'Siti Aminah',
            'email' => 'siti@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ])->assertRedirect('/onboarding');

        $this->assertAuthenticated();

        $this->post('/logout')->assertRedirect('/login');
        $this->assertGuest();

        $this->post('/login', [
            'email' => 'siti@example.com',
            'password' => 'password123',
        ])->assertRedirect('/discover');

        $this->assertAuthenticated();
    }

    public function test_dashboard_renders_user_leads_stats_and_filters(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $campaignA = Campaign::create(['user_id' => $user->id, 'name' => 'Dental Jakarta']);
        $campaignB = Campaign::create(['user_id' => $user->id, 'name' => 'Cafe Bandung']);
        $otherCampaign = Campaign::create(['user_id' => $otherUser->id, 'name' => 'Other']);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaignA->id,
            'place_id' => 'p-1',
            'name' => 'Klinik Senyum',
            'category' => 'Dentist',
            'address' => 'Jakarta Selatan',
            'phone_raw' => '081234567890',
            'phone_wa' => '6281234567890',
            'status' => 'hot',
        ]);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaignB->id,
            'place_id' => 'p-2',
            'name' => 'Kopi Dago',
            'category' => 'Cafe',
            'address' => 'Bandung',
            'phone_raw' => '(022) 555-1234',
            'phone_wa' => null,
            'status' => 'cold',
        ]);

        Lead::create([
            'user_id' => $otherUser->id,
            'campaign_id' => $otherCampaign->id,
            'place_id' => 'p-3',
            'name' => 'Secret Lead',
            'status' => 'hot',
        ]);

        $this->actingAs($user)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard')
                ->where('stats.total', 2)
                ->where('stats.wa', 1)
                ->where('stats.hot', 1)
                ->has('leads.data', 2)
                ->has('campaigns', 2)
            );

        $this->actingAs($user)
            ->get('/dashboard?search=Senyum&status=hot&wa_only=1&campaign_id='.$campaignA->id)
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard')
                ->has('leads.data', 1)
                ->where('leads.data.0.name', 'Klinik Senyum')
            );
    }

    public function test_dashboard_exposes_resolved_campaign_schemas(): void
    {
        $user = User::factory()->create();

        Campaign::create([
            'user_id' => $user->id,
            'name' => 'KOL Test',
            'schema' => [
                ['key' => 'platform', 'label' => 'Platform', 'type' => 'badge'],
                ['key' => 'handle', 'label' => 'Handle', 'type' => 'text'],
            ],
        ]);
        Campaign::create([
            'user_id' => $user->id,
            'name' => 'Legacy Maps',
        ]);

        $this->actingAs($user)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard')
                ->has('campaigns', 2)
                ->where('campaigns.0.name', 'KOL Test')
                ->where('campaigns.0.schema.0.key', 'platform')
                ->where('campaigns.0.schema.0.type', 'badge')
                ->where('campaigns.0.schema.1.key', 'handle')
                ->where('campaigns.1.name', 'Legacy Maps')
                ->where('campaigns.1.schema.0.key', 'category')
                ->where('campaigns.1.schema.0.label', 'Category')
                ->where('campaigns.1.schema.0.type', 'badge')
                ->where('campaigns.1.schema.1.key', 'rating')
                ->where('campaigns.1.schema.2.key', 'address')
            );
    }

    public function test_campaign_schema_resolver_falls_back_caps_columns_and_sanitizes_types(): void
    {
        $legacy = new Campaign(['name' => 'Legacy']);
        $this->assertSame(Campaign::DEFAULT_SCHEMA, $legacy->resolvedSchema());

        $campaign = new Campaign([
            'schema' => [
                ['key' => 'a', 'label' => 'A', 'type' => 'text'],
                ['key' => 'b', 'label' => 'B', 'type' => 'number'],
                ['key' => 'c', 'label' => 'C', 'type' => 'badge'],
                ['key' => 'd', 'label' => 'D', 'type' => 'url'],
                ['key' => 'e', 'label' => 'E', 'type' => 'text'],
            ],
        ]);
        $resolved = $campaign->resolvedSchema();
        $this->assertCount(4, $resolved);
        $this->assertSame('D', $resolved[3]['label']);

        $sanitized = new Campaign([
            'schema' => [
                ['key' => 'x', 'label' => 'X', 'type' => 'weird'],
                ['key' => '', 'label' => 'Empty', 'type' => 'text'],
            ],
        ]);
        $this->assertCount(1, $sanitized->resolvedSchema());
        $this->assertSame('text', $sanitized->resolvedSchema()[0]['type']);
    }

    public function test_user_can_update_own_lead_stage_and_notes_and_cannot_update_others(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $campaign = Campaign::create(['user_id' => $user->id, 'name' => 'Clinic']);
        $otherCampaign = Campaign::create(['user_id' => $otherUser->id, 'name' => 'Other']);

        $lead = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'p-own',
            'name' => 'Own Lead',
            'status' => 'cold',
        ]);

        $otherLead = Lead::create([
            'user_id' => $otherUser->id,
            'campaign_id' => $otherCampaign->id,
            'place_id' => 'p-other',
            'name' => 'Other Lead',
            'status' => 'cold',
        ]);

        $this->actingAs($user)
            ->patch("/leads/{$lead->id}", [
                'status' => 'hot',
                'notes' => 'Replied on WhatsApp, schedule demo Friday.',
            ])
            ->assertRedirect();

        $lead->refresh();
        $this->assertSame('hot', $lead->status);
        $this->assertSame('Replied on WhatsApp, schedule demo Friday.', $lead->notes);

        $this->actingAs($user)
            ->patch("/leads/{$otherLead->id}", ['status' => 'warm'])
            ->assertForbidden();
    }

    public function test_extension_token_endpoint_mints_working_sanctum_token(): void
    {
        $user = User::factory()->create([
            'name' => 'Budi',
            'email' => 'budi@example.com',
        ]);

        $response = $this->actingAs($user)
            ->postJson('/dashboard/extension-token');

        $response->assertOk()
            ->assertJsonStructure(['token', 'apiBaseUrl', 'user' => ['id', 'name', 'email']])
            ->assertJsonPath('user.email', 'budi@example.com');

        $plainTextToken = $response->json('token');
        $this->assertNotEmpty($plainTextToken);

        $this->withToken($plainTextToken)
            ->getJson('/api/v1/user/verify')
            ->assertOk()
            ->assertJsonPath('authenticated', true)
            ->assertJsonPath('user.id', $user->id);
    }

    public function test_csv_export_respects_filters_and_user_ownership(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $campaign = Campaign::create(['user_id' => $user->id, 'name' => 'Dentist']);
        $otherCampaign = Campaign::create(['user_id' => $otherUser->id, 'name' => 'Other']);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'p-hot-wa',
            'name' => 'Klinik Harapan',
            'phone_raw' => '0812-3456-7890',
            'phone_wa' => '6281234567890',
            'status' => 'hot',
        ]);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'p-cold-landline',
            'name' => 'Klinik Lama',
            'phone_raw' => '(021) 555-1234',
            'phone_wa' => null,
            'status' => 'cold',
        ]);

        Lead::create([
            'user_id' => $otherUser->id,
            'campaign_id' => $otherCampaign->id,
            'place_id' => 'p-other-hot',
            'name' => 'Foreign Klinik',
            'phone_wa' => '628999999999',
            'status' => 'hot',
        ]);

        $response = $this->actingAs($user)
            ->get('/dashboard/export?status=hot&wa_only=1');

        $response->assertOk();
        $this->assertStringContainsString('text/csv', (string) $response->headers->get('Content-Type'));

        $csv = $response->streamedContent();
        $this->assertStringContainsString('Klinik Harapan', $csv);
        $this->assertStringContainsString('6281234567890', $csv);
        $this->assertStringNotContainsString('Klinik Lama', $csv);
        $this->assertStringNotContainsString('Foreign Klinik', $csv);
    }

    public function test_campaigns_page_shows_stage_breakdowns_and_supports_create_and_status_toggle(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $this->actingAs($user)
            ->post('/campaigns', [
                'name' => 'Barbershop Surabaya',
                'keyword' => 'barbershop',
                'location' => 'Surabaya',
            ])
            ->assertRedirect();

        $campaign = Campaign::query()->where('user_id', $user->id)->firstOrFail();

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'b-1',
            'name' => 'Barber 1',
            'status' => 'cold',
        ]);
        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'b-2',
            'name' => 'Barber 2',
            'status' => 'warm',
        ]);
        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'b-3',
            'name' => 'Barber 3',
            'status' => 'hot',
        ]);

        $this->actingAs($user)
            ->get('/campaigns')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Campaigns/Index')
                ->has('campaigns', 1)
                ->where('campaigns.0.total_leads_count', 3)
                ->where('campaigns.0.cold_leads_count', 1)
                ->where('campaigns.0.warm_leads_count', 1)
                ->where('campaigns.0.hot_leads_count', 1)
            );

        $this->actingAs($user)
            ->patch("/campaigns/{$campaign->id}", ['status' => 'paused'])
            ->assertRedirect();

        $this->assertSame('paused', $campaign->fresh()->status);

        $otherCampaign = Campaign::create(['user_id' => $otherUser->id, 'name' => 'Other']);
        $this->actingAs($user)
            ->patch("/campaigns/{$otherCampaign->id}", ['status' => 'archived'])
            ->assertForbidden();
    }

    public function test_user_can_delete_own_leads_and_bulk_delete_without_affecting_other_users(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $campaign = Campaign::create(['user_id' => $user->id, 'name' => 'My Campaign']);
        $otherCampaign = Campaign::create(['user_id' => $otherUser->id, 'name' => 'Other Campaign']);

        $lead1 = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'd-1',
            'name' => 'Lead 1',
        ]);
        $lead2 = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'd-2',
            'name' => 'Lead 2',
        ]);
        $lead3 = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'd-3',
            'name' => 'Lead 3',
        ]);
        $otherLead = Lead::create([
            'user_id' => $otherUser->id,
            'campaign_id' => $otherCampaign->id,
            'place_id' => 'd-other',
            'name' => 'Other Lead',
        ]);

        $this->actingAs($user)
            ->delete("/leads/{$lead1->id}")
            ->assertRedirect();
        $this->assertDatabaseMissing('leads', ['id' => $lead1->id]);

        $this->actingAs($user)
            ->delete("/leads/{$otherLead->id}")
            ->assertForbidden();
        $this->assertDatabaseHas('leads', ['id' => $otherLead->id]);

        $this->actingAs($user)
            ->post('/leads/bulk-destroy', [
                'ids' => [$lead2->id, $lead3->id, $otherLead->id],
            ])
            ->assertRedirect();

        $this->assertDatabaseMissing('leads', ['id' => $lead2->id]);
        $this->assertDatabaseMissing('leads', ['id' => $lead3->id]);
        $this->assertDatabaseHas('leads', ['id' => $otherLead->id]);
    }

    public function test_user_can_delete_own_campaign_and_cannot_delete_others(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $campaign = Campaign::create(['user_id' => $user->id, 'name' => 'Delete Me']);
        $otherCampaign = Campaign::create(['user_id' => $otherUser->id, 'name' => 'Keep Me']);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'c-1',
            'name' => 'Cascade Lead',
        ]);

        $this->actingAs($user)
            ->delete("/campaigns/{$otherCampaign->id}")
            ->assertForbidden();

        $this->actingAs($user)
            ->delete("/campaigns/{$campaign->id}")
            ->assertRedirect();

        $this->assertDatabaseMissing('campaigns', ['id' => $campaign->id]);
        $this->assertDatabaseMissing('leads', ['place_id' => 'c-1']);
        $this->assertDatabaseHas('campaigns', ['id' => $otherCampaign->id]);
    }

    public function test_dashboard_no_website_filter_pipeline_view_and_export(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create(['user_id' => $user->id, 'name' => 'web dev resto']);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'nw-1',
            'name' => 'Warung Tanpa Web',
            'phone_wa' => '628111111111',
            'website' => null,
            'status' => 'cold',
        ]);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'nw-2',
            'name' => 'Resto Kosong Web',
            'phone_wa' => '628222222222',
            'website' => '',
            'status' => 'warm',
        ]);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'has-web',
            'name' => 'Kafe Sudah Ada Web',
            'phone_wa' => '628333333333',
            'website' => 'https://kafe.example.com',
            'status' => 'hot',
        ]);

        $this->actingAs($user)
            ->get('/dashboard?no_website=1&wa_only=1')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard')
                ->where('filters.no_website', true)
                ->has('leads.data', 2)
            );

        $this->actingAs($user)
            ->get('/dashboard?view=pipeline&status=cold')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard')
                ->where('filters.view', 'pipeline')
                ->has('pipelineLeads', 3)
            );

        $csvResponse = $this->actingAs($user)
            ->get('/dashboard/export?wa_only=1&no_website=1');

        $csvResponse->assertOk();
        $csv = $csvResponse->streamedContent();
        $this->assertStringContainsString('Warung Tanpa Web', $csv);
        $this->assertStringContainsString('Resto Kosong Web', $csv);
        $this->assertStringNotContainsString('Kafe Sudah Ada Web', $csv);
    }

    public function test_multi_database_and_multi_format_exports_work(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $dbCoffee = Campaign::create(['user_id' => $user->id, 'name' => 'Coffee Shop']);
        $dbDental = Campaign::create(['user_id' => $user->id, 'name' => 'Klinik Gigi']);
        $dbForeign = Campaign::create(['user_id' => $otherUser->id, 'name' => 'Foreign DB']);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $dbCoffee->id,
            'place_id' => 'exp-coffee-1',
            'name' => 'Kopi Senja',
            'category' => 'Coffee shop',
            'address' => 'Jl. Braga No. 10',
            'phone_raw' => '0812-1111-2222',
            'phone_wa' => '6281211112222',
            'website' => 'https://kopisenja.id',
            'google_maps_url' => 'https://www.google.com/maps/place/?q=place_id:exp-coffee-1',
            'rating' => 4.8,
            'reviews_count' => 120,
            'status' => 'warm',
        ]);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $dbDental->id,
            'place_id' => 'exp-dental-1',
            'name' => 'Klinik Senyum',
            'phone_wa' => null,
            'status' => 'cold',
        ]);

        Lead::create([
            'user_id' => $otherUser->id,
            'campaign_id' => $dbForeign->id,
            'place_id' => 'exp-foreign-1',
            'name' => 'Foreign Business',
            'phone_wa' => '628999888777',
            'status' => 'hot',
        ]);

        // Preview count respects multi-database selection & user ownership
        $this->actingAs($user)
            ->getJson("/dashboard/export/preview?campaign_ids={$dbCoffee->id},{$dbForeign->id}")
            ->assertOk()
            ->assertJsonPath('count', 1);

        $this->actingAs($user)
            ->getJson("/dashboard/export/preview?campaign_ids={$dbCoffee->id},{$dbDental->id}")
            ->assertOk()
            ->assertJsonPath('count', 2);

        // JSON export respects database filter
        $jsonResp = $this->actingAs($user)
            ->get("/dashboard/export?format=json&campaign_ids={$dbCoffee->id}");
        $jsonResp->assertOk();
        $this->assertStringContainsString('application/json', (string) $jsonResp->headers->get('Content-Type'));
        $decoded = json_decode($jsonResp->streamedContent(), true);
        $this->assertSame(1, $decoded['total']);
        $this->assertSame('Kopi Senja', $decoded['leads'][0]['name']);
        $this->assertSame('https://wa.me/6281211112222', $decoded['leads'][0]['wa_url']);

        // XLSX export outputs valid zip-based OpenXML workbook
        $xlsxResp = $this->actingAs($user)
            ->get("/dashboard/export?format=xlsx&campaign_ids={$dbCoffee->id}");
        $xlsxResp->assertOk();
        $this->assertStringContainsString(
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            (string) $xlsxResp->headers->get('Content-Type'),
        );
        $xlsxBytes = $xlsxResp->streamedContent();
        $this->assertStringStartsWith('PK', $xlsxBytes);

        // PDF export outputs valid PDF document with logo, custom fonts, and direct links
        $pdfResp = $this->actingAs($user)
            ->get("/dashboard/export?format=pdf&locale=id&campaign_ids={$dbCoffee->id}");
        $pdfResp->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $pdfResp->headers->get('Content-Type'));
        $pdfBytes = $pdfResp->getContent();
        $this->assertStringStartsWith('%PDF-', $pdfBytes);
        $this->assertStringContainsString('wa.me/6281211112222', $pdfBytes);
    }

    public function test_ai_search_export_adapts_pdf_columns_and_streams_json_and_csv_fields(): void
    {
        $user = User::factory()->create();
        $aiCampaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Video Editors',
            'mode' => Campaign::MODE_KOL_CREATOR,
            'status' => 'active',
        ]);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $aiCampaign->id,
            'place_id' => 'ai:web:hanif',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'entity_type' => Lead::ENTITY_CREATOR,
            'name' => 'Hanif Alim',
            'category' => 'Video Editor',
            'phone_raw' => '081953676263',
            'phone_wa' => '6281953676263',
            'website' => 'https://linktr.ee/hanif.alim',
            'status' => 'cold',
            'meta' => [
                'email' => 'hanif@studio.id',
                'platform' => 'linktree',
                'handle' => 'hanif.alim',
                'company_or_org' => 'Alterra Indonesia',
                'source_url' => 'https://instagram.com/hanif.alim',
            ],
        ]);

        // JSON streams via chunk() with source_type and company_or_org
        $jsonResp = $this->actingAs($user)
            ->get("/dashboard/export?format=json&campaign_ids={$aiCampaign->id}")
            ->assertOk();
        $decoded = json_decode($jsonResp->streamedContent(), true);
        $this->assertSame(1, $decoded['total']);
        $this->assertSame(Lead::SOURCE_AI_WEB_SEARCH, $decoded['leads'][0]['source_type']);
        $this->assertSame('Alterra Indonesia', $decoded['leads'][0]['company_or_org']);
        $this->assertSame('hanif@studio.id', $decoded['leads'][0]['email']);

        // CSV includes WhatsApp (not WhatsApp (628)), Source Type, and Brand / Org
        $csv = $this->actingAs($user)
            ->get("/dashboard/export?format=csv&campaign_ids={$aiCampaign->id}")
            ->assertOk()
            ->streamedContent();
        $this->assertStringContainsString('WhatsApp', $csv);
        $this->assertStringNotContainsString('WhatsApp (628)', $csv);
        $this->assertStringContainsString('Source Type', $csv);
        $this->assertStringContainsString('Brand / Org', $csv);
        $this->assertStringContainsString('Alterra Indonesia', $csv);

        // PDF adapts to AI/Search leads (includes WA + mailto + distinct source links)
        $pdfBytes = $this->actingAs($user)
            ->get("/dashboard/export?format=pdf&locale=id&campaign_ids={$aiCampaign->id}")
            ->assertOk()
            ->getContent();
        $this->assertStringStartsWith('%PDF-', $pdfBytes);
        $this->assertStringContainsString('wa.me/6281953676263', $pdfBytes);
        $this->assertStringContainsString('mailto:hanif@studio.id', $pdfBytes);
    }

    public function test_creating_database_as_json_returns_campaign_id_for_extension_sync(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)
            ->postJson('/campaigns', [
                'name' => 'Coffee Shop · Bandung',
                'keyword' => 'coffee shop',
                'location' => 'Bandung',
                'open_in_dashboard' => true,
            ]);

        $response->assertCreated()
            ->assertJsonStructure([
                'campaign' => ['id', 'name', 'keyword', 'location', 'status'],
                'redirect_url',
            ])
            ->assertJsonPath('campaign.name', 'Coffee Shop · Bandung');

        $createdId = $response->json('campaign.id');
        $this->assertStringContainsString("campaign_id={$createdId}", (string) $response->json('redirect_url'));
    }

    public function test_extension_page_and_zip_download_work_for_authenticated_users(): void
    {
        $this->get('/extension')->assertRedirect('/login');
        $this->get('/dashboard/extension/download')->assertRedirect('/login');

        $user = User::factory()->create();

        $this->actingAs($user)
            ->get('/extension')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Extension/Index')
                ->where('extensionVersion', fn ($v) => is_string($v) && $v !== '')
            );

        $downloadResp = $this->actingAs($user)
            ->get('/dashboard/extension/download');

        $downloadResp->assertOk();
        $this->assertStringContainsString(
            'application/zip',
            (string) $downloadResp->headers->get('Content-Type'),
        );

        $zipFile = $downloadResp->getFile();
        $zipPath = $zipFile->getPathname();
        $this->assertStringStartsWith('PK', (string) file_get_contents($zipPath, false, null, 0, 2));

        $zip = new \ZipArchive();
        $this->assertTrue($zip->open($zipPath) === true);
        $this->assertNotFalse($zip->locateName('toufuleads-extension/manifest.json'));
        $this->assertNotFalse($zip->locateName('toufuleads-extension/content.js'));
        $this->assertNotFalse($zip->locateName('toufuleads-extension/background.js'));
        $this->assertNotFalse($zip->locateName('toufuleads-extension/icons/icon128.png'));
        $this->assertFalse($zip->locateName('toufuleads-extension/.gitkeep'));
        $zip->close();
    }

    public function test_user_can_reorder_pipeline_leads_within_and_across_columns(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $campaign = Campaign::create(['user_id' => $user->id, 'name' => 'Bandung Cafes']);
        $otherCampaign = Campaign::create(['user_id' => $otherUser->id, 'name' => 'Other']);

        $first = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ord-1',
            'name' => 'First Cold',
            'status' => 'cold',
        ]);
        $second = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ord-2',
            'name' => 'Second Cold',
            'status' => 'cold',
        ]);
        $third = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ord-3',
            'name' => 'Third Cold',
            'status' => 'cold',
        ]);
        $warmLead = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ord-4',
            'name' => 'Existing Warm',
            'status' => 'warm',
        ]);
        $foreignLead = Lead::create([
            'user_id' => $otherUser->id,
            'campaign_id' => $otherCampaign->id,
            'place_id' => 'ord-foreign',
            'name' => 'Foreign',
            'status' => 'cold',
        ]);

        // Intra-column reorder: put First -> Third -> Second inside Cold
        $this->actingAs($user)
            ->post('/leads/reorder', [
                'lead_id' => $first->id,
                'status' => 'cold',
                'ordered_ids' => [$first->id, $third->id, $second->id, $foreignLead->id],
            ])
            ->assertRedirect();

        $this->assertSame(1, $first->fresh()->pipeline_position);
        $this->assertSame(2, $third->fresh()->pipeline_position);
        $this->assertSame(3, $second->fresh()->pipeline_position);
        $this->assertNull($foreignLead->fresh()->pipeline_position);

        // Cross-column move + order: move Third Cold into Warm before Existing Warm
        $this->actingAs($user)
            ->post('/leads/reorder', [
                'lead_id' => $third->id,
                'status' => 'warm',
                'ordered_ids' => [$third->id, $warmLead->id],
            ])
            ->assertRedirect();

        $this->assertSame('warm', $third->fresh()->status);
        $this->assertSame(1, $third->fresh()->pipeline_position);
        $this->assertSame(2, $warmLead->fresh()->pipeline_position);

        // Pipeline endpoint returns Cold in persisted custom order [First Cold, Second Cold]
        $this->actingAs($user)
            ->get('/dashboard?view=pipeline')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard')
                ->where('pipelineLeads', function ($items) use ($first, $second, $third, $warmLead) {
                    $coldIds = collect($items)->where('status', 'cold')->pluck('id')->values()->all();
                    $warmIds = collect($items)->where('status', 'warm')->pluck('id')->values()->all();

                    return $coldIds === [$first->id, $second->id]
                        && $warmIds === [$third->id, $warmLead->id];
                })
            );

        // Silent JSON reorder & stage update (used by PipelineBoard without Inertia page reload)
        $this->actingAs($user)
            ->postJson('/leads/reorder', [
                'lead_id' => $second->id,
                'status' => 'cold',
                'ordered_ids' => [$second->id, $first->id],
            ])
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->assertSame(1, $second->fresh()->pipeline_position);
        $this->assertSame(2, $first->fresh()->pipeline_position);

        $this->actingAs($user)
            ->patchJson("/leads/{$second->id}", ['status' => 'hot'])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('lead.status', 'hot');

        // Cannot reorder another user's lead
        $this->actingAs($user)
            ->post('/leads/reorder', [
                'lead_id' => $foreignLead->id,
                'status' => 'hot',
                'ordered_ids' => [$foreignLead->id],
            ])
            ->assertForbidden();
    }
}
