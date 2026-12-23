<?php

namespace Tests\Feature\Web;

use App\Models\Campaign;
use App\Models\Lead;
use App\Models\User;
use App\Models\UserAiSetting;
use App\Services\AiDiscoveryService;
use App\Services\AiProviderCatalog;
use App\Services\LeadExportService;
use App\Services\LeadPersistenceService;
use App\Services\WebPageEnricher;
use App\Services\WebsiteClassifier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class WhiteBoxAuditRegressionTest extends TestCase
{
    use RefreshDatabase;

    public function test_ssrf_validators_block_ipv6_loopback_metadata_and_mapped_ipv4(): void
    {
        $unsafeUrls = [
            'https://[::1]/v1',
            'https://[fd00:ec2::254]/latest/meta-data/',
            'https://[fe80::1]/v1',
            'https://[::ffff:169.254.169.254]/latest/meta-data/',
            'https://[::ffff:127.0.0.1]/v1',
            'http://169.254.169.254/latest/meta-data/',
        ];

        $enricher = new WebPageEnricher();

        foreach ($unsafeUrls as $url) {
            $this->assertFalse(AiProviderCatalog::isSafeEndpointUrl($url), "Expected catalog to reject {$url}");
            $this->assertFalse($enricher->isSafePublicUrl($url), "Expected enricher to reject {$url}");
        }

        $this->assertTrue(AiProviderCatalog::isSafeEndpointUrl('https://api.openai.com/v1'));
        $this->assertTrue($enricher->isSafePublicUrl('https://8.8.8.8/contact'));
    }

    public function test_keyless_custom_ai_discovery_does_not_throw_type_error(): void
    {
        $user = User::factory()->create();

        UserAiSetting::create([
            'user_id' => $user->id,
            'ai_provider' => UserAiSetting::PROVIDER_CUSTOM,
            'ai_model' => 'llama3.2',
            'ai_base_url' => 'https://ollama.example.com/v1',
            'ai_api_key' => null,
            'web_search_provider' => UserAiSetting::SEARCH_DUCKDUCKGO,
        ]);

        Http::fake([
            'ollama.example.com/*' => Http::response([
                'choices' => [[
                    'message' => [
                        'content' => json_encode([
                            'intent' => 'creator_kol',
                            'recommended_source' => 'ai_web_search',
                            'target_entity' => 'creator',
                            'search_queries' => [
                                'food vlogger bandung site:instagram.com',
                                'food vlogger bandung site:tiktok.com',
                                'rekomendasi food vlogger bandung',
                            ],
                        ]),
                    ],
                ]],
            ], 200),
        ]);

        $service = new AiDiscoveryService($user);
        $classified = $service->classifyAndBuildQueries('food vlogger bandung', 'web_social');

        $this->assertSame('creator_kol', $classified['intent']);
        $this->assertCount(3, $classified['search_queries']);
    }

    public function test_switching_providers_clears_stale_api_key_unless_new_key_submitted(): void
    {
        $user = User::factory()->create();

        UserAiSetting::create([
            'user_id' => $user->id,
            'ai_provider' => UserAiSetting::PROVIDER_GEMINI,
            'ai_api_key' => 'gemini-secret-key-1234',
            'gemini_api_key' => 'gemini-secret-key-1234',
            'web_search_provider' => UserAiSetting::SEARCH_SERPER,
            'web_search_api_key' => 'serper-secret-key-5678',
        ]);

        $this->actingAs($user)
            ->post('/settings/ai', [
                'ai_provider' => UserAiSetting::PROVIDER_CUSTOM,
                'ai_model' => 'llama3.2',
                'ai_base_url' => 'https://ollama.example.com/v1',
                'web_search_provider' => UserAiSetting::SEARCH_CUSTOM,
                'web_search_base_url' => 'https://searx.example.com/search',
                'web_search_auth_header' => 'none',
            ])
            ->assertRedirect('/settings/ai');

        $setting = $user->fresh()->aiSetting;
        $this->assertNull($setting->resolvedAiApiKey());
        $this->assertNull($setting->web_search_api_key);
    }

    public function test_settings_test_redacts_query_param_api_key_from_error_output(): void
    {
        $user = User::factory()->create();

        Http::fake([
            'searx.example.com/*' => function () {
                throw new \RuntimeException('cURL error 28: Timeout https://searx.example.com/search?q=test&api_key=super-secret-query-token-999');
            },
        ]);

        $response = $this->actingAs($user)
            ->postJson('/settings/ai/test', [
                'target' => 'search',
                'web_search_provider' => UserAiSetting::SEARCH_CUSTOM,
                'web_search_base_url' => 'https://searx.example.com/search',
                'web_search_auth_header' => 'query_param',
                'web_search_api_key' => 'super-secret-query-token-999',
            ])
            ->assertOk()
            ->assertJsonPath('ok', false);

        $this->assertStringNotContainsString('super-secret-query-token-999', (string) $response->json('message'));
    }

    public function test_export_neutralizes_spreadsheet_formulas_and_does_not_crash_xlsx(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Audit Export Campaign',
            'keyword' => 'agency',
            'location' => 'Jakarta',
            'status' => 'active',
        ]);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'wb-export-1',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'entity_type' => Lead::ENTITY_BUSINESS,
            'name' => '=CMD("calc")',
            'notes' => '+1+2-SUM(A1:A2)',
            'category' => '@evil',
            'status' => 'cold',
        ]);

        $service = new LeadExportService();

        $csvResponse = $service->download($user, ['campaign_id' => $campaign->id], 'csv');
        ob_start();
        $csvResponse->sendContent();
        $csvOutput = (string) ob_get_clean();

        $this->assertStringContainsString("'=CMD(\"\"calc\"\")", $csvOutput);
        $this->assertStringContainsString("'+1+2-SUM(A1:A2)", $csvOutput);
        $this->assertStringContainsString("'@evil", $csvOutput);

        $xlsxResponse = $service->download($user, ['campaign_id' => $campaign->id], 'xlsx');
        ob_start();
        $xlsxResponse->sendContent();
        $xlsxBinary = (string) ob_get_clean();

        $this->assertStringStartsWith('PK', $xlsxBinary);
    }

    public function test_lead_persistence_handles_non_scalar_meta_and_rejects_javascript_website(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Audit Persist Campaign',
            'keyword' => 'creator',
            'location' => 'Bandung',
            'status' => 'active',
        ]);
        $persistence = new LeadPersistenceService();

        $this->assertSame(WebsiteClassifier::TYPE_NONE, WebsiteClassifier::classify('javascript:alert(1)'));
        $this->assertSame(WebsiteClassifier::TYPE_NONE, WebsiteClassifier::classify('data:text/html,<script>alert(1)</script>'));

        $summary = $persistence->saveCandidates($user, $campaign, [[
            'name' => str_repeat('Lead Name ', 40),
            'place_id' => 'wb-test-1',
            'website' => 'javascript:alert(1)',
            'meta' => [
                'niche' => ['nested', 'array'],
                'source_url' => 'https://example.com/source',
            ],
        ]]);

        $this->assertSame(1, $summary['count']);

        $lead = Lead::query()->where('place_id', 'wb-test-1')->first();
        $this->assertNotNull($lead);
        $this->assertNull($lead->category);
        $this->assertSame(WebsiteClassifier::TYPE_NONE, $lead->website_type);
        $this->assertLessThanOrEqual(255, mb_strlen($lead->name));
    }
}
