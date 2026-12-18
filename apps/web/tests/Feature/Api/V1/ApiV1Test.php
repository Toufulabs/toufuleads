<?php

namespace Tests\Feature\Api\V1;

use App\Models\Campaign;
use App\Models\Lead;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ApiV1Test extends TestCase
{
    use RefreshDatabase;

    public function test_unauthenticated_requests_to_v1_endpoints_return_401(): void
    {
        $this->getJson('/api/v1/user/verify')->assertUnauthorized();
        $this->postJson('/api/v1/campaigns', ['name' => 'Test'])->assertUnauthorized();
        $this->postJson('/api/v1/leads/batch', ['campaign_id' => 1, 'leads' => []])->assertUnauthorized();
    }

    public function test_user_verify_returns_authenticated_user_and_only_their_campaigns_with_leads_count(): void
    {
        $user = User::factory()->create([
            'name' => 'Budi Santoso',
            'email' => 'budi@example.com',
        ]);
        $otherUser = User::factory()->create();

        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Klinik Gigi Jakarta',
            'keyword' => 'klinik gigi',
            'location' => 'Jakarta Selatan',
            'status' => 'active',
        ]);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'place-1',
            'name' => 'Klinik Satu',
        ]);
        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'place-2',
            'name' => 'Klinik Dua',
        ]);

        Campaign::create([
            'user_id' => $otherUser->id,
            'name' => 'Other User Campaign',
        ]);

        $token = $user->createToken('toufuleads-extension')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/v1/user/verify');

        $response->assertOk()
            ->assertJsonPath('authenticated', true)
            ->assertJsonPath('user.id', $user->id)
            ->assertJsonPath('user.name', 'Budi Santoso')
            ->assertJsonPath('user.email', 'budi@example.com')
            ->assertJsonCount(1, 'campaigns')
            ->assertJsonPath('campaigns.0.id', $campaign->id)
            ->assertJsonPath('campaigns.0.name', 'Klinik Gigi Jakarta')
            ->assertJsonPath('campaigns.0.status', 'active')
            ->assertJsonPath('campaigns.0.leads_count', 2);
    }

    public function test_create_campaign_stores_active_campaign_for_authenticated_user(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $response = $this->postJson('/api/v1/campaigns', [
            'name' => 'Coffee Shop Bandung',
            'keyword' => 'coffee shop',
            'location' => 'Bandung',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.name', 'Coffee Shop Bandung')
            ->assertJsonPath('data.keyword', 'coffee shop')
            ->assertJsonPath('data.location', 'Bandung')
            ->assertJsonPath('data.status', 'active');

        $this->assertDatabaseHas('campaigns', [
            'user_id' => $user->id,
            'name' => 'Coffee Shop Bandung',
            'status' => 'active',
        ]);
    }

    public function test_create_campaign_validates_required_name(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/campaigns', [
            'keyword' => 'coffee shop',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);
    }

    public function test_batch_leads_inserts_normalizes_phones_and_skips_duplicates_without_overwriting_status(): void
    {
        $user = User::factory()->create();
        $campaignOne = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Campaign One',
        ]);
        $campaignTwo = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Campaign Two',
        ]);

        $existingLead = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaignOne->id,
            'place_id' => 'ChIJ_EXISTING',
            'name' => 'Existing Hot Lead',
            'phone_raw' => '08111111111',
            'phone_wa' => '628111111111',
            'status' => 'hot',
        ]);

        Sanctum::actingAs($user);

        $response = $this->postJson('/api/v1/leads/batch', [
            'campaign_id' => $campaignTwo->id,
            'leads' => [
                [
                    'place_id' => 'ChIJ_EXISTING',
                    'name' => 'Attempted Overwrite',
                    'phone_raw' => '08999999999',
                ],
                [
                    'place_id' => 'ChIJ_NEW_MOBILE',
                    'name' => 'Kopi Kenangan Dago',
                    'category' => 'Coffee shop',
                    'address' => 'Jl. Ir. H. Juanda No. 10',
                    'phone_raw' => '0812-3456-7890',
                    'website' => 'https://example.com',
                    'google_maps_url' => 'https://www.google.com/maps/place/?q=place_id:ChIJ_NEW_MOBILE',
                    'photo_url' => 'https://lh5.googleusercontent.com/p/AF1QipTest=w480-h320-k-no',
                    'rating' => 4.7,
                    'reviews_count' => 320,
                    'scraped_at' => '2026-12-16T13:12:00Z',
                ],
                [
                    'place_id' => 'ChIJ_NEW_LANDLINE',
                    'name' => 'Kantor Pusat',
                    'phone_raw' => '(021) 555-1234',
                    'photo_url' => 'javascript:alert(1)',
                ],
                [
                    'place_id' => 'ChIJ_NEW_MOBILE',
                    'name' => 'Duplicate Within Same Payload',
                    'phone_raw' => '0812-3456-7890',
                ],
            ],
        ]);

        $response->assertOk()
            ->assertExactJson([
                'campaign_id' => $campaignTwo->id,
                'summary' => [
                    'received' => 4,
                    'inserted' => 2,
                    'duplicates_skipped' => 2,
                ],
            ]);

        $existingLead->refresh();
        $this->assertSame('hot', $existingLead->status);
        $this->assertSame($campaignOne->id, $existingLead->campaign_id);
        $this->assertSame('Existing Hot Lead', $existingLead->name);

        $this->assertDatabaseHas('leads', [
            'user_id' => $user->id,
            'campaign_id' => $campaignTwo->id,
            'place_id' => 'ChIJ_NEW_MOBILE',
            'phone_raw' => '0812-3456-7890',
            'phone_wa' => '6281234567890',
            'photo_url' => 'https://lh5.googleusercontent.com/p/AF1QipTest=w480-h320-k-no',
            'status' => 'cold',
            'reviews_count' => 320,
        ]);

        $this->assertDatabaseHas('leads', [
            'user_id' => $user->id,
            'campaign_id' => $campaignTwo->id,
            'place_id' => 'ChIJ_NEW_LANDLINE',
            'phone_raw' => '(021) 555-1234',
            'phone_wa' => null,
            'photo_url' => null,
            'status' => 'cold',
            'reviews_count' => 0,
        ]);
    }

    public function test_same_place_id_is_allowed_for_different_users(): void
    {
        $userA = User::factory()->create();
        $userB = User::factory()->create();

        $campaignA = Campaign::create(['user_id' => $userA->id, 'name' => 'User A Campaign']);
        $campaignB = Campaign::create(['user_id' => $userB->id, 'name' => 'User B Campaign']);

        Lead::create([
            'user_id' => $userA->id,
            'campaign_id' => $campaignA->id,
            'place_id' => 'ChIJ_SHARED_PLACE',
            'name' => 'Shared Place',
        ]);

        Sanctum::actingAs($userB);

        $this->postJson('/api/v1/leads/batch', [
            'campaign_id' => $campaignB->id,
            'leads' => [
                [
                    'place_id' => 'ChIJ_SHARED_PLACE',
                    'name' => 'Shared Place',
                    'phone_raw' => '+62 813-9999-0000',
                ],
            ],
        ])->assertOk()
            ->assertJsonPath('summary.inserted', 1)
            ->assertJsonPath('summary.duplicates_skipped', 0);

        $this->assertSame(2, Lead::query()->where('place_id', 'ChIJ_SHARED_PLACE')->count());
    }

    public function test_batch_leads_returns_403_when_campaign_is_not_owned_by_user(): void
    {
        $owner = User::factory()->create();
        $intruder = User::factory()->create();

        $ownersCampaign = Campaign::create([
            'user_id' => $owner->id,
            'name' => 'Private Campaign',
        ]);

        Sanctum::actingAs($intruder);

        $this->postJson('/api/v1/leads/batch', [
            'campaign_id' => $ownersCampaign->id,
            'leads' => [
                [
                    'place_id' => 'ChIJ_123',
                    'name' => 'Test Place',
                ],
            ],
        ])->assertForbidden();

        $this->assertDatabaseCount('leads', 0);
    }

    public function test_batch_leads_validates_array_bounds_and_item_fields(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create(['user_id' => $user->id, 'name' => 'Test']);

        Sanctum::actingAs($user);

        $this->postJson('/api/v1/leads/batch', [
            'campaign_id' => $campaign->id,
            'leads' => [],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['leads']);

        $tooManyLeads = array_map(
            fn (int $i) => ['place_id' => "ChIJ_{$i}", 'name' => "Lead {$i}"],
            range(1, 101)
        );

        $this->postJson('/api/v1/leads/batch', [
            'campaign_id' => $campaign->id,
            'leads' => $tooManyLeads,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['leads']);
    }

    public function test_cors_allows_chrome_extension_and_localhost_origins(): void
    {
        $extensionOrigin = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';

        $this->withHeaders(['Origin' => $extensionOrigin])
            ->getJson('/api/v1/user/verify')
            ->assertHeader('Access-Control-Allow-Origin', $extensionOrigin);

        $this->withHeaders(['Origin' => 'http://localhost:8000'])
            ->getJson('/api/v1/user/verify')
            ->assertHeader('Access-Control-Allow-Origin', 'http://localhost:8000');

        $disallowed = $this->withHeaders(['Origin' => 'https://evil.example.com'])
            ->getJson('/api/v1/user/verify');

        $this->assertNull($disallowed->headers->get('Access-Control-Allow-Origin'));
    }

    public function test_place_ids_endpoint_returns_user_and_campaign_place_ids_with_ownership_check(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $campaignOne = Campaign::create(['user_id' => $user->id, 'name' => 'Bandung']);
        $campaignTwo = Campaign::create(['user_id' => $user->id, 'name' => 'Sumedang']);
        $foreignCampaign = Campaign::create(['user_id' => $otherUser->id, 'name' => 'Foreign']);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaignOne->id,
            'place_id' => 'ChIJ_BDG_1',
            'name' => 'Kopi BDG',
        ]);
        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaignTwo->id,
            'place_id' => 'ChIJ_SMD_1',
            'name' => 'Kopi SMD',
        ]);
        Lead::create([
            'user_id' => $otherUser->id,
            'campaign_id' => $foreignCampaign->id,
            'place_id' => 'ChIJ_OTHER_1',
            'name' => 'Kopi Foreign',
        ]);

        Sanctum::actingAs($user);

        $this->getJson("/api/v1/leads/place-ids?campaign_id={$campaignOne->id}")
            ->assertOk()
            ->assertJsonPath('user_place_ids', ['ChIJ_BDG_1', 'ChIJ_SMD_1'])
            ->assertJsonPath('campaign_place_ids', ['ChIJ_BDG_1']);

        $this->getJson("/api/v1/leads/place-ids?campaign_id={$foreignCampaign->id}")
            ->assertForbidden();
    }

    public function test_batch_update_existing_only_updates_metadata_without_inserting_new_or_overwriting_crm_fields(): void
    {
        $user = User::factory()->create();
        $campaignOne = Campaign::create(['user_id' => $user->id, 'name' => 'Coffee Bandung']);
        $campaignTwo = Campaign::create(['user_id' => $user->id, 'name' => 'Coffee Sumedang']);

        $targetLead = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaignOne->id,
            'place_id' => 'ChIJ_EXIST_1',
            'name' => 'Old Cafe Name',
            'rating' => 4.2,
            'reviews_count' => 50,
            'status' => 'hot',
            'notes' => 'Already pitched owner',
        ]);

        $otherCampaignLead = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaignTwo->id,
            'place_id' => 'ChIJ_OTHER_CAMP',
            'name' => 'Sumedang Cafe',
            'rating' => 4.0,
        ]);

        Sanctum::actingAs($user);

        $response = $this->postJson('/api/v1/leads/batch', [
            'campaign_id' => $campaignOne->id,
            'mode' => 'update_existing_only',
            'leads' => [
                [
                    'place_id' => 'ChIJ_EXIST_1',
                    'name' => 'Updated Cafe Name',
                    'phone_raw' => '0812-9999-8888',
                    'website' => 'https://updatedcafe.id',
                    'photo_url' => 'https://lh5.googleusercontent.com/p/AF1QipUpdated=w480-h320-k-no',
                    'rating' => 4.9,
                    'reviews_count' => 240,
                    'scraped_at' => '2026-12-18T12:00:00Z',
                ],
                [
                    'place_id' => 'ChIJ_BRAND_NEW',
                    'name' => 'Brand New Place Should Not Insert',
                    'phone_raw' => '0813-1111-2222',
                ],
                [
                    'place_id' => 'ChIJ_OTHER_CAMP',
                    'name' => 'Should Not Cross Campaign',
                    'rating' => 5.0,
                ],
            ],
        ]);

        $response->assertOk()
            ->assertExactJson([
                'campaign_id' => $campaignOne->id,
                'mode' => 'update_existing_only',
                'summary' => [
                    'received' => 3,
                    'inserted' => 0,
                    'updated' => 1,
                    'new_skipped' => 2,
                ],
            ]);

        $targetLead->refresh();
        $this->assertSame('Updated Cafe Name', $targetLead->name);
        $this->assertSame('6281299998888', $targetLead->phone_wa);
        $this->assertSame('real', $targetLead->website_type);
        $this->assertSame('https://lh5.googleusercontent.com/p/AF1QipUpdated=w480-h320-k-no', $targetLead->photo_url);
        $this->assertSame(4.9, $targetLead->rating);
        $this->assertSame(240, $targetLead->reviews_count);
        // CRM state must remain untouched
        $this->assertSame('hot', $targetLead->status);
        $this->assertSame('Already pitched owner', $targetLead->notes);

        $otherCampaignLead->refresh();
        $this->assertSame('Sumedang Cafe', $otherCampaignLead->name);
        $this->assertSame(4.0, $otherCampaignLead->rating);

        $this->assertDatabaseMissing('leads', ['place_id' => 'ChIJ_BRAND_NEW']);
        $this->assertDatabaseCount('leads', 2);
    }
}
