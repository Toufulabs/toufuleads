<?php

namespace Tests\Feature\Web;

use App\Models\Campaign;
use App\Models\Lead;
use App\Models\User;
use App\Models\UserAiSetting;
use App\Models\WaTemplate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OutreachEngineTest extends TestCase
{
    use RefreshDatabase;

    public function test_api_batch_classifies_website_type_and_dashboard_no_website_includes_social_links(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create(['user_id' => $user->id, 'name' => 'web dev resto']);

        Sanctum::actingAs($user);

        $this->postJson('/api/v1/leads/batch', [
            'campaign_id' => $campaign->id,
            'leads' => [
                [
                    'place_id' => 'p-none',
                    'name' => 'Warteg Tanpa Web',
                    'phone_raw' => '0812-3456-7890',
                    'website' => null,
                ],
                [
                    'place_id' => 'p-social',
                    'name' => 'Kafe Pakai IG',
                    'phone_raw' => '0813-2222-3333',
                    'website' => 'https://www.instagram.com/kafepakaiig',
                ],
                [
                    'place_id' => 'p-real',
                    'name' => 'Resto Domain Resmi',
                    'phone_raw' => null,
                    'website' => 'https://restoresmi.co.id',
                ],
            ],
        ])->assertOk();

        $this->assertDatabaseHas('leads', [
            'place_id' => 'p-social',
            'website_type' => 'social',
        ]);
        $this->assertDatabaseHas('leads', [
            'place_id' => 'p-real',
            'website_type' => 'real',
        ]);

        // no_website=1 includes both 'none' and 'social', excluding 'real'
        $this->actingAs($user)
            ->get('/dashboard?no_website=1')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard')
                ->has('leads.data', 2)
                ->has('waTemplates', 3)
            );

        // wa_filter=missing surfaces leads without phone_wa for cleanup
        $this->actingAs($user)
            ->get('/dashboard?wa_filter=missing')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Dashboard')
                ->has('leads.data', 1)
                ->where('leads.data.0.name', 'Resto Domain Resmi')
            );
    }

    public function test_dashboard_sorting_follow_up_filter_and_queue_view(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create(['user_id' => $user->id, 'name' => 'Clinic']);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 's-low',
            'name' => 'Low Reviews Due',
            'phone_wa' => '628111111111',
            'rating' => 4.2,
            'reviews_count' => 10,
            'next_follow_up_at' => now()->subDay(),
        ]);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 's-high',
            'name' => 'Top Reviews Future',
            'phone_wa' => '628222222222',
            'rating' => 4.9,
            'reviews_count' => 250,
            'next_follow_up_at' => now()->addDays(5),
        ]);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 's-nowa',
            'name' => 'No WhatsApp Lead',
            'phone_wa' => null,
            'rating' => 5.0,
            'reviews_count' => 500,
        ]);

        $this->actingAs($user)
            ->get('/dashboard?sort=reviews')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('stats.due', 1)
                ->where('leads.data.0.name', 'No WhatsApp Lead')
                ->where('leads.data.1.name', 'Top Reviews Future')
            );

        $this->actingAs($user)
            ->get('/dashboard?follow_up=1')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('leads.data', 1)
                ->where('leads.data.0.name', 'Low Reviews Due')
            );

        // Queue mode strictly loads WA-ready leads
        $this->actingAs($user)
            ->get('/dashboard?view=queue')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.view', 'queue')
                ->has('queueLeads', 2)
            );
    }

    public function test_inline_contact_edit_and_log_contact_follow_up_updates(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create(['user_id' => $user->id, 'name' => 'Resto']);

        $lead = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'edit-1',
            'name' => 'Bakso Enak',
            'status' => 'cold',
            'phone_raw' => null,
            'phone_wa' => null,
            'website' => null,
        ]);

        $this->actingAs($user)
            ->patch("/leads/{$lead->id}", [
                'phone_raw' => '0812-9988-7766',
                'website' => 'https://instagram.com/baksoenak',
                'category' => 'Bakso restaurant',
            ])
            ->assertRedirect();

        $lead->refresh();
        $this->assertSame('6281299887766', $lead->phone_wa);
        $this->assertSame('social', $lead->website_type);
        $this->assertSame('Bakso restaurant', $lead->category);

        // Logging contact marks last_contacted_at, promotes cold->warm, and sets default follow-up
        $this->actingAs($user)
            ->patch("/leads/{$lead->id}", [
                'log_contact' => true,
            ])
            ->assertRedirect();

        $lead->refresh();
        $this->assertSame('warm', $lead->status);
        $this->assertNotNull($lead->last_contacted_at);
        $this->assertNotNull($lead->next_follow_up_at);
    }

    public function test_user_can_manage_own_wa_templates_and_cannot_modify_others(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $otherTemplate = WaTemplate::create([
            'user_id' => $otherUser->id,
            'name' => 'Other Pitch',
            'body' => 'Other body',
            'is_default' => true,
        ]);

        $this->actingAs($user)
            ->post('/wa-templates', [
                'name' => 'Custom Pitch',
                'body' => 'Halo {name}, promo web khusus {category}.',
                'is_default' => true,
            ])
            ->assertRedirect();

        $template = $user->waTemplates()->firstOrFail();
        $this->assertSame('Custom Pitch', $template->name);
        $this->assertTrue($template->is_default);

        $this->actingAs($user)
            ->patch("/wa-templates/{$template->id}", [
                'name' => 'Updated Pitch',
            ])
            ->assertRedirect();
        $this->assertSame('Updated Pitch', $template->fresh()->name);

        $this->actingAs($user)
            ->patch("/wa-templates/{$otherTemplate->id}", ['name' => 'Hacked'])
            ->assertForbidden();

        $this->actingAs($user)
            ->delete("/wa-templates/{$otherTemplate->id}")
            ->assertForbidden();

        $this->actingAs($user)
            ->delete("/wa-templates/{$template->id}")
            ->assertRedirect();
        $this->assertDatabaseMissing('wa_templates', ['id' => $template->id]);
    }

    public function test_workspace_shared_props_neutral_website_filter_and_find_businesses_redirect(): void
    {
        $user = User::factory()->create();
        $campaign = Campaign::create(['user_id' => $user->id, 'name' => 'Coffee Shop · Bandung']);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'wf-real',
            'name' => 'Kopi Punya Web',
            'phone_wa' => '628111111111',
            'website' => 'https://kopipunyaweb.id',
        ]);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'wf-social',
            'name' => 'Kopi Pakai IG',
            'phone_wa' => '628222222222',
            'website' => 'https://instagram.com/kopipakaiig',
        ]);

        $this->actingAs($user)
            ->get('/dashboard?website_filter=real')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('filters.website_filter', 'real')
                ->has('leads.data', 1)
                ->where('leads.data.0.name', 'Kopi Punya Web')
                ->where('workspace.totalCount', 2)
                ->where('workspace.waCount', 2)
                ->where('workspace.campaigns.0.leads_count', 2)
                ->where('waTemplates.0.name', 'Penawaran Jasa / B2B')
            );

        $this->actingAs($user)
            ->post('/campaigns', [
                'name' => 'Klinik Gigi · Surabaya',
                'keyword' => 'klinik gigi',
                'location' => 'Surabaya',
                'open_in_dashboard' => true,
            ])
            ->assertRedirect();

        $created = Campaign::where('name', 'Klinik Gigi · Surabaya')->firstOrFail();
        $this->assertSame('klinik gigi', $created->keyword);
    }

    public function test_user_can_save_default_offer_profile_and_lock_per_database_niche_and_template(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $this->actingAs($user)
            ->post('/settings/ai', [
                'default_offer_profile' => 'Saya Web Developer penyedia sistem booking UMKM.',
            ])
            ->assertRedirect('/settings/ai');

        $this->assertSame(
            'Saya Web Developer penyedia sistem booking UMKM.',
            $user->fresh()->aiSetting->default_offer_profile,
        );

        $otherTpl = WaTemplate::create([
            'user_id' => $otherUser->id,
            'name' => 'Other User Tpl',
            'body' => 'Halo {name}',
            'is_default' => true,
        ]);

        $tpl = WaTemplate::create([
            'user_id' => $user->id,
            'name' => 'Template Vlogger',
            'body' => 'Halo kak {name}, yuk collab konten {category}!',
            'is_default' => false,
        ]);

        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Food Vlogger Bandung',
            'keyword' => 'food vlogger',
            'location' => 'Bandung',
        ]);

        // Cross-tenant template locking must be rejected
        $this->actingAs($user)
            ->from('/campaigns')
            ->patch("/campaigns/{$campaign->id}", [
                'default_wa_template_id' => $otherTpl->id,
            ])
            ->assertSessionHasErrors('default_wa_template_id');

        $this->actingAs($user)
            ->patch("/campaigns/{$campaign->id}", [
                'offer_niche' => 'KOL & Endorsement',
                'offer_context' => 'Kerjasama review menu kafe baru',
                'default_wa_template_id' => $tpl->id,
            ])
            ->assertRedirect();

        $campaign->refresh();
        $this->assertSame('KOL & Endorsement', $campaign->offer_niche);
        $this->assertSame('Kerjasama review menu kafe baru', $campaign->offer_context);
        $this->assertSame($tpl->id, $campaign->default_wa_template_id);

        Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'vlogger-1',
            'name' => 'Rasa Bandung',
            'phone_wa' => '6281122334455',
            'status' => 'cold',
        ]);

        $this->actingAs($user)
            ->get("/dashboard?campaign_id={$campaign->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('default_offer_profile', 'Saya Web Developer penyedia sistem booking UMKM.')
                ->where('campaigns.0.offer_niche', 'KOL & Endorsement')
                ->where('campaigns.0.default_wa_template_id', $tpl->id)
                ->where('leads.data.0.campaign.default_wa_template_id', $tpl->id)
            );
    }

    public function test_generate_campaign_template_uses_ai_and_falls_back_gracefully(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Klinik Gigi Jakarta',
            'keyword' => 'klinik gigi',
            'location' => 'Jakarta',
        ]);

        $this->actingAs($otherUser)
            ->postJson("/campaigns/{$campaign->id}/generate-template")
            ->assertForbidden();

        // 1) Without AI key -> clean deterministic template created & locked
        config(['services.gemini.api_key' => null]);

        $fallbackResp = $this->actingAs($user)
            ->postJson("/campaigns/{$campaign->id}/generate-template", [
                'offer_niche' => 'Jasa Website Klinik',
                'offer_context' => 'sistem booking pasien via WhatsApp',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('used_ai', false)
            ->assertJsonPath('fallback_reason', 'no_ai_key');

        $fallbackTplId = $fallbackResp->json('template.id');
        $this->assertNotNull($fallbackTplId);
        $this->assertSame($fallbackTplId, $campaign->fresh()->default_wa_template_id);
        $this->assertStringContainsString('{name}', (string) $fallbackResp->json('template.body'));

        // 2) With AI key -> uses AI JSON response and updates lock
        UserAiSetting::create([
            'user_id' => $user->id,
            'ai_provider' => UserAiSetting::PROVIDER_GEMINI,
            'gemini_api_key' => 'gem-outreach-key',
        ]);

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [[
                    'content' => [
                        'parts' => [[
                            'text' => json_encode([
                                'name' => 'Booking Web Klinik',
                                'body' => 'Halo tim {name}, saya lihat klinik {category} Anda di {location} punya review bagus. Apakah berkenan kami bantu sistem booking WhatsApp otomatis?',
                            ]),
                        ]],
                    ],
                ]],
            ], 200),
        ]);

        $aiResp = $this->actingAs($user)
            ->postJson("/campaigns/{$campaign->id}/generate-template", [
                'offer_niche' => 'Jasa Website Klinik',
                'offer_context' => 'sistem booking pasien via WhatsApp',
            ])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('used_ai', true)
            ->assertJsonPath('template.name', 'Booking Web Klinik');

        $this->assertSame($aiResp->json('template.id'), $campaign->fresh()->default_wa_template_id);
    }

    public function test_generate_lead_pitch_personalizes_with_ai_and_falls_back_without_key(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $campaign = Campaign::create([
            'user_id' => $user->id,
            'name' => 'Video Editors',
            'offer_niche' => 'Rekrutmen Freelance Video Editor',
            'offer_context' => 'proyek editing reels rutin bulanan',
        ]);

        $lead = Lead::create([
            'user_id' => $user->id,
            'campaign_id' => $campaign->id,
            'place_id' => 'pitch-lead-1',
            'name' => 'Raka Visual',
            'category' => 'Video Editor',
            'entity_type' => 'creator',
            'phone_wa' => '6281234567890',
            'notes' => 'Specialist Adobe Premiere & CapCut Jakarta',
            'meta' => ['platform' => 'instagram', 'handle' => 'rakavisual'],
        ]);

        $this->actingAs($otherUser)
            ->postJson("/leads/{$lead->id}/generate-pitch")
            ->assertForbidden();

        // 1) Deterministic fallback when no AI key exists
        config(['services.gemini.api_key' => null]);

        $this->actingAs($user)
            ->postJson("/leads/{$lead->id}/generate-pitch")
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('used_ai', false)
            ->assertJsonPath('fallback_reason', 'no_ai_key');

        // 2) AI-personalized pitch with configured provider
        UserAiSetting::create([
            'user_id' => $user->id,
            'ai_provider' => UserAiSetting::PROVIDER_GEMINI,
            'gemini_api_key' => 'gem-pitch-key',
        ]);

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [[
                    'content' => [
                        'parts' => [[
                            'text' => json_encode([
                                'message' => 'Halo kak Raka Visual, saya lihat portofolio editing Reels Anda rapi sekali. Kebetulan kami sedang cari partner untuk proyek editing reels rutin bulanan, apakah terbuka ngobrol sebentar?',
                            ]),
                        ]],
                    ],
                ]],
            ], 200),
        ]);

        $this->actingAs($user)
            ->postJson("/leads/{$lead->id}/generate-pitch")
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('used_ai', true)
            ->assertJsonPath(
                'message',
                'Halo kak Raka Visual, saya lihat portofolio editing Reels Anda rapi sekali. Kebetulan kami sedang cari partner untuk proyek editing reels rutin bulanan, apakah terbuka ngobrol sebentar?',
            );
    }
}
