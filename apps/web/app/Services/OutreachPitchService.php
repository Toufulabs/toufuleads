<?php

namespace App\Services;

use App\Models\Campaign;
use App\Models\Lead;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Throwable;

class OutreachPitchService
{
    /**
     * Generate a reusable WhatsApp template tailored to a Campaign/Database niche & offer.
     *
     * @return array{ok: bool, used_ai: bool, name: string, body: string, fallback_reason: ?string}
     */
    public function generateCampaignTemplate(
        User $user,
        Campaign $campaign,
        ?string $offerNiche = null,
        ?string $offerContext = null
    ): array {
        $setting = $user->aiSetting()->first();
        $niche = $this->cleanText($offerNiche) ?? $this->cleanText($campaign->offer_niche);
        $offer = $this->cleanText($offerContext)
            ?? $this->cleanText($campaign->offer_context)
            ?? $this->cleanText($setting?->default_offer_profile);

        $fallback = $this->buildFallbackTemplate($campaign, $niche, $offer);

        $ai = new AiDiscoveryService($user);
        $keys = $ai->resolveKeys();

        if (! ($keys['ai_ready'] ?? false)) {
            return [
                'ok' => true,
                'used_ai' => false,
                'name' => $fallback['name'],
                'body' => $fallback['body'],
                'fallback_reason' => 'no_ai_key',
            ];
        }

        $instructions = <<<'TEXT'
Kamu adalah copywriter outreach WhatsApp B2B/KOL Indonesia yang natural, singkat, sopan, dan tidak terkesan spam.
Buatlah 1 template pesan WhatsApp pembuka dalam Bahasa Indonesia untuk database prospek berikut.
Aturan:
1. WAJIB memakai minimal placeholder `{name}` dan boleh memakai `{category}` atau `{location}` bila relevan.
2. Maksimal 2–3 kalimat singkat yang cocok dibaca di WhatsApp (tanpa emoji berlebihan, tanpa kata klise spam).
3. Harus mencerminkan tujuan/penawaran pengirim bila diberikan, dan jangan pernah menyebut "Google Maps" secara kaku kecuali target memang bisnis Maps.
4. Balas HANYA JSON valid:
{"name": "Nama singkat template max 35 karakter", "body": "Isi template WhatsApp"}
TEXT;

        $userText = json_encode([
            'database_name' => $campaign->name,
            'target_keyword' => $campaign->keyword,
            'target_location' => $campaign->location,
            'offer_niche' => $niche,
            'sender_offer' => $offer,
        ], JSON_UNESCAPED_UNICODE);

        try {
            $decoded = $ai->generateJson(
                (string) ($keys['ai_key'] ?? ''),
                $instructions,
                (string) $userText,
                16,
                600,
                3
            );

            $name = $this->cleanText($decoded['name'] ?? null);
            $body = $this->cleanText($decoded['body'] ?? null);

            if ($name !== null && $body !== null && str_contains($body, '{name}')) {
                return [
                    'ok' => true,
                    'used_ai' => true,
                    'name' => mb_substr($name, 0, 80),
                    'body' => mb_substr($body, 0, 1500),
                    'fallback_reason' => null,
                ];
            }
        } catch (Throwable $e) {
            Log::warning('AI campaign template generation fell back cleanly', [
                'campaign_id' => $campaign->id,
                'error' => $e->getMessage(),
            ]);
        }

        return [
            'ok' => true,
            'used_ai' => false,
            'name' => $fallback['name'],
            'body' => $fallback['body'],
            'fallback_reason' => 'ai_unavailable',
        ];
    }

    /**
     * Craft a 1-to-1 personalized WhatsApp opening message for a specific Lead.
     *
     * @return array{ok: bool, used_ai: bool, message: string, fallback_reason: ?string}
     */
    public function generateLeadPitch(
        User $user,
        Lead $lead,
        ?string $offerOverride = null
    ): array {
        $lead->loadMissing('campaign:id,name,keyword,location,offer_niche,offer_context,default_wa_template_id');

        $setting = $user->aiSetting()->first();
        $campaign = $lead->campaign;
        $niche = $this->cleanText($campaign?->offer_niche);
        $offer = $this->cleanText($offerOverride)
            ?? $this->cleanText($campaign?->offer_context)
            ?? $this->cleanText($setting?->default_offer_profile);

        $fallbackMessage = $this->buildFallbackLeadPitch($lead, $niche, $offer);

        $ai = new AiDiscoveryService($user);
        $keys = $ai->resolveKeys();

        if (! ($keys['ai_ready'] ?? false)) {
            return [
                'ok' => true,
                'used_ai' => false,
                'message' => $fallbackMessage,
                'fallback_reason' => 'no_ai_key',
            ];
        }

        $meta = is_array($lead->meta) ? $lead->meta : [];

        $instructions = <<<'TEXT'
Kamu adalah asisten outreach WhatsApp profesional di Indonesia.
Tugasmu menulis 1 pesan pembuka WhatsApp personal (1-on-1) yang natural, sopan, hangat, dan langsung relevan dengan profil prospek + penawaran pengirim.
Aturan:
1. Maksimal 2–3 kalimat ringkas (sekitar 180–340 karakter) supaya nyaman dibaca di layar HP.
2. Sapa langsung nama prospek secara natural. Jika ada konteks bio/catatan/platform (mis. konten kreator, klinik, agency, dll), singgung 1 detail relevan secara halus — JANGAN mengarang fakta yang tidak ada di data.
3. Hubungkan mulus ke penawaran/tujuan pengirim (`sender_offer` / `offer_niche`). Jika penawaran kosong, buat sapaan kerja sama yang sopan sesuai profil prospek.
4. Jangan sertakan placeholder `{name}` — tulis pesan final siap kirim.
5. Balas HANYA JSON valid:
{"message": "Teks pesan WhatsApp siap kirim"}
TEXT;

        $userText = json_encode([
            'sender_niche' => $niche,
            'sender_offer' => $offer,
            'database_name' => $campaign?->name,
            'prospect' => [
                'name' => $lead->name,
                'category' => $lead->category,
                'entity_type' => $lead->entity_type,
                'location' => $lead->address ?? $campaign?->location,
                'website' => $lead->website,
                'platform' => $meta['platform'] ?? null,
                'handle' => $meta['handle'] ?? null,
                'role_or_type' => $meta['role_or_type'] ?? null,
                'notes_and_bio' => $lead->notes ?: ($meta['ai_reason'] ?? null),
            ],
        ], JSON_UNESCAPED_UNICODE);

        try {
            $decoded = $ai->generateJson(
                (string) ($keys['ai_key'] ?? ''),
                $instructions,
                (string) $userText,
                16,
                500,
                3
            );

            $message = $this->cleanText($decoded['message'] ?? null);
            if ($message !== null) {
                return [
                    'ok' => true,
                    'used_ai' => true,
                    'message' => mb_substr($message, 0, 1200),
                    'fallback_reason' => null,
                ];
            }
        } catch (Throwable $e) {
            Log::warning('AI lead pitch generation fell back cleanly', [
                'lead_id' => $lead->id,
                'error' => $e->getMessage(),
            ]);
        }

        return [
            'ok' => true,
            'used_ai' => false,
            'message' => $fallbackMessage,
            'fallback_reason' => 'ai_unavailable',
        ];
    }

    /**
     * @return array{name: string, body: string}
     */
    private function buildFallbackTemplate(Campaign $campaign, ?string $niche, ?string $offer): array
    {
        $label = $niche ?: ($this->cleanText($campaign->keyword) ?: $campaign->name);
        $name = mb_substr('Pitch · '.$label, 0, 80);

        if ($offer !== null) {
            return [
                'name' => $name,
                'body' => "Halo {name}, izin perkenalan singkat. Saya melihat profil {category} Anda di {location}. Terkait {$offer}, apakah berkenan saya kirimkan detail singkatnya via WhatsApp?",
            ];
        }

        return [
            'name' => $name,
            'body' => 'Halo {name}, izin perkenalan singkat. Saya lihat profil {category} Anda di {location} sangat relevan dengan proyek yang sedang kami kerjakan. Apakah terbuka untuk diskusi singkat?',
        ];
    }

    private function buildFallbackLeadPitch(Lead $lead, ?string $niche, ?string $offer): string
    {
        $name = $this->cleanText($lead->name) ?? 'kak';
        $meta = is_array($lead->meta) ? $lead->meta : [];
        $category = $this->cleanText($lead->category) ?? $this->cleanText($meta['role_or_type'] ?? null);
        $platform = $this->cleanText($meta['platform'] ?? null);
        $isCreator = $lead->entity_type === 'creator'
            || in_array(strtolower((string) $platform), ['instagram', 'tiktok', 'youtube', 'linktree'], true);

        $intro = $isCreator
            ? "Halo kak {$name}, salam kenal! Saya lihat profil".($category ? " {$category}" : '').' Anda menarik sekali.'
            : "Halo {$name}, izin perkenalan singkat.".($category ? " Saya lihat layanan {$category} Anda sangat menarik." : '');

        if ($offer !== null) {
            return "{$intro} Kebetulan kami bergerak di {$offer}. Apakah berkenan saya kirimkan info singkat kerja samanya?";
        }

        if ($niche !== null) {
            return "{$intro} Terkait {$niche}, apakah saat ini terbuka untuk diskusi kolaborasi atau penawaran singkat?";
        }

        return "{$intro} Apakah saat ini berkenan jika saya kirimkan info kerja sama singkat via WhatsApp?";
    }

    private function cleanText(mixed $value): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $trimmed = trim(preg_replace('/\s+/u', ' ', $value) ?? '');

        return $trimmed === '' ? null : $trimmed;
    }
}
