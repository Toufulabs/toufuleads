<?php

namespace Tests\Feature\Web;

use App\Models\User;
use App\Models\UserAiSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AiSettingsTest extends TestCase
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

    public function test_guests_are_redirected_from_ai_settings_routes(): void
    {
        $this->get('/settings/ai')->assertRedirect('/login');
        $this->post('/settings/ai', [])->assertRedirect('/login');
        $this->postJson('/settings/ai/test')->assertUnauthorized();
    }

    public function test_edit_page_returns_flags_and_masked_previews_without_raw_keys(): void
    {
        $user = User::factory()->create();

        UserAiSetting::create([
            'user_id' => $user->id,
            'ai_provider' => 'gemini',
            'gemini_api_key' => 'gemini-secret-key-a1b2',
            'web_search_provider' => 'tavily',
            'web_search_api_key' => 'tvly-secret-key-9z8y',
        ]);

        $this->actingAs($user)
            ->get('/settings/ai')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Settings/AiIndex')
                ->where('has_gemini_key', true)
                ->where('gemini_preview', '••••a1b2')
                ->where('has_search_key', true)
                ->where('search_preview', '••••9z8y')
                ->where('ai_provider', 'gemini')
                ->where('web_search_provider', 'tavily')
                ->where('has_env_gemini', false)
                ->where('has_env_search', false)
                ->missing('gemini_api_key')
                ->missing('web_search_api_key')
                ->missing('gemini_secret')
            );
    }

    public function test_edit_page_reports_env_fallback_flags(): void
    {
        config([
            'services.gemini.api_key' => 'env-gemini-key',
            'services.serper.api_key' => 'env-serper-key',
        ]);

        $user = User::factory()->create();

        $this->actingAs($user)
            ->get('/settings/ai')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Settings/AiIndex')
                ->where('has_gemini_key', false)
                ->where('has_search_key', false)
                ->where('has_env_gemini', true)
                ->where('has_env_search', true)
            );
    }

    public function test_update_encrypts_keys_preserves_blank_inputs_and_clears_with_flag(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->post('/settings/ai', [
                'ai_provider' => 'gemini',
                'gemini_api_key' => 'gemini-secret-key-a1b2',
                'web_search_provider' => 'serper',
                'web_search_api_key' => 'serper-secret-key-7h6g',
            ])
            ->assertRedirect('/settings/ai');

        $setting = $user->fresh()->aiSetting;
        $this->assertNotNull($setting);
        $this->assertSame('gemini-secret-key-a1b2', $setting->gemini_api_key);
        $this->assertSame('serper-secret-key-7h6g', $setting->web_search_api_key);

        $rawGemini = DB::table('user_ai_settings')->where('user_id', $user->id)->value('gemini_api_key');
        $rawSearch = DB::table('user_ai_settings')->where('user_id', $user->id)->value('web_search_api_key');
        $this->assertNotSame('gemini-secret-key-a1b2', $rawGemini);
        $this->assertNotSame('serper-secret-key-7h6g', $rawSearch);

        // Blank inputs must not overwrite existing keys.
        $this->actingAs($user)
            ->post('/settings/ai', [
                'ai_provider' => 'gemini',
                'gemini_api_key' => '',
                'web_search_provider' => 'tavily',
                'web_search_api_key' => '',
            ])
            ->assertRedirect('/settings/ai');

        $setting->refresh();
        $this->assertSame('gemini-secret-key-a1b2', $setting->gemini_api_key);
        $this->assertSame('serper-secret-key-7h6g', $setting->web_search_api_key);
        $this->assertSame('tavily', $setting->web_search_provider);

        // Clear flags remove the stored keys.
        $this->actingAs($user)
            ->post('/settings/ai', [
                'clear_gemini_key' => true,
                'clear_search_key' => true,
            ])
            ->assertRedirect('/settings/ai');

        $setting->refresh();
        $this->assertNull($setting->gemini_api_key);
        $this->assertNull($setting->web_search_api_key);
    }

    public function test_update_validates_provider_values(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson('/settings/ai', [
                'ai_provider' => 'unknown',
                'web_search_provider' => 'bing',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['ai_provider', 'web_search_provider']);
    }

    public function test_connection_test_uses_saved_or_env_keys_and_checks_providers(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response(['models' => []], 200),
            'google.serper.dev/*' => Http::response(['organic' => []], 200),
            'api.tavily.com/*' => Http::response(['results' => []], 200),
        ]);

        $user = User::factory()->create();

        // No keys anywhere.
        $this->actingAs($user)
            ->postJson('/settings/ai/test')
            ->assertOk()
            ->assertJsonPath('ok', false);

        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'gemini-saved-key',
            'web_search_provider' => 'serper',
            'web_search_api_key' => 'serper-saved-key',
        ]);

        $this->actingAs($user)
            ->postJson('/settings/ai/test')
            ->assertOk()
            ->assertJsonPath('ok', true);

        Http::assertSent(fn ($request) => str_contains($request->url(), 'generativelanguage.googleapis.com')
            && $request->hasHeader('x-goog-api-key', 'gemini-saved-key'));

        Http::assertSent(fn ($request) => $request->url() === 'https://google.serper.dev/search'
            && $request->hasHeader('X-API-KEY', 'serper-saved-key'));

        // Env fallback works when no user keys are stored.
        $envUser = User::factory()->create();
        config([
            'services.gemini.api_key' => 'env-gemini-key',
            'services.tavily.api_key' => 'env-tavily-key',
        ]);

        $this->actingAs($envUser)
            ->postJson('/settings/ai/test', ['web_search_provider' => 'tavily'])
            ->assertOk()
            ->assertJsonPath('ok', true);

        Http::assertSent(fn ($request) => str_contains($request->url(), 'generativelanguage.googleapis.com')
            && $request->hasHeader('x-goog-api-key', 'env-gemini-key'));

        Http::assertSent(fn ($request) => $request->url() === 'https://api.tavily.com/search'
            && ($request['api_key'] ?? null) === 'env-tavily-key');
    }

    public function test_connection_test_reports_failure_when_provider_rejects_key(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response(['error' => 'invalid'], 400),
            'google.serper.dev/*' => Http::response(['organic' => []], 200),
        ]);

        $user = User::factory()->create();

        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'bad-gemini-key',
            'web_search_provider' => 'serper',
            'web_search_api_key' => 'good-serper-key',
        ]);

        $this->actingAs($user)
            ->postJson('/settings/ai/test')
            ->assertOk()
            ->assertJsonPath('ok', false)
            ->assertJson(fn ($json) => $json
                ->where('ok', false)
                ->where('message', fn ($message) => str_contains($message, 'Gemini (HTTP 400')
                    && str_contains($message, 'invalid'))
                ->etc()
            );
    }

    public function test_update_and_test_trim_submitted_api_keys(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->post('/settings/ai', [
                'ai_provider' => 'gemini',
                'gemini_api_key' => "  gemini-trimmed-key-a1b2  \n",
                'web_search_provider' => 'serper',
                'web_search_api_key' => "\t serper-trimmed-key-9z8y  ",
            ])
            ->assertRedirect('/settings/ai');

        $setting = $user->fresh()->aiSetting;
        $this->assertSame('gemini-trimmed-key-a1b2', $setting->gemini_api_key);
        $this->assertSame('serper-trimmed-key-9z8y', $setting->web_search_api_key);

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response(['models' => []], 200),
            'google.serper.dev/*' => Http::response(['organic' => []], 200),
        ]);

        $this->actingAs($user)
            ->postJson('/settings/ai/test', [
                'gemini_api_key' => '  submitted-gemini-key  ',
                'web_search_provider' => 'serper',
                'web_search_api_key' => '  submitted-serper-key  ',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true);

        Http::assertSent(fn ($request) => str_contains($request->url(), 'generativelanguage.googleapis.com')
            && $request->hasHeader('x-goog-api-key', 'submitted-gemini-key'));

        Http::assertSent(fn ($request) => $request->url() === 'https://google.serper.dev/search'
            && $request->hasHeader('X-API-KEY', 'submitted-serper-key'));
    }

    public function test_user_can_save_multi_provider_ai_and_custom_search_settings(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->post('/settings/ai', [
                'ai_provider' => 'anthropic',
                'ai_model' => 'claude-3-5-sonnet-latest',
                'ai_base_url' => 'https://api.anthropic.com/v1',
                'ai_api_key' => 'sk-ant-secret-1234',
                'web_search_provider' => 'custom',
                'web_search_base_url' => 'https://search.example.com/search',
                'web_search_auth_header' => 'x_api_key',
                'web_search_api_key' => 'searx-token-5678',
            ])
            ->assertRedirect('/settings/ai');

        $setting = $user->fresh()->aiSetting;
        $this->assertNotNull($setting);
        $this->assertSame('anthropic', $setting->ai_provider);
        $this->assertSame('claude-3-5-sonnet-latest', $setting->ai_model);
        $this->assertSame('https://api.anthropic.com/v1', $setting->ai_base_url);
        $this->assertSame('sk-ant-secret-1234', $setting->resolvedAiApiKey());
        $this->assertSame('custom', $setting->web_search_provider);
        $this->assertSame('https://search.example.com/search', $setting->web_search_base_url);
        $this->assertSame('x_api_key', $setting->web_search_auth_header);
        $this->assertSame('searx-token-5678', $setting->web_search_api_key);

        $this->actingAs($user)
            ->get('/settings/ai')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Settings/AiIndex')
                ->where('ai_provider', 'anthropic')
                ->where('ai_model', 'claude-3-5-sonnet-latest')
                ->where('ai_base_url', 'https://api.anthropic.com/v1')
                ->where('web_search_provider', 'custom')
                ->where('web_search_base_url', 'https://search.example.com/search')
                ->where('web_search_auth_header', 'x_api_key')
                ->where('has_ai_key', true)
                ->where('has_search_key', true)
                ->has('ai_providers')
                ->has('search_providers')
            );
    }

    public function test_update_blocks_unsafe_ssrf_endpoint_urls(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->from('/settings/ai')
            ->post('/settings/ai', [
                'ai_provider' => 'custom',
                'ai_base_url' => 'http://169.254.169.254/latest/meta-data/',
            ])
            ->assertRedirect('/settings/ai')
            ->assertSessionHasErrors('ai_base_url');

        $this->actingAs($user)
            ->from('/settings/ai')
            ->post('/settings/ai', [
                'web_search_provider' => 'custom',
                'web_search_base_url' => 'http://169.254.169.254/search',
            ])
            ->assertRedirect('/settings/ai')
            ->assertSessionHasErrors('web_search_base_url');
    }

    public function test_connection_supports_anthropic_openai_compatible_and_search_providers(): void
    {
        $user = User::factory()->create();

        Http::fake([
            'api.anthropic.com/*' => Http::response(['id' => 'msg_1', 'content' => [['text' => 'ok']]], 200),
            'openrouter.ai/*' => Http::response(['data' => [['id' => 'openai/gpt-4o-mini']]], 200),
            'api.search.brave.com/*' => Http::response(['web' => ['results' => []]], 200),
            'api.exa.ai/*' => Http::response(['results' => []], 200),
            'search.example.com/*' => Http::response(['results' => []], 200),
            'html.duckduckgo.com/*' => Http::response('<html><body>ok</body></html>', 200),
        ]);

        // Anthropic AI test
        $this->actingAs($user)
            ->postJson('/settings/ai/test', [
                'target' => 'ai',
                'ai_provider' => 'anthropic',
                'ai_model' => 'claude-3-5-haiku-latest',
                'ai_api_key' => 'sk-ant-test-key',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true);

        // OpenRouter OpenAI-compatible AI test
        $this->actingAs($user)
            ->postJson('/settings/ai/test', [
                'target' => 'ai',
                'ai_provider' => 'openrouter',
                'ai_model' => 'openai/gpt-4o-mini',
                'ai_api_key' => 'sk-or-test-key',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true);

        // Brave Search test
        $this->actingAs($user)
            ->postJson('/settings/ai/test', [
                'target' => 'search',
                'web_search_provider' => 'brave',
                'web_search_api_key' => 'brave-test-key',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true);

        // Exa.ai Search test
        $this->actingAs($user)
            ->postJson('/settings/ai/test', [
                'target' => 'search',
                'web_search_provider' => 'exa',
                'web_search_api_key' => 'exa-test-key',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true);

        // Custom / SearXNG test with X-API-Key
        $this->actingAs($user)
            ->postJson('/settings/ai/test', [
                'target' => 'search',
                'web_search_provider' => 'custom',
                'web_search_base_url' => 'https://search.example.com/search',
                'web_search_auth_header' => 'x_api_key',
                'web_search_api_key' => 'custom-searx-key',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true);

        // DuckDuckGo no-key test
        $this->actingAs($user)
            ->postJson('/settings/ai/test', [
                'target' => 'search',
                'web_search_provider' => 'duckduckgo',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true);

        Http::assertSent(fn ($request) => $request->url() === 'https://api.anthropic.com/v1/messages'
            && $request->hasHeader('x-api-key', 'sk-ant-test-key'));

        Http::assertSent(fn ($request) => str_contains($request->url(), 'openrouter.ai/api/v1/models')
            && $request->hasHeader('Authorization', 'Bearer sk-or-test-key'));

        Http::assertSent(fn ($request) => str_contains($request->url(), 'api.search.brave.com/res/v1/web/search')
            && $request->hasHeader('X-Subscription-Token', 'brave-test-key'));

        Http::assertSent(fn ($request) => $request->url() === 'https://api.exa.ai/search'
            && $request->hasHeader('x-api-key', 'exa-test-key'));

        Http::assertSent(fn ($request) => str_contains($request->url(), 'search.example.com/search')
            && $request->hasHeader('X-API-KEY', 'custom-searx-key'));
    }
}
