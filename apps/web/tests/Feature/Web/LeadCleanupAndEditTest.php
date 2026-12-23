<?php

namespace Tests\Feature\Web;

use App\Models\Campaign;
use App\Models\Lead;
use App\Models\User;
use App\Models\UserAiSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class LeadCleanupAndEditTest extends TestCase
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

    public function test_user_can_manually_edit_all_lead_contact_and_profile_fields(): void
    {
        $user = User::factory()->create();
        $other = User::factory()->create();

        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Test Database AI 2',
            'keyword' => 'video editor jakarta',
            'mode' => 'ai',
            'status' => 'active',
        ]);

        $lead = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ai:web:kiosk99',
            'name' => 'KiosK99 Digital Workshop Official: TikTok, Instagram, Facebook',
            'status' => 'cold',
            'entity_type' => 'creator',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'website' => 'https://linktr.ee/kiosk99digital',
            'meta' => [
                'email' => 'burriss@aaron.burriss',
                'platform' => 'web',
                'handle' => 'kiosk99digital',
            ],
        ]);

        // Ownership guard
        $this->actingAs($other)
            ->patchJson("/leads/{$lead->id}", ['name' => 'Hacked'])
            ->assertForbidden();

        // Full edit with international WA fallback
        $this->actingAs($user)
            ->patch("/leads/{$lead->id}", [
                'name' => 'KiosK99 Digital Workshop',
                'phone_raw' => '+263 786 273 957',
                'email' => 'halo@kiosk99.id',
                'category' => 'Digital Marketing Workshop',
                'company_or_org' => 'KiosK99 Studio',
                'platform' => 'linktree',
                'handle' => '@kiosk99.id',
                'website' => 'https://kiosk99.id',
                'address' => 'Jakarta Selatan',
            ])
            ->assertRedirect();

        $lead->refresh();
        $this->assertSame('KiosK99 Digital Workshop', $lead->name);
        $this->assertSame('263786273957', $lead->phone_wa);
        $this->assertSame('Digital Marketing Workshop', $lead->category);
        $this->assertSame('Jakarta Selatan', $lead->address);
        $this->assertSame('real', $lead->website_type);
        $this->assertSame('halo@kiosk99.id', $lead->meta['email']);
        $this->assertSame('KiosK99 Studio', $lead->meta['company_or_org']);
        $this->assertSame('linktree', $lead->meta['platform']);
        $this->assertSame('kiosk99.id', $lead->meta['handle']);

        // Clearing email removes meta.email cleanly
        $this->actingAs($user)
            ->patchJson("/leads/{$lead->id}", [
                'phone_raw' => '0812-9988-7766',
                'email' => '',
            ])
            ->assertOk();

        $lead->refresh();
        $this->assertSame('6281299887766', $lead->phone_wa);
        $this->assertArrayNotHasKey('email', $lead->meta);
    }

    public function test_ai_clean_uses_campaign_keyword_context_and_removes_bogus_email(): void
    {
        $user = User::factory()->create();
        UserAiSetting::create([
            'user_id' => $user->id,
            'gemini_api_key' => 'gem-key',
        ]);

        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'KOL Video Editor',
            'keyword' => 'video editor tiktok jakarta',
            'mode' => 'ai',
            'status' => 'active',
            'schema' => [
                ['key' => 'role_or_type', 'label' => 'Role', 'type' => 'badge'],
                ['key' => 'platform', 'label' => 'Platform', 'type' => 'badge'],
            ],
        ]);

        $lead = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ai:web:kiosk99',
            'name' => 'KiosK99 Digital Workshop Official: TikTok, Instagram, Facebook',
            'status' => 'cold',
            'phone_raw' => '62895402306421',
            'phone_wa' => '62895402306421',
            'entity_type' => 'creator',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'website' => 'https://linktr.ee/kiosk99digital',
            'notes' => '... Indonesia • TikTok Ads Marketing • Kursus Video Editor ...',
            'meta' => [
                'email' => 'burriss@aaron.burriss',
                'platform' => 'web',
                'handle' => 'kiosk99digital',
                'ai_reason' => 'Diekstrak langsung (mode fallback).',
            ],
        ]);

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [[
                    'content' => [
                        'parts' => [[
                            'text' => json_encode([
                                'items' => [[
                                    'id' => $lead->id,
                                    'name' => 'KiosK99 Digital Workshop',
                                    'category' => 'TikTok & Video Editor Workshop',
                                    'entity_type' => 'organization',
                                    'role_or_type' => 'Workshop & Video Editor',
                                    'company_or_org' => 'KiosK99 Digital',
                                    'platform' => 'linktree',
                                    'handle' => 'kiosk99digital',
                                    'notes' => 'Menyediakan workshop TikTok Ads Marketing dan kelas video editing smartphone.',
                                    'ai_reason' => 'Cocok dengan keyword video editor tiktok jakarta.',
                                    'clear_bogus_email' => true,
                                ]],
                            ]),
                        ]],
                    ],
                ]],
            ], 200),
        ]);

        $this->actingAs($user)
            ->postJson('/leads/ai-clean', ['ids' => [$lead->id]])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('used_ai', true)
            ->assertJsonPath('updated_count', 1);

        Http::assertSent(function ($request): bool {
            $body = $request->body();

            return str_contains($body, 'video editor tiktok jakarta')
                && str_contains($body, 'KOL Video Editor');
        });

        $lead->refresh();
        $this->assertSame('KiosK99 Digital Workshop', $lead->name);
        $this->assertSame('TikTok & Video Editor Workshop', $lead->category);
        $this->assertSame('organization', $lead->entity_type);
        $this->assertSame('62895402306421', $lead->phone_wa);
        $this->assertSame('Menyediakan workshop TikTok Ads Marketing dan kelas video editing smartphone.', $lead->notes);
        $this->assertArrayNotHasKey('email', $lead->meta);
        $this->assertSame('linktree', $lead->meta['platform']);
        $this->assertSame('Cocok dengan keyword video editor tiktok jakarta.', $lead->meta['ai_reason']);
    }

    public function test_ai_clean_falls_back_deterministically_without_gemini_key(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Editor Jakarta',
            'keyword' => 'video editor freelance',
            'mode' => 'ai',
            'status' => 'active',
        ]);

        $lead = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ai:web:kelvin',
            'name' => 'kelvin.yurcel Official: Instagram, TikTok',
            'status' => 'cold',
            'entity_type' => 'creator',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'website' => 'https://linktr.ee/kelvin.yurcel',
            'notes' => '... Director • Video Editor • Read more',
            'meta' => [
                'email' => 'burriss@aaron.burriss',
                'handle' => 'kelvin.yurcel',
            ],
        ]);

        $this->actingAs($user)
            ->postJson('/leads/ai-clean', ['ids' => [$lead->id]])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('used_ai', false)
            ->assertJsonPath('updated_count', 1);

        $lead->refresh();
        $this->assertSame('kelvin.yurcel', $lead->name);
        $this->assertSame('Director, Video Editor', $lead->notes);
        $this->assertArrayNotHasKey('email', $lead->meta);
        $this->assertSame('linktree', $lead->meta['platform']);
    }

    public function test_ai_clean_ignores_database_name_pollution_and_infers_specialty_from_bio(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Test Database AI 2',
            'keyword' => null,
            'mode' => 'ai',
            'status' => 'active',
        ]);

        $lead = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ai:web:luky',
            'name' => 'LUKY TRIMANSYAH',
            'category' => 'Test Database AI 2',
            'status' => 'cold',
            'entity_type' => 'creator',
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'website' => 'https://linktr.ee/Lukytrimansyah',
            'notes' => 'Dynamic Video Editor and visual storyteller with 4 years of experience as a Graphic Designer.',
            'meta' => [
                'handle' => 'lukytrimansyah',
                'role_or_type' => 'Test Database AI 2',
                'ai_reason' => 'Relevan dengan pencarian "Test Database AI 2".',
            ],
        ]);

        $this->actingAs($user)
            ->postJson('/leads/ai-clean', ['ids' => [$lead->id]])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('updated_count', 1);

        $lead->refresh();
        $this->assertSame('Video Editor · Graphic Designer', $lead->category);
        $this->assertSame('Video Editor · Graphic Designer', $lead->meta['role_or_type']);
        $this->assertSame('Profil teridentifikasi: Video Editor · Graphic Designer.', $lead->meta['ai_reason']);
    }

    public function test_ai_clean_for_google_maps_normalizes_name_and_category_without_injecting_ai_meta(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Klinik · Bandung',
            'mode' => Lead::SOURCE_GOOGLE_MAPS,
            'status' => 'active',
        ]);

        $mapsLead = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'ChIJ-klinik-1',
            'name' => 'KLINIK GIGI SEHAT ABADI (Promo 50%)',
            'category' => 'DENTAL CLINIC',
            'address' => 'Jl. Dago No. 12, Bandung',
            'google_maps_url' => 'https://www.google.com/maps/place/klinik',
            'status' => 'cold',
            'entity_type' => Lead::ENTITY_BUSINESS,
            'source_type' => Lead::SOURCE_GOOGLE_MAPS,
            'notes' => null,
            'meta' => [
                'platform' => 'google_maps',
                'ai_reason' => 'Relevan dengan pencarian "Klinik · Bandung".',
            ],
        ]);

        $this->actingAs($user)
            ->postJson('/leads/ai-clean', ['ids' => [$mapsLead->id]])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('updated_count', 1);

        $mapsLead->refresh();
        $this->assertSame('Klinik Gigi Sehat Abadi', $mapsLead->name);
        $this->assertSame('Dental Clinic', $mapsLead->category);
        $this->assertNull($mapsLead->notes);
        $this->assertArrayNotHasKey('platform', $mapsLead->meta);
        $this->assertArrayNotHasKey('ai_reason', $mapsLead->meta);
        $this->assertArrayNotHasKey('role_or_type', $mapsLead->meta);
    }
}
