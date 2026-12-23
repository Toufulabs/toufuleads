<?php

namespace Tests\Feature\Web;

use App\Models\Campaign;
use App\Models\Lead;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ErrorPagesAndRouteGuardsTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_are_redirected_to_login_on_protected_routes(): void
    {
        foreach (['/onboarding', '/discover', '/dashboard', '/campaigns', '/settings/ai', '/extension'] as $path) {
            $this->get($path)->assertRedirect('/login');
        }
    }

    public function test_authenticated_users_are_redirected_away_from_guest_auth_routes(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->get('/login')->assertRedirect();
        $this->actingAs($user)->get('/register')->assertRedirect();
    }

    public function test_unknown_urls_and_invalid_route_params_render_custom_404_inertia_page(): void
    {
        // Guest hitting unknown URL
        $this->get('/halaman-yang-tidak-ada')
            ->assertNotFound()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Errors/Status')
                ->where('status', 404)
                ->where('isAuthenticated', false)
            );

        // Authenticated user hitting non-numeric route ID
        $user = User::factory()->create();

        $this->actingAs($user)
            ->get('/leads/bukan-angka')
            ->assertNotFound()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Errors/Status')
                ->where('status', 404)
                ->where('isAuthenticated', true)
            );

        // JSON requests keep clean JSON 404
        $this->actingAs($user)
            ->getJson('/api/v1/unknown-endpoint')
            ->assertNotFound();
    }

    public function test_forbidden_resource_access_renders_custom_403_page_for_web_and_json_for_api(): void
    {
        $owner = User::factory()->create();
        $intruder = User::factory()->create();

        $campaign = Campaign::create(['user_id' => $owner->id, 'name' => 'Owner DB']);
        $lead = Lead::create([
            'user_id' => $owner->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'guard-1',
            'name' => 'Owner Lead',
        ]);

        // Browser web request receives branded 403 page
        $this->actingAs($intruder)
            ->patch("/leads/{$lead->id}", ['status' => 'hot'])
            ->assertForbidden()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Errors/Status')
                ->where('status', 403)
                ->where('isAuthenticated', true)
            );

        // JSON request preserves clean JSON 403 response
        $this->actingAs($intruder)
            ->deleteJson("/campaigns/{$campaign->id}")
            ->assertForbidden();
    }
}
