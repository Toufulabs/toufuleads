<?php

namespace Tests\Feature\Web;

use App\Models\Campaign;
use App\Models\Lead;
use App\Models\User;
use App\Models\UserAiSetting;
use App\Services\AiDiscoveryService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

class DiscoverAiTest extends TestCase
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

        Cache::flush();
    }

    private function geminiResponse(array $payload): array
    {
        return [
            'candidates' => [
                [
                    'content' => [
                        'parts' => [
                            ['text' => json_encode($payload)],
                        ],
                    ],
                ],
            ],
        ];
    }

    public function test_guests_cannot_use_ai_discovery_endpoints(): void
    {
        $this->postJson('/discover/search', [
            'prompt' => 'coffee shop in Bandung',
            'source' => 'auto',
        ])->assertUnauthorized();

        $this->postJson('/discover/save', [
            'campaign_id' => 1,
            'items' => [],
        ])->assertUnauthorized();
    }

    public function test_google_maps_source_returns_maps_redirect_without_any_api_keys(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson('/discover/search', [
                'prompt' => 'coffee shop di Bandung',
                'source' => 'google_maps',
            ])
            ->assertOk()
            ->assertJsonPath('mode', 'maps_redirect')
            ->assertJsonPath('keyword', 'coffee shop')
            ->assertJsonPath('location', 'Bandung')
            ->assertJsonPath('target_entity', 'business');
    }

    public function test_auto_search_without_gemini_key_returns_friendly_error(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson('/discover/search', [
                'prompt' => 'food vlogger di Bandung',
                'source' => 'auto',
            ])
            ->assertStatus(422)
            ->assertJsonPath('ok', false)
            ->assertJsonPath(
                'message',
                'Hubungkan API Key AI (Gemini, OpenAI, Claude, dll.) di Settings terlebih dahulu.'
            );
    }

    public function test_auto_search_classifies_searches_web_and_extracts_leads(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::sequence()
                ->push($this->geminiResponse([
                    'intent' => 'creator_kol',
                    'recommended_source' => 'ai_web_search',
                    'target_entity' => 'creator',
                    'search_queries' => [
                        'food vlogger Bandung instagram',
                        'food creator Bandung tiktok',
                    ],
                ]))
                ->push($this->geminiResponse([
                    'leads' => [
                        [
                            'name' => 'Kopi Nusantara Food',
                            'phone_raw' => '0812-3456-7890',
                            'source_type' => 'ai_web_search',
                            'entity_type' => 'creator',
                            'notes' => 'Food creator lokal Bandung',
                            'meta' => [
                                'handle' => '@kopinusantara',
                                'platform' => 'instagram',
                                'followers_est' => '12k',
                                'niche' => 'food',
                                'ai_score' => 88,
                                'ai_reason' => 'Sering membahas coffee shop lokal Bandung.',
                                'source_url' => 'https://instagram.com/kopinusantara',
                            ],
                        ],
                    ],
                ])),
            'google.serper.dev/*' => Http::response([
                'organic' => [
                    [
                        'title' => 'Kopi Nusantara Food (@kopinusantara)',
                        'link' => 'https://instagram.com/kopinusantara',
                        'snippet' => 'Food creator di Bandung. Kontak 0812-3456-7890.',
                    ],
                ],
            ], 200),
        ]);

        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'KOL Bandung',
            'mode' => Campaign::MODE_KOL_CREATOR,
            'status' => 'active',
        ]);

        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'gemini-saved-key',
            'web_search_provider' => 'serper',
            'web_search_api_key' => 'serper-saved-key',
        ]);

        $response = $this->actingAs($user)
            ->postJson('/discover/search', [
                'prompt' => 'food vlogger di Bandung',
                'source' => 'auto',
                'campaign_id' => $campaign->id,
            ])
            ->assertOk()
            ->assertJsonPath('mode', 'ai_results')
            ->assertJsonPath('target_entity', 'creator')
            ->assertJsonCount(1, 'items')
            ->assertJsonPath('items.0.name', 'Kopi Nusantara Food')
            ->assertJsonPath('items.0.phone_raw', '0812-3456-7890')
            ->assertJsonPath('items.0.phone_wa', '6281234567890')
            ->assertJsonPath('items.0.place_id', 'ai:instagram:kopinusantara')
            ->assertJsonPath('items.0.source_type', Lead::SOURCE_AI_WEB_SEARCH)
            ->assertJsonPath('items.0.entity_type', 'creator')
            ->assertJsonPath('items.0.meta.handle', 'kopinusantara')
            ->assertJsonPath('items.0.meta.platform', 'instagram')
            ->assertJsonPath('items.0.meta.ai_score', 88)
            ->assertJsonPath('items.0.meta.ai_reason', 'Sering membahas coffee shop lokal Bandung.')
            ->assertJsonPath('items.0.meta.source_url', 'https://instagram.com/kopinusantara');

        Http::assertSent(fn ($request) => $request->url() === 'https://google.serper.dev/search'
            && $request->hasHeader('X-API-KEY', 'serper-saved-key')
            && $request['q'] === 'food vlogger Bandung instagram');
    }

    public function test_web_social_source_uses_tavily_and_env_fallback(): void
    {
        config([
            'services.gemini.api_key' => 'env-gemini-key',
            'services.tavily.api_key' => 'env-tavily-key',
        ]);

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::sequence()
                ->push($this->geminiResponse([
                    'intent' => 'creator_kol',
                    'recommended_source' => 'ai_web_search',
                    'target_entity' => 'creator',
                    'search_queries' => ['beauty creator Bandung'],
                ]))
                ->push($this->geminiResponse(['leads' => []])),
            'api.tavily.com/*' => Http::response([
                'results' => [
                    [
                        'title' => 'Beauty Creator',
                        'url' => 'https://tiktok.com/@beautybandung',
                        'content' => 'Beauty reviewer di Bandung.',
                    ],
                ],
            ], 200),
        ]);

        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson('/discover/search', [
                'prompt' => 'beauty creator Bandung',
                'source' => 'web_social',
            ])
            ->assertOk()
            ->assertJsonPath('mode', 'ai_results');

        Http::assertSent(fn ($request) => $request->url() === 'https://api.tavily.com/search'
            && ($request['api_key'] ?? null) === 'env-tavily-key');
    }

    public function test_search_returns_friendly_error_when_web_search_rejects_key(): void
    {
        UserAiSetting::create([
            'user_id' => ($user = User::factory()->create())->id,
            'gemini_api_key' => 'gemini-key',
            'web_search_provider' => 'serper',
            'web_search_api_key' => 'bad-serper-key',
        ]);

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response($this->geminiResponse([
                'intent' => 'creator_kol',
                'recommended_source' => 'ai_web_search',
                'target_entity' => 'creator',
                'search_queries' => ['creator Bandung'],
            ]), 200),
            'google.serper.dev/*' => Http::response(['error' => 'invalid key'], 401),
        ]);

        $this->actingAs($user)
            ->postJson('/discover/search', [
                'prompt' => 'creator Bandung',
                'source' => 'web_social',
            ])
            ->assertStatus(422)
            ->assertJsonPath('ok', false)
            ->assertJson(fn ($json) => $json
                ->where('ok', false)
                ->where('message', fn ($message) => str_contains($message, 'Gagal menghubungi Web Search API')
                    && str_contains($message, 'Serper 401')
                    && str_contains($message, 'invalid key'))
                ->etc()
            );
    }

    public function test_gemini_http_failure_includes_status_and_provider_message(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'error' => [
                    'code' => 404,
                    'message' => 'models/gemini-2.5-flash is not found for API version v1beta',
                    'status' => 'NOT_FOUND',
                ],
            ], 404),
        ]);

        $user = User::factory()->create();
        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'gemini-key',
        ]);

        $this->actingAs($user)
            ->postJson('/discover/search', [
                'prompt' => 'creator Bandung',
                'source' => 'web_social',
            ])
            ->assertStatus(422)
            ->assertJson(fn ($json) => $json
                ->where('ok', false)
                ->where('message', fn ($message) => str_contains($message, 'Gemini 404')
                    && str_contains($message, 'models/gemini-2.5-flash is not found'))
                ->etc()
            );
    }

    public function test_gemini_json_wrapped_in_markdown_code_fence_is_parsed(): void
    {
        $classification = "```json\n".json_encode([
            'intent' => 'creator_kol',
            'recommended_source' => 'ai_web_search',
            'target_entity' => 'creator',
            'search_queries' => ['creator Bandung'],
        ])."\n```";

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::sequence()
                ->push([
                    'candidates' => [
                        ['content' => ['parts' => [['text' => $classification]]]],
                    ],
                ])
                ->push([
                    'candidates' => [
                        ['content' => ['parts' => [['text' => "```\n".json_encode(['leads' => []])."\n```"]]]],
                    ],
                ]),
            'google.serper.dev/*' => Http::response([
                'organic' => [
                    [
                        'title' => 'Creator Bandung',
                        'link' => 'https://example.com/creator',
                        'snippet' => 'Creator lokal Bandung.',
                    ],
                ],
            ], 200),
        ]);

        $user = User::factory()->create();
        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'gemini-key',
            'web_search_provider' => 'serper',
            'web_search_api_key' => 'serper-key',
        ]);

        $this->actingAs($user)
            ->postJson('/discover/search', [
                'prompt' => 'creator Bandung',
                'source' => 'web_social',
            ])
            ->assertOk()
            ->assertJsonPath('mode', 'ai_results')
            ->assertJsonPath('target_entity', 'creator')
            ->assertJsonCount(0, 'items');
    }

    public function test_gemini_404_discovers_cached_flash_model_and_retries(): void
    {
        config(['services.gemini.model' => 'gemini-3.5-flash-lite']);

        $listCalls = 0;
        $generateModels = [];

        Http::fake(function ($request) use (&$listCalls, &$generateModels) {
            $url = $request->url();

            if (str_contains($url, '/v1beta/models?') || str_ends_with($url, '/v1beta/models')) {
                $listCalls++;

                return Http::response([
                    'models' => [
                        [
                            'name' => 'models/gemini-2.5-pro',
                            'supportedGenerationMethods' => ['generateContent'],
                        ],
                        [
                            'name' => 'models/gemini-2.5-flash-preview-tts',
                            'supportedGenerationMethods' => ['generateContent'],
                        ],
                        [
                            'name' => 'models/gemini-2.5-flash',
                            'supportedGenerationMethods' => ['generateContent'],
                        ],
                        [
                            'name' => 'models/gemini-2.5-flash-lite',
                            'supportedGenerationMethods' => ['generateContent'],
                        ],
                        [
                            'name' => 'models/gemini-2.0-flash',
                            'supportedGenerationMethods' => ['generateContent'],
                        ],
                    ],
                ], 200);
            }

            if (preg_match('/models\/([^:]+):generateContent/', $url, $match)) {
                $generateModels[] = $match[1];
            }

            if (str_contains($url, 'models/gemini-3.5-flash-lite:generateContent')) {
                return Http::response([
                    'error' => [
                        'code' => 404,
                        'message' => 'models/gemini-3.5-flash-lite is not found for API version v1beta',
                    ],
                ], 404);
            }

            if (str_contains($url, 'models/gemini-2.5-flash:generateContent')) {
                return Http::response($this->geminiResponse([
                    'intent' => 'creator_kol',
                    'recommended_source' => 'ai_web_search',
                    'target_entity' => 'creator',
                    'search_queries' => ['creator Bandung'],
                ]), 200);
            }

            return Http::response(['error' => ['message' => 'unexpected model']], 500);
        });

        $user = User::factory()->create();
        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'gemini-key',
        ]);

        $service = new AiDiscoveryService($user);
        $result = $service->classifyAndBuildQueries('creator Bandung', 'web_social');

        $this->assertSame('creator', $result['target_entity']);
        $this->assertSame(1, $listCalls);
        $this->assertSame(['gemini-3.5-flash-lite', 'gemini-2.5-flash'], $generateModels);

        // A second call must reuse the cached model list (no extra GET /models).
        $service->classifyAndBuildQueries('creator Bandung', 'web_social');

        $this->assertSame(1, $listCalls);
        $this->assertSame(
            ['gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'],
            $generateModels
        );

        Http::assertSent(fn ($request) => str_contains($request->url(), '/v1beta/models?')
            && $request->hasHeader('x-goog-api-key', 'gemini-key'));
    }

    public function test_classify_sanitizes_follower_filters_and_fills_creator_queries(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response($this->geminiResponse([
                'intent' => 'creator_kol',
                'recommended_source' => 'ai_web_search',
                'target_entity' => 'creator',
                'search_queries' => ['food vlogger Bandung 5k-50k followers'],
            ]), 200),
        ]);

        $user = User::factory()->create();
        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'gemini-key',
        ]);

        $result = (new AiDiscoveryService($user))
            ->classifyAndBuildQueries('coffee food vlogger Bandung 5k-50k followers', 'web_social');

        $queries = $result['search_queries'];
        $this->assertCount(4, $queries);

        foreach ($queries as $query) {
            $this->assertStringNotContainsStringIgnoringCase('5k', $query);
            $this->assertStringNotContainsStringIgnoringCase('followers', $query);
        }

        $this->assertContains('coffee food vlogger Bandung site:instagram.com', $queries);
        $this->assertContains('coffee food vlogger Bandung site:tiktok.com', $queries);
    }

    public function test_search_web_requests_large_result_sets_and_deduplicates_links(): void
    {
        Http::fake([
            'google.serper.dev/*' => Http::response([
                'organic' => [
                    ['title' => 'A', 'link' => 'https://example.com/a', 'snippet' => 'snippet a'],
                    ['title' => 'A duplicate', 'link' => 'https://example.com/a/', 'snippet' => 'dup'],
                    ['title' => 'B', 'link' => 'https://example.com/b', 'snippet' => 'snippet b'],
                ],
            ], 200),
        ]);

        $user = User::factory()->create();
        $service = new AiDiscoveryService($user);

        $results = $service->searchWeb(['q1', 'q2', 'q3', 'q4'], 'serper', 'serper-key');

        $this->assertCount(2, $results);
        $this->assertSame(['https://example.com/a', 'https://example.com/b'], array_column($results, 'link'));

        Http::assertSentCount(4);
        Http::assertSent(fn ($request) => $request->url() === 'https://google.serper.dev/search'
            && $request['num'] === 20
            && $request['gl'] === 'id'
            && $request['hl'] === 'id');

        Http::fake([
            'api.tavily.com/*' => Http::response([
                'results' => [
                    ['title' => 'Tavily Result', 'url' => 'https://example.com/t', 'content' => 'content'],
                ],
            ], 200),
        ]);

        $tavilyResults = $service->searchWeb(['q1'], 'tavily', 'tavily-key');
        $this->assertCount(1, $tavilyResults);

        Http::assertSent(fn ($request) => str_contains($request->url(), 'api.tavily.com')
            && $request['max_results'] === 20);
    }

    public function test_extract_leads_keeps_low_data_candidates_and_caps_at_25(): void
    {
        $leads = [];

        for ($i = 1; $i <= 28; $i++) {
            $leads[] = [
                'name' => 'Creator '.$i,
                'phone_raw' => null,
                'entity_type' => 'creator',
                'notes' => 'Relevan dengan niche kuliner Bandung',
                'meta' => [
                    'handle' => null,
                    'platform' => 'instagram',
                    'followers_est' => null,
                    'niche' => 'food',
                    'ai_score' => 60,
                    'ai_reason' => 'Disebut dalam listicle food vlogger Bandung.',
                    'source_url' => 'https://example.com/listicle',
                ],
            ];
        }

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response($this->geminiResponse(['leads' => $leads]), 200),
        ]);

        $user = User::factory()->create();
        $service = new AiDiscoveryService($user);

        $results = $service->extractLeads(
            'coffee food vlogger Bandung 5k-50k followers',
            'creator',
            [[
                'title' => 'Daftar Food Vlogger Bandung',
                'link' => 'https://example.com/listicle',
                'snippet' => 'Artikel ini membahas banyak food vlogger Bandung.',
            ]],
            'gemini-key'
        );

        $this->assertCount(25, $results);
        $this->assertNull($results[0]['meta']['followers_est']);
        $this->assertSame(60, $results[0]['meta']['ai_score']);
        $this->assertSame('ai:instagram:creator-1', $results[0]['place_id']);
        $this->assertCount(25, array_unique(array_column($results, 'place_id')));
    }

    public function test_extract_leads_requests_8192_tokens_and_compact_prompt(): void
    {
        $capturedPayload = null;

        Http::fake(function ($request) use (&$capturedPayload) {
            $capturedPayload = $request->data();

            return Http::response([
                'candidates' => [
                    [
                        'finishReason' => 'STOP',
                        'content' => [
                            'parts' => [
                                ['text' => json_encode(['leads' => []])],
                            ],
                        ],
                    ],
                ],
            ], 200);
        });

        $user = User::factory()->create();
        $service = new AiDiscoveryService($user);

        $service->extractLeads(
            'SaaS EdTech startup founder Jakarta',
            'person',
            [[
                'title' => 'EdTech founders Jakarta',
                'link' => 'https://example.com/founders',
                'snippet' => 'Founder startup EdTech di Jakarta.',
            ]],
            'gemini-key'
        );

        $this->assertIsArray($capturedPayload);
        $this->assertSame(8192, $capturedPayload['generationConfig']['maxOutputTokens'] ?? null);

        $prompt = (string) ($capturedPayload['contents'][0]['parts'][0]['text'] ?? '');
        $this->assertStringContainsString('maksimal 25', $prompt);
        $this->assertStringContainsString('<= 15 kata', $prompt);
        $this->assertStringContainsString('notes boleh null', $prompt);
    }

    public function test_gemini_max_tokens_truncated_json_salvages_complete_candidates_and_logs_warning(): void
    {
        Log::spy();

        $completeA = [
            'name' => 'Gilang Yudha Prakoso',
            'phone_raw' => null,
            'source_type' => 'ai_web_search',
            'entity_type' => 'person',
            'notes' => null,
            'meta' => [
                'role_or_type' => 'Founder',
                'company_or_org' => 'EdTech Nusantara',
                'platform' => 'linkedin',
                'email' => null,
                'ai_score' => 88,
                'ai_reason' => 'Founder startup EdTech di Jakarta.',
                'source_url' => 'https://example.com/gilang',
            ],
        ];
        $completeB = [
            'name' => 'Second Founder',
            'phone_raw' => null,
            'source_type' => 'ai_web_search',
            'entity_type' => 'person',
            'notes' => null,
            'meta' => [
                'role_or_type' => 'Co-Founder',
                'company_or_org' => 'SaaS Belajar',
                'platform' => 'linkedin',
                'email' => null,
                'ai_score' => 82,
                'ai_reason' => 'Co-founder SaaS EdTech Jakarta.',
                'source_url' => 'https://example.com/second',
            ],
        ];

        $truncated = '{"leads": ['
            .json_encode($completeA)
            .', '.json_encode($completeB)
            .', {"name":"Terpotong","meta":{"role_or_type":"CEO","company_or_org":"EdTe';

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'finishReason' => 'MAX_TOKENS',
                        'content' => [
                            'parts' => [
                                ['text' => $truncated],
                            ],
                        ],
                    ],
                ],
            ], 200),
        ]);

        $user = User::factory()->create();
        $service = new AiDiscoveryService($user);

        $results = $service->extractLeads(
            'SaaS EdTech startup founder Jakarta',
            'person',
            [[
                'title' => 'EdTech founders Jakarta',
                'link' => 'https://example.com/founders',
                'snippet' => 'Daftar founder startup EdTech di Jakarta.',
            ]],
            'gemini-key'
        );

        $this->assertCount(2, $results);
        $this->assertSame('Gilang Yudha Prakoso', $results[0]['name']);
        $this->assertSame('EdTech Nusantara', $results[0]['meta']['company_or_org']);
        $this->assertSame('Second Founder', $results[1]['name']);

        Log::shouldHaveReceived('warning')
            ->withArgs(fn ($message, $context = []) => str_contains((string) $message, 'MAX_TOKENS')
                && ($context['finish_reason'] ?? null) === 'MAX_TOKENS')
            ->atLeast()->once();
    }

    public function test_save_stores_ai_leads_and_deduplicates_by_place_id(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'KOL Bandung',
            'mode' => Campaign::MODE_KOL_CREATOR,
            'status' => 'active',
        ]);

        $payload = [
            'campaign_id' => $campaign->id,
            'items' => [
                [
                    'name' => 'Kopi Nusantara Food',
                    'place_id' => 'ai:instagram:kopinusantara',
                    'phone_raw' => '0812-3456-7890',
                    'phone_wa' => '6281234567890',
                    'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
                    'entity_type' => 'creator',
                    'notes' => 'Food creator lokal Bandung',
                    'meta' => [
                        'handle' => 'kopinusantara',
                        'platform' => 'instagram',
                        'niche' => 'food',
                        'ai_score' => 88,
                        'ai_reason' => 'Relevan',
                        'source_url' => 'https://instagram.com/kopinusantara',
                    ],
                ],
            ],
        ];

        $this->actingAs($user)
            ->postJson('/discover/save', $payload)
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('count', 1)
            ->assertJsonPath('saved.0', 'ai:instagram:kopinusantara');

        $this->assertDatabaseCount('leads', 1);

        $lead = Lead::first();
        $this->assertSame($campaign->id, $lead->campaign_id);
        $this->assertSame('Kopi Nusantara Food', $lead->name);
        $this->assertSame('6281234567890', $lead->phone_wa);
        $this->assertSame('creator', $lead->entity_type);
        $this->assertSame('food', $lead->category);
        $this->assertSame(88, $lead->meta['ai_score']);

        // Saving the same candidate again updates instead of duplicating.
        $payload['items'][0]['name'] = 'Kopi Nusantara Updated';
        $payload['items'][0]['notes'] = 'Updated note';

        $this->actingAs($user)
            ->postJson('/discover/save', $payload)
            ->assertOk()
            ->assertJsonPath('count', 1);

        $this->assertDatabaseCount('leads', 1);
        $this->assertSame('Kopi Nusantara Updated', $lead->fresh()->name);
        $this->assertSame('Updated note', $lead->fresh()->notes);
    }

    public function test_save_auto_builds_schema_caps_columns_and_returns_campaign_count(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'KOL Test',
            'mode' => Campaign::MODE_KOL_CREATOR,
            'status' => 'active',
        ]);

        $this->assertNull($campaign->fresh()->schema);

        $this->actingAs($user)
            ->postJson('/discover/save', [
                'campaign_id' => $campaign->id,
                'items' => [
                    [
                        'name' => 'Food Creator',
                        'place_id' => 'ai:instagram:foodcreator',
                        'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
                        'entity_type' => Lead::ENTITY_CREATOR,
                        'meta' => [
                            'platform' => 'instagram',
                            'handle' => 'foodcreator',
                            'followers_est' => '12k',
                            'niche' => 'food',
                            'ai_score' => 91,
                            'source_url' => 'https://instagram.com/foodcreator',
                            'role_or_type' => 'KOL',
                            'company_or_org' => 'Bandung Eats',
                            'email' => 'hello@example.com',
                        ],
                    ],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('campaign_id', $campaign->id)
            ->assertJsonPath('campaign_leads_count', 1)
            ->assertJsonCount(4, 'campaign_schema')
            ->assertJsonPath('campaign_schema.0.key', 'platform')
            ->assertJsonPath('campaign_schema.0.type', 'badge')
            ->assertJsonPath('campaign_schema.1.key', 'handle')
            ->assertJsonPath('campaign_schema.2.key', 'followers_est')
            ->assertJsonPath('campaign_schema.3.key', 'niche');

        $schema = $campaign->fresh()->schema;
        $this->assertCount(4, $schema);
        $this->assertSame('platform', $schema[0]['key']);

        // Subsequent saves must not overwrite an existing schema.
        $this->actingAs($user)
            ->postJson('/discover/save', [
                'campaign_id' => $campaign->id,
                'items' => [
                    [
                        'name' => 'B2B Person',
                        'place_id' => 'ai:web:b2bperson',
                        'entity_type' => 'person',
                        'meta' => [
                            'role_or_type' => 'Marketing',
                            'company_or_org' => 'PT Maju',
                            'email' => 'marketing@maju.test',
                            'platform' => 'linkedin',
                        ],
                    ],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('campaign_leads_count', 2)
            ->assertJsonPath('campaign_schema.0.key', 'platform');

        $this->assertSame($schema, $campaign->fresh()->schema);
        $this->assertDatabaseCount('leads', 2);

        // Universal lead fields and meta persist safely.
        $lead = Lead::where('place_id', 'ai:web:b2bperson')->firstOrFail();
        $this->assertSame('person', $lead->entity_type);
        $this->assertSame(Lead::SOURCE_AI_WEB_SEARCH, $lead->source_type);
        $this->assertSame('Marketing', $lead->meta['role_or_type']);
        $this->assertSame('PT Maju', $lead->meta['company_or_org']);
    }

    public function test_save_falls_back_to_default_maps_schema_when_candidate_has_no_meta(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Maps Empty Schema',
            'mode' => Campaign::MODE_B2B_MAPS,
            'status' => 'active',
        ]);

        $this->actingAs($user)
            ->postJson('/discover/save', [
                'campaign_id' => $campaign->id,
                'items' => [
                    [
                        'name' => 'Warung Kopi',
                        'place_id' => 'maps:warung-kopi',
                        'source_type' => Lead::SOURCE_GOOGLE_MAPS,
                        'entity_type' => Lead::ENTITY_BUSINESS,
                    ],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('campaign_leads_count', 1)
            ->assertJsonPath('campaign_schema.0.key', 'category')
            ->assertJsonPath('campaign_schema.0.type', 'badge')
            ->assertJsonPath('campaign_schema.1.key', 'rating')
            ->assertJsonPath('campaign_schema.2.key', 'address');

        $this->assertSame(Campaign::DEFAULT_SCHEMA, $campaign->fresh()->schema);
    }

    public function test_save_rejects_campaign_owned_by_another_user(): void
    {
        $owner = User::factory()->create();
        $intruder = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $owner->id,
            'name' => 'Owner Campaign',
            'mode' => Campaign::MODE_KOL_CREATOR,
            'status' => 'active',
        ]);

        $this->actingAs($intruder)
            ->postJson('/discover/save', [
                'campaign_id' => $campaign->id,
                'items' => [
                    [
                        'name' => 'Candidate',
                        'place_id' => 'ai:web:candidate',
                    ],
                ],
            ])
            ->assertForbidden();

        $this->assertDatabaseCount('leads', 0);
    }

    public function test_extract_leads_preserves_null_handle_without_fake_slug_and_keeps_email(): void
    {
        $user = User::factory()->create();
        $service = new AiDiscoveryService($user);

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                [
                                    'text' => json_encode([
                                        'leads' => [
                                            [
                                                'name' => 'Artikel Kuliner Bandung',
                                                'phone_raw' => null,
                                                'source_type' => 'ai_web_search',
                                                'entity_type' => 'creator',
                                                'meta' => [
                                                    'handle' => null,
                                                    'platform' => 'web',
                                                    'email' => 'hello@kulinerbandung.id',
                                                    'contact_url' => 'https://kulinerbandung.id/contact',
                                                    'source_url' => 'https://kulinerbandung.id/artikel',
                                                    'ai_score' => 75,
                                                    'ai_reason' => 'Artikel kuliner dengan kontak email.',
                                                ],
                                            ],
                                        ],
                                    ]),
                                ],
                            ],
                        ],
                    ],
                ],
            ], 200),
        ]);

        $items = $service->extractLeads(
            'food vlogger bandung',
            'creator',
            [[
                'title' => 'Artikel Kuliner Bandung',
                'link' => 'https://kulinerbandung.id/artikel',
                'snippet' => 'Hubungi hello@kulinerbandung.id',
            ]],
            'gem-key'
        );

        $this->assertCount(1, $items);
        $this->assertNull($items[0]['meta']['handle']);
        $this->assertSame('hello@kulinerbandung.id', $items[0]['meta']['email']);
        $this->assertSame('https://kulinerbandung.id/contact', $items[0]['website']);
        $this->assertSame('ai:web:artikel-kuliner-bandung', $items[0]['place_id']);
    }

    public function test_extract_leads_ignores_instagram_post_p_and_reel_slugs_as_handle(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response($this->geminiResponse([
                'leads' => [
                    [
                        'name' => 'Syifa Nailul Muna Aljam',
                        'phone_raw' => null,
                        'source_type' => 'ai_web_search',
                        'entity_type' => 'creator',
                        'meta' => [
                            'handle' => null,
                            'platform' => 'instagram',
                            'source_url' => 'https://www.instagram.com/p/DAbc123xyz/',
                            'ai_score' => 70,
                        ],
                    ],
                ],
            ]), 200),
        ]);

        $user = User::factory()->create();
        $service = new AiDiscoveryService($user);

        $items = $service->extractLeads(
            'dosen upi cibiru',
            'creator',
            [[
                'title' => 'Syifa Nailul Muna Aljam',
                'link' => 'https://www.instagram.com/p/DAbc123xyz/',
                'snippet' => 'Postingan UPI',
            ]],
            'gem-key'
        );

        $this->assertCount(1, $items);
        $this->assertNull($items[0]['meta']['handle']);
        $this->assertSame('ai:instagram:syifa-nailul-muna-aljam', $items[0]['place_id']);
    }

    public function test_save_populates_website_from_source_url_and_exports_ai_contact_fields(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'KOL Export Check',
            'mode' => Campaign::MODE_KOL_CREATOR,
            'status' => 'active',
        ]);

        $this->actingAs($user)
            ->postJson('/discover/save', [
                'campaign_id' => $campaign->id,
                'items' => [
                    [
                        'name' => 'Dina Foodie',
                        'place_id' => 'ai:instagram:dinafoodie',
                        'phone_raw' => '0812-3456-7890',
                        'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
                        'entity_type' => Lead::ENTITY_CREATOR,
                        'meta' => [
                            'platform' => 'instagram',
                            'handle' => 'dinafoodie',
                            'email' => 'dina@creator.id',
                            'source_url' => 'https://instagram.com/dinafoodie',
                            'ai_score' => 92,
                        ],
                    ],
                ],
            ])
            ->assertOk();

        $lead = Lead::query()->where('place_id', 'ai:instagram:dinafoodie')->firstOrFail();
        $this->assertSame('https://instagram.com/dinafoodie', $lead->website);
        $this->assertSame('social', $lead->website_type);

        $csvResp = $this->actingAs($user)
            ->get("/dashboard/export?format=csv&campaign_ids={$campaign->id}")
            ->assertOk();

        $csv = $csvResp->streamedContent();
        $this->assertStringContainsString('dina@creator.id', $csv);
        $this->assertStringContainsString('instagram · @dinafoodie', $csv);
        $this->assertStringContainsString('https://instagram.com/dinafoodie', $csv);
    }

    public function test_gemini_503_discovers_fallback_flash_model_and_retries(): void
    {
        Cache::flush();

        Http::fake([
            'generativelanguage.googleapis.com/v1beta/models?*' => Http::response([
                'models' => [
                    [
                        'name' => 'models/gemini-2.5-flash',
                        'state' => 'ACTIVE',
                        'supportedGenerationMethods' => ['generateContent'],
                    ],
                ],
            ], 200),
            'generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent*' => Http::response([
                'error' => [
                    'code' => 503,
                    'message' => 'This model is currently experiencing high demand.',
                ],
            ], 503),
            'generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent*' => Http::sequence()
                ->push([
                    'candidates' => [[
                        'content' => ['parts' => [[
                            'text' => json_encode([
                                'intent' => 'b2b_web',
                                'recommended_source' => 'ai_web_search',
                                'target_entity' => 'person',
                                'search_queries' => ['founder edtech semarang'],
                            ]),
                        ]]],
                    ]],
                ], 200)
                ->push([
                    'candidates' => [[
                        'content' => ['parts' => [[
                            'text' => json_encode([
                                'leads' => [[
                                    'name' => 'Founder Semarang',
                                    'phone_raw' => null,
                                    'source_type' => 'ai_web_search',
                                    'entity_type' => 'person',
                                    'meta' => [
                                        'role_or_type' => 'Founder',
                                        'company_or_org' => 'EdTech ID',
                                        'platform' => 'linkedin',
                                        'source_url' => 'https://linkedin.com/in/founder-semarang',
                                        'ai_score' => 88,
                                    ],
                                ]],
                            ]),
                        ]]],
                    ]],
                ], 200),
            'google.serper.dev/*' => Http::response([
                'organic' => [[
                    'title' => 'Founder Semarang',
                    'link' => 'https://linkedin.com/in/founder-semarang',
                    'snippet' => 'Founder EdTech Semarang',
                ]],
            ], 200),
        ]);

        $user = User::factory()->create();
        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'gem-503-key',
            'web_search_provider' => 'serper',
            'web_search_api_key' => 'serper-key',
        ]);

        $this->actingAs($user)
            ->postJson('/discover/search', [
                'prompt' => 'SaaS EdTech startup founder Semarang',
                'source' => 'web_social',
            ])
            ->assertOk()
            ->assertJsonPath('mode', 'ai_results')
            ->assertJsonPath('items.0.name', 'Founder Semarang');
    }

    public function test_discover_crawls_listicle_page_and_follows_bio_link_for_missing_contacts(): void
    {
        $capturedExtractPrompt = '';

        Http::fake([
            'generativelanguage.googleapis.com/*' => function ($request) use (&$capturedExtractPrompt) {
                $text = (string) ($request->data()['contents'][0]['parts'][0]['text'] ?? '');

                if (str_contains($text, 'Klasifikasikan permintaan')) {
                    return Http::response($this->geminiResponse([
                        'intent' => 'creator_kol',
                        'recommended_source' => 'ai_web_search',
                        'target_entity' => 'creator',
                        'search_queries' => ['rekomendasi food vlogger bandung'],
                    ]), 200);
                }

                $capturedExtractPrompt = $text;

                return Http::response($this->geminiResponse([
                    'leads' => [
                        [
                            'name' => 'Raka Kuliner',
                            'phone_raw' => null,
                            'source_type' => 'ai_web_search',
                            'entity_type' => 'creator',
                            'meta' => [
                                'handle' => '@rakakuliner',
                                'platform' => 'instagram',
                                'contact_url' => 'https://linktr.ee/rakakuliner',
                                'source_url' => 'https://blogkuliner.test/daftar-food-vlogger',
                                'ai_score' => 92,
                            ],
                        ],
                    ],
                ]), 200);
            },
            'google.serper.dev/*' => Http::response([
                'organic' => [[
                    'title' => 'Daftar Food Vlogger Bandung',
                    'link' => 'https://blogkuliner.test/daftar-food-vlogger',
                    'snippet' => 'Artikel daftar food creator Bandung.',
                ]],
            ], 200),
            'blogkuliner.test/*' => Http::response(
                '<html><body><h1>15 Food Vlogger Bandung</h1><p>1. Raka Kuliner (@rakakuliner) — WA 081299990000</p></body></html>',
                200,
                ['Content-Type' => 'text/html']
            ),
            'linktr.ee/*' => Http::response(
                '<html><body><a href="https://wa.me/6281299990000">Endorse WA</a><a href="mailto:raka@kuliner.id">Email</a></body></html>',
                200,
                ['Content-Type' => 'text/html']
            ),
        ]);

        $user = User::factory()->create();
        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'gem-key',
            'web_search_provider' => 'serper',
            'web_search_api_key' => 'serper-key',
        ]);

        $this->actingAs($user)
            ->postJson('/discover/search', [
                'prompt' => 'food vlogger Bandung',
                'source' => 'web_social',
            ])
            ->assertOk()
            ->assertJsonPath('mode', 'ai_results')
            ->assertJsonPath('items.0.phone_wa', '6281299990000')
            ->assertJsonPath('items.0.meta.email', 'raka@kuliner.id');

        $this->assertStringContainsString('15 Food Vlogger Bandung', $capturedExtractPrompt);
        $this->assertStringContainsString('found_contacts', $capturedExtractPrompt);
    }

    public function test_discover_uses_free_duckduckgo_fallback_when_search_key_missing_or_quota_exceeded(): void
    {
        $ddgHtml = <<<'HTML'
<html><body>
    <div class="result__body">
        <a class="result__a" href="https://duckduckgo.com/l/?uddg=https%3A%2F%2Fdirektori.test%2Fdosen-cibiru">Daftar Dosen UPI Cibiru</a>
        <a class="result__snippet">Direktori resmi dosen UPI Kampus Cibiru</a>
    </div>
</body></html>
HTML;

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::sequence()
                ->push($this->geminiResponse([
                    'intent' => 'b2b_web',
                    'recommended_source' => 'ai_web_search',
                    'target_entity' => 'person',
                    'search_queries' => ['dosen upi kampus cibiru'],
                ]))
                ->push($this->geminiResponse([
                    'leads' => [[
                        'name' => 'Dr. Andi Dosen',
                        'phone_raw' => '081344445555',
                        'source_type' => 'ai_web_search',
                        'entity_type' => 'person',
                        'meta' => [
                            'role_or_type' => 'Dosen',
                            'company_or_org' => 'UPI Cibiru',
                            'platform' => 'web',
                            'source_url' => 'https://direktori.test/dosen-cibiru',
                            'ai_score' => 90,
                        ],
                    ]],
                ])),
            'html.duckduckgo.com/*' => Http::response($ddgHtml, 200, ['Content-Type' => 'text/html']),
            'direktori.test/*' => Http::response(
                '<html><body><p>Dr. Andi Dosen — Kontak 081344445555</p></body></html>',
                200,
                ['Content-Type' => 'text/html']
            ),
        ]);

        $user = User::factory()->create();
        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'gem-key',
            'web_search_api_key' => null,
        ]);

        $this->actingAs($user)
            ->postJson('/discover/search', [
                'prompt' => 'dosen upi kampus cibiru',
                'source' => 'web_social',
            ])
            ->assertOk()
            ->assertJsonPath('mode', 'ai_results')
            ->assertJsonPath('items.0.name', 'Dr. Andi Dosen')
            ->assertJsonPath('items.0.phone_wa', '6281344445555');
    }

    public function test_prepare_google_query_requires_authentication(): void
    {
        $this->postJson('/discover/prepare-google-query', [
            'prompt' => 'podcaster teknologi indonesia',
        ])->assertUnauthorized();
    }

    public function test_prepare_google_query_uses_gemini_and_caches_result(): void
    {
        $user = User::factory()->create();
        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'gem-key',
        ]);

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [[
                    'content' => [
                        'parts' => [[
                            'text' => json_encode([
                                'google_query' => '("podcaster teknologi" OR "tech podcast") (site:instagram.com OR site:linktr.ee OR site:youtube.com) (kontak OR "wa.me" OR email) -site:kompas.com',
                                'entity_type' => 'creator',
                            ]),
                        ]],
                    ],
                ]],
            ], 200),
        ]);

        $this->actingAs($user)
            ->postJson('/discover/prepare-google-query', [
                'prompt' => 'podcaster teknologi indonesia',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('used_ai', true)
            ->assertJsonPath('entity_type', 'creator')
            ->assertJsonPath('google_query', '("podcaster teknologi" OR "tech podcast") (site:instagram.com OR site:linktr.ee OR site:youtube.com) (kontak OR "wa.me" OR email) -site:kompas.com');

        // Second identical request should hit the 60-minute cache without calling Gemini again.
        $this->actingAs($user)
            ->postJson('/discover/prepare-google-query', [
                'prompt' => '  podcaster teknologi indonesia  ',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('used_ai', true)
            ->assertJsonPath('entity_type', 'creator');

        Http::assertSentCount(1);
    }

    public function test_prepare_google_query_falls_back_gracefully_and_preserves_manual_operators(): void
    {
        $user = User::factory()->create();

        // 1) Missing Gemini key -> instant neutral contact fallback
        $this->actingAs($user)
            ->postJson('/discover/prepare-google-query', [
                'prompt' => 'arsitek bandung',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('used_ai', false)
            ->assertJsonPath('entity_type', 'auto')
            ->assertJsonPath('google_query', 'arsitek bandung (kontak OR whatsapp OR "wa.me" OR email OR "gmail.com" OR linktr.ee) -site:kompas.com -site:tribunnews.com');

        // 2) Gemini 503 outage -> still returns 200 neutral fallback
        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'gem-key',
        ]);

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'error' => ['message' => 'This model is currently experiencing high demand'],
            ], 503),
        ]);

        $this->actingAs($user)
            ->postJson('/discover/prepare-google-query', [
                'prompt' => 'eo wedding jakarta',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('used_ai', false)
            ->assertJsonPath('entity_type', 'auto')
            ->assertJsonPath('google_query', 'eo wedding jakarta (kontak OR whatsapp OR "wa.me" OR email OR "gmail.com" OR linktr.ee) -site:kompas.com -site:tribunnews.com');

        // 3) Manual Google operator -> pass through untouched without calling Gemini
        Http::fake();

        $this->actingAs($user)
            ->postJson('/discover/prepare-google-query', [
                'prompt' => 'site:linktr.ee video editor',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('used_ai', false)
            ->assertJsonPath('entity_type', 'auto')
            ->assertJsonPath('google_query', 'site:linktr.ee video editor');

        Http::assertNothingSent();
    }

    public function test_discover_builds_four_dynamic_suggestions_from_historical_memory(): void
    {
        $user = User::factory()->create();

        // 1) User searches "dosen upi cibiru" -> API immediately returns 4 related academic + default chips
        $prepResp = $this->actingAs($user)
            ->postJson('/discover/prepare-google-query', [
                'prompt' => 'dosen upi cibiru',
            ])
            ->assertOk();

        $prepSuggestions = $prepResp->json('suggestions');
        $this->assertCount(4, $prepSuggestions);
        $this->assertStringContainsString('UPI', $prepSuggestions[0]['label']);

        // 2) User also has a Video Editor campaign in DB -> GET /discover merges both topics into 4 related pills
        Campaign::create([
            'user_id' => $user->id,
            'name' => 'Video Editors',
            'keyword' => 'video editor',
            'location' => 'Bandung',
            'mode' => Campaign::MODE_KOL_CREATOR,
            'status' => 'active',
        ]);

        $this->actingAs($user)
            ->get('/discover')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Discover/Index')
                ->has('suggestions', 4)
                ->where('suggestions.0.source', 'web_social')
                ->where('suggestions.2.source', 'google_search')
            );
    }

    public function test_discover_auto_supports_anthropic_claude_and_brave_search(): void
    {
        $user = User::factory()->create();

        UserAiSetting::create([
            'user_id' => $user->id,
            'ai_provider' => 'anthropic',
            'ai_model' => 'claude-3-5-haiku-latest',
            'ai_api_key' => 'sk-ant-live-key',
            'web_search_provider' => 'brave',
            'web_search_api_key' => 'brave-live-key',
        ]);

        Http::fake([
            'api.anthropic.com/*' => Http::sequence()
                ->push([
                    'content' => [[
                        'text' => json_encode([
                            'intent' => 'creator_kol',
                            'recommended_source' => 'ai_web_search',
                            'target_entity' => 'creator',
                            'search_queries' => ['video editor jakarta instagram whatsapp'],
                        ]),
                    ]],
                ], 200)
                ->push([
                    'content' => [[
                        'text' => json_encode([
                            'leads' => [
                                [
                                    'name' => 'Raka Visual Studio',
                                    'phone_raw' => '0812-3456-7890',
                                    'source_type' => 'ai_web_search',
                                    'entity_type' => 'creator',
                                    'notes' => 'Commercial reels & editing Jakarta',
                                    'meta' => [
                                        'handle' => '@rakavisual',
                                        'platform' => 'instagram',
                                        'source_url' => 'https://instagram.com/rakavisual',
                                    ],
                                ],
                            ],
                        ]),
                    ]],
                ], 200),
            'api.search.brave.com/*' => Http::response([
                'web' => [
                    'results' => [
                        [
                            'title' => 'Raka Visual Studio (@rakavisual)',
                            'url' => 'https://instagram.com/rakavisual',
                            'description' => 'Video editor Jakarta WA 081234567890',
                        ],
                    ],
                ],
            ], 200),
        ]);

        $this->actingAs($user)
            ->postJson('/discover/search', [
                'prompt' => 'video editor di Jakarta',
                'source' => 'auto',
            ])
            ->assertOk()
            ->assertJsonPath('mode', 'ai_results')
            ->assertJsonCount(1, 'items')
            ->assertJsonPath('items.0.name', 'Raka Visual Studio')
            ->assertJsonPath('items.0.phone_wa', '6281234567890');

        Http::assertSent(fn ($request) => $request->url() === 'https://api.anthropic.com/v1/messages'
            && $request->hasHeader('x-api-key', 'sk-ant-live-key'));

        Http::assertSent(fn ($request) => str_contains($request->url(), 'api.search.brave.com/res/v1/web/search')
            && $request->hasHeader('X-Subscription-Token', 'brave-live-key'));
    }

    public function test_discover_auto_supports_openai_compatible_and_exa_custom_search(): void
    {
        $user = User::factory()->create();

        UserAiSetting::create([
            'user_id' => $user->id,
            'ai_provider' => 'openrouter',
            'ai_model' => 'openai/gpt-4o-mini',
            'ai_api_key' => 'sk-or-live-key',
            'web_search_provider' => 'exa',
            'web_search_api_key' => 'exa-live-key',
        ]);

        Http::fake([
            'openrouter.ai/*' => Http::sequence()
                ->push([
                    'choices' => [[
                        'message' => [
                            'content' => json_encode([
                                'intent' => 'agency_b2b',
                                'recommended_source' => 'ai_web_search',
                                'target_entity' => 'business',
                                'search_queries' => ['digital marketing agency bandung whatsapp'],
                            ]),
                        ],
                    ]],
                ], 200)
                ->push([
                    'choices' => [[
                        'message' => [
                            'content' => json_encode([
                                'leads' => [
                                    [
                                        'name' => 'Sora Creative Agency',
                                        'phone_raw' => '0819-8765-4321',
                                        'source_type' => 'ai_web_search',
                                        'entity_type' => 'business',
                                        'notes' => 'B2B growth agency Bandung',
                                        'meta' => [
                                            'website' => 'https://soracreative.id',
                                            'platform' => 'web',
                                            'source_url' => 'https://soracreative.id',
                                        ],
                                    ],
                                ],
                            ]),
                        ],
                    ]],
                ], 200),
            'api.exa.ai/*' => Http::response([
                'results' => [
                    [
                        'title' => 'Sora Creative Agency Bandung',
                        'url' => 'https://soracreative.id',
                        'text' => 'Digital marketing agency Bandung WA 081987654321',
                    ],
                ],
            ], 200),
        ]);

        $this->actingAs($user)
            ->postJson('/discover/search', [
                'prompt' => 'digital marketing agency di Bandung',
                'source' => 'auto',
            ])
            ->assertOk()
            ->assertJsonPath('mode', 'ai_results')
            ->assertJsonCount(1, 'items')
            ->assertJsonPath('items.0.name', 'Sora Creative Agency')
            ->assertJsonPath('items.0.phone_wa', '6281987654321');

        Http::assertSent(fn ($request) => str_contains($request->url(), 'openrouter.ai/api/v1/chat/completions')
            && $request->hasHeader('Authorization', 'Bearer sk-or-live-key'));

        Http::assertSent(fn ($request) => $request->url() === 'https://api.exa.ai/search'
            && $request->hasHeader('x-api-key', 'exa-live-key'));
    }
}
