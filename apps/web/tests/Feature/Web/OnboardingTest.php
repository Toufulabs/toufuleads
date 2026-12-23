<?php

namespace Tests\Feature\Web;

use App\Models\User;
use App\Models\UserAiSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class OnboardingTest extends TestCase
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

    public function test_new_user_registration_redirects_to_onboarding(): void
    {
        $this->post('/register', [
            'name' => 'Ahmad Hidayat',
            'email' => 'ahmad.new@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ])->assertRedirect('/onboarding');

        $this->assertAuthenticated();

        $this->get('/onboarding')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Onboarding/Index')
                ->has('ai_providers')
                ->has('search_providers')
            );
    }

    public function test_onboarding_store_saves_offer_ai_settings_and_creates_tailored_starter_template(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->post('/onboarding', [
                'offer_niche' => 'Jasa Website Klinik',
                'default_offer_profile' => 'sistem booking pasien via WhatsApp untuk klinik lokal',
                'ai_provider' => 'openrouter',
                'ai_model' => 'openai/gpt-4o-mini',
                'ai_api_key' => 'sk-or-onboard-1234',
                'web_search_provider' => 'brave',
                'web_search_api_key' => 'brave-onboard-5678',
            ])
            ->assertRedirect('/discover');

        $setting = $user->fresh()->aiSetting;
        $this->assertNotNull($setting);
        $this->assertSame('sistem booking pasien via WhatsApp untuk klinik lokal', $setting->default_offer_profile);
        $this->assertSame('openrouter', $setting->ai_provider);
        $this->assertSame('openai/gpt-4o-mini', $setting->ai_model);
        $this->assertSame('sk-or-onboard-1234', $setting->resolvedAiApiKey());
        $this->assertSame('brave', $setting->web_search_provider);
        $this->assertSame('brave-onboard-5678', $setting->web_search_api_key);
        $this->assertNotNull($setting->onboarding_completed_at);

        $defaultTemplate = $user->waTemplates()->where('is_default', true)->first();
        $this->assertNotNull($defaultTemplate);
        $this->assertSame('Jasa Website Klinik', $defaultTemplate->name);
        $this->assertStringContainsString('sistem booking pasien via WhatsApp', $defaultTemplate->body);
    }

    public function test_onboarding_blocks_ssrf_base_url_and_allows_skip(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->from('/onboarding')
            ->post('/onboarding', [
                'ai_provider' => 'custom',
                'ai_base_url' => 'http://169.254.169.254/latest/meta-data/',
            ])
            ->assertRedirect('/onboarding')
            ->assertSessionHasErrors('ai_base_url');

        $this->actingAs($user)
            ->post('/onboarding/skip')
            ->assertRedirect('/discover');

        $this->assertNotNull($user->fresh()->aiSetting->onboarding_completed_at);
    }

    public function test_discover_returns_setup_status_for_existing_and_configured_users(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->get('/discover')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Discover/Index')
                ->where('setupStatus.has_offer_profile', false)
                ->where('setupStatus.has_ai_key', false)
                ->where('setupStatus.onboarding_completed', false)
            );

        UserAiSetting::create([
            'user_id' => $user->id,
            'ai_provider' => 'gemini',
            'gemini_api_key' => 'gem-ready-key',
            'default_offer_profile' => 'Jasa pembuatan web UMKM',
            'onboarding_completed_at' => now(),
        ]);

        $this->actingAs($user)
            ->get('/discover')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Discover/Index')
                ->where('setupStatus.has_offer_profile', true)
                ->where('setupStatus.has_ai_key', true)
                ->where('setupStatus.onboarding_completed', true)
            );
    }

    public function test_completed_or_skipped_user_cannot_revisit_onboarding_routes(): void
    {
        $user = User::factory()->create();

        UserAiSetting::create([
            'user_id' => $user->id,
            'ai_provider' => 'gemini',
            'onboarding_completed_at' => now(),
        ]);

        $this->actingAs($user)
            ->get('/onboarding')
            ->assertRedirect('/discover');

        $this->actingAs($user)
            ->post('/onboarding', [
                'default_offer_profile' => 'Attempt revisit',
            ])
            ->assertRedirect('/discover');

        $this->actingAs($user)
            ->post('/onboarding/skip')
            ->assertRedirect('/discover');
    }

    public function test_onboarding_form_validation_rules(): void
    {
        $user = User::factory()->create();

        // Empty submission without clicking skip should fail validation
        $this->actingAs($user)
            ->from('/onboarding')
            ->post('/onboarding', [
                'ai_provider' => 'gemini',
            ])
            ->assertRedirect('/onboarding')
            ->assertSessionHasErrors('default_offer_profile');

        // Custom provider requires ai_base_url
        $this->actingAs($user)
            ->from('/onboarding')
            ->post('/onboarding', [
                'ai_provider' => 'custom',
                'offer_niche' => 'Agency',
            ])
            ->assertRedirect('/onboarding')
            ->assertSessionHasErrors('ai_base_url');

        // Short API key rejected
        $this->actingAs($user)
            ->from('/onboarding')
            ->post('/onboarding', [
                'offer_niche' => 'Web Dev',
                'ai_provider' => 'gemini',
                'ai_api_key' => '123',
            ])
            ->assertRedirect('/onboarding')
            ->assertSessionHasErrors('ai_api_key');

        // Filling Step 1 alone (with Step 2 AI key left blank) succeeds cleanly
        $this->actingAs($user)
            ->post('/onboarding', [
                'offer_niche' => 'Web Design',
                'default_offer_profile' => 'Pembuatan website untuk klinik lokal',
                'ai_provider' => 'gemini',
            ])
            ->assertRedirect('/discover');
    }
}
