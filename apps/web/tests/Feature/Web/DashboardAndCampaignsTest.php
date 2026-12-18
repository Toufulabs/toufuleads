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
        ])->assertRedirect('/dashboard');

        $this->assertAuthenticated();

        $this->post('/logout')->assertRedirect('/login');
        $this->assertGuest();

        $this->post('/login', [
            'email' => 'siti@example.com',
            'password' => 'password123',
        ])->assertRedirect('/dashboard');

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
}
