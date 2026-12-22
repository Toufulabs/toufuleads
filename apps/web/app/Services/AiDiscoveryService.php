<?php

namespace App\Services;

use App\Exceptions\AiDiscoveryException;
use App\Models\Lead;
use App\Models\User;
use App\Models\UserAiSetting;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

class AiDiscoveryService
{
    private const GEMINI_MODEL_DEFAULT = 'gemini-3.5-flash-lite';
    private const GEMINI_MODELS_CACHE_HOURS = 6;

    private ?User $user;

    public function __construct(?User $user = null)
    {
        $this->user = $user ?? auth()->user();
    }

    /**
     * Resolve BYOK keys first, then fall back to config/services.php (.env).
     *
     * @return array{gemini: ?string, search_provider: string, search: ?string}
     */
    public function resolveKeys(): array
    {
        $setting = $this->user?->aiSetting()->first();

        $geminiKey = filled($setting?->gemini_api_key)
            ? trim((string) $setting->gemini_api_key)
            : null;

        if (blank($geminiKey)) {
            $envGemini = config('services.gemini.api_key');
            $geminiKey = filled($envGemini) ? trim((string) $envGemini) : null;
        }

        $searchProvider = $setting?->web_search_provider
            ?? UserAiSetting::SEARCH_SERPER;

        if (! in_array($searchProvider, [UserAiSetting::SEARCH_SERPER, UserAiSetting::SEARCH_TAVILY], true)) {
            $searchProvider = UserAiSetting::SEARCH_SERPER;
        }

        $searchKey = filled($setting?->web_search_api_key)
            ? trim((string) $setting->web_search_api_key)
            : null;

        if (blank($searchKey)) {
            $envSearch = config("services.{$searchProvider}.api_key");
            $searchKey = filled($envSearch) ? trim((string) $envSearch) : null;
        }

        if (blank($searchKey)) {
            $alternateProvider = $searchProvider === UserAiSetting::SEARCH_TAVILY
                ? UserAiSetting::SEARCH_SERPER
                : UserAiSetting::SEARCH_TAVILY;

            $envAlternate = config("services.{$alternateProvider}.api_key");

            if (filled($envAlternate)) {
                $searchProvider = $alternateProvider;
                $searchKey = trim((string) $envAlternate);
            }
        }

        return [
            'gemini' => $geminiKey,
            'search_provider' => $searchProvider,
            'search' => $searchKey,
        ];
    }

    /**
     * Classify the prompt and build 3–4 broad, natural search queries.
     *
     * @return array{intent: string, recommended_source: string, target_entity: string, search_queries: array<int, string>, keyword?: string, location?: string}
     */
    public function classifyAndBuildQueries(string $prompt, string $source): array
    {
        $prompt = trim($prompt);

        if ($source === 'google_maps') {
            [$keyword, $location] = $this->splitKeywordAndLocation($prompt);

            return [
                'intent' => 'local_business',
                'recommended_source' => 'google_maps',
                'target_entity' => 'business',
                'search_queries' => [$prompt],
                'keyword' => $keyword,
                'location' => $location,
            ];
        }

        $keys = $this->resolveKeys();

        if (blank($keys['gemini'])) {
            throw new AiDiscoveryException(
                'Hubungkan API Key Google AI Studio di Settings terlebih dahulu.'
            );
        }

        $instructions = <<<'PROMPT'
Kamu adalah mesin klasifikasi prospek untuk ToufuLeads.
Klasifikasikan permintaan pengguna menjadi JSON valid TANPA teks lain dengan bentuk:
{"intent":"local_business|creator_kol|b2b_web|community_partner","recommended_source":"google_maps|ai_web_search","target_entity":"business|creator|person|organization","keyword":"...","location":"...","search_queries":["...","...","...","..."]}

Aturan:
- local_business -> recommended_source "google_maps", target_entity "business".
- creator_kol (KOL, influencer, kreator konten, YouTuber, TikToker) -> "ai_web_search", target_entity "creator".
- b2b_web (founder, startup, B2B, perusahaan, profesional) -> "ai_web_search", target_entity "person" (atau "organization" untuk perusahaan/komunitas bisnis).
- community_partner (komunitas, organisasi, asosiasi, event) -> "ai_web_search", target_entity "organization".
- search_queries WAJIB berisi 3 sampai 4 kueri pencarian web yang luas, natural, dan siap dipakai di Google/Serper. Setiap kueri memuat niche dan lokasi utama dari prompt.
- JANGAN memasukkan filter angka follower/likes yang kaku ke dalam kueri (contoh SALAH: "food vlogger Bandung 5k-50k followers", "influencer 10k followers Jakarta"). Ubah angka tersebut menjadi deskripsi niche/lokasi yang natural.
- Untuk creator_kol, variasikan jenis sumber yang kaya kontak: satu kueri site:instagram.com, satu kueri site:tiktok.com, satu kueri artikel/listicle seperti "rekomendasi ..." atau "daftar influencer ...", dan satu kueri bio/kontak seperti site:linktr.ee atau "endorse" / "wa". Contoh: ["food vlogger Bandung site:instagram.com", "food vlogger Bandung site:tiktok.com", "rekomendasi food vlogger Bandung", "food vlogger Bandung site:linktr.ee"].
- Untuk b2b_web/person/community_partner, variasikan kueri direktori publik, daftar anggota/staf/dosen, profil (LinkedIn/website), artikel listicle, dan halaman kontak (/contact atau email).
- Untuk local_business, isi keyword dan location jika disebutkan.
PROMPT;

        $decoded = $this->generateJson(
            $keys['gemini'],
            $instructions,
            "Source yang diminta pengguna: {$source}\nPermintaan pengguna: {$prompt}"
        );

        $allowedIntents = ['local_business', 'creator_kol', 'b2b_web', 'community_partner'];
        $intent = in_array($decoded['intent'] ?? null, $allowedIntents, true)
            ? $decoded['intent']
            : ($source === 'web_social' ? 'creator_kol' : 'local_business');

        $recommended = in_array($decoded['recommended_source'] ?? null, ['google_maps', 'ai_web_search'], true)
            ? $decoded['recommended_source']
            : 'ai_web_search';

        if ($source === 'web_social') {
            $recommended = 'ai_web_search';
        }

        $defaultEntityByIntent = [
            'local_business' => 'business',
            'creator_kol' => 'creator',
            'b2b_web' => 'person',
            'community_partner' => 'organization',
        ];

        $allowedEntities = ['business', 'creator', 'person', 'organization'];
        $targetEntity = in_array($decoded['target_entity'] ?? null, $allowedEntities, true)
            ? $decoded['target_entity']
            : $defaultEntityByIntent[$intent];

        $queries = $decoded['search_queries'] ?? [];
        if (! is_array($queries)) {
            $queries = [];
        }

        $queries = array_values(array_unique(array_filter(array_map(
            fn ($query) => is_string($query) ? $this->stripRigidFollowerFilters($query) : '',
            $queries
        ))));

        $queries = array_slice($queries, 0, 4);

        if (count($queries) < 3) {
            $existing = array_map('strtolower', $queries);

            foreach ($this->fallbackSearchQueries($prompt, $intent) as $fallbackQuery) {
                $normalizedFallback = strtolower($fallbackQuery);

                if ($fallbackQuery !== '' && ! in_array($normalizedFallback, $existing, true)) {
                    $queries[] = $fallbackQuery;
                    $existing[] = $normalizedFallback;
                }

                if (count($queries) >= 4) {
                    break;
                }
            }
        }

        if ($queries === []) {
            $queries = [$this->stripRigidFollowerFilters($prompt) ?: $prompt];
        }

        $result = [
            'intent' => $intent,
            'recommended_source' => $recommended,
            'target_entity' => $targetEntity,
            'search_queries' => $queries,
        ];

        if ($recommended === 'google_maps') {
            [$fallbackKeyword, $fallbackLocation] = $this->splitKeywordAndLocation($prompt);
            $geminiKeyword = is_string($decoded['keyword'] ?? null) ? trim($decoded['keyword']) : '';
            $geminiLocation = is_string($decoded['location'] ?? null) ? trim($decoded['location']) : '';

            $result['intent'] = 'local_business';
            $result['target_entity'] = 'business';
            $result['keyword'] = $geminiKeyword !== '' ? $geminiKeyword : $fallbackKeyword;
            $result['location'] = $geminiLocation !== '' ? $geminiLocation : $fallbackLocation;
        }

        return $result;
    }

    /**
     * Fetch real web results from Serper.dev, Tavily, or free DuckDuckGo HTML fallback.
     *
     * @param  array<int, string>  $queries
     * @return array<int, array{title: string, link: string, snippet: string, query: string}>
     */
    public function searchWeb(
        array $queries,
        string $provider = UserAiSetting::SEARCH_SERPER,
        ?string $apiKey = null
    ): array {
        $queries = array_values(array_filter(array_map(
            fn ($query) => is_string($query) ? trim($query) : '',
            $queries
        )));

        if ($queries === []) {
            return [];
        }

        if (blank($apiKey)) {
            return $this->searchDuckDuckGoHtml(array_slice($queries, 0, 2));
        }

        $results = [];
        $seenLinks = [];
        $lastError = null;
        $quotaExhausted = false;

        $appendResult = function (string $title, string $link, string $snippet, string $query) use (&$results, &$seenLinks): void {
            if ($link === '' && $title === '') {
                return;
            }

            if ($link !== '') {
                $dedupeKey = strtolower(rtrim($link, '/'));

                if (isset($seenLinks[$dedupeKey])) {
                    return;
                }

                $seenLinks[$dedupeKey] = true;
            }

            $results[] = [
                'title' => $title !== '' ? $title : $link,
                'link' => $link,
                'snippet' => $snippet,
                'query' => $query,
            ];
        };

        foreach (array_slice($queries, 0, 4) as $query) {
            try {
                if ($provider === UserAiSetting::SEARCH_TAVILY) {
                    $response = $this->pendingHttp(20)
                        ->post('https://api.tavily.com/search', [
                            'api_key' => $apiKey,
                            'query' => $query,
                            'max_results' => 20,
                            'search_depth' => 'basic',
                        ]);

                    if (! $response->successful()) {
                        if (in_array($response->status(), [402, 429], true)) {
                            $quotaExhausted = true;
                        }
                        $lastError = 'Tavily '.$this->describeHttpFailure($response);
                        Log::error('AI discovery web search failed', [
                            'provider' => 'tavily',
                            'query' => $query,
                            'status' => $response->status(),
                            'body' => mb_substr(trim((string) $response->body()), 0, 500),
                        ]);

                        continue;
                    }

                    foreach ((array) ($response->json('results') ?? []) as $row) {
                        $appendResult(
                            trim((string) ($row['title'] ?? '')),
                            trim((string) ($row['url'] ?? '')),
                            trim((string) ($row['content'] ?? $row['snippet'] ?? '')),
                            $query
                        );
                    }
                } else {
                    $response = $this->pendingHttp(20)
                        ->withHeaders(['X-API-KEY' => $apiKey])
                        ->post('https://google.serper.dev/search', [
                            'q' => $query,
                            'num' => 20,
                            'gl' => 'id',
                            'hl' => 'id',
                        ]);

                    if (! $response->successful()) {
                        if (in_array($response->status(), [402, 429], true)) {
                            $quotaExhausted = true;
                        }
                        $lastError = 'Serper '.$this->describeHttpFailure($response);
                        Log::error('AI discovery web search failed', [
                            'provider' => 'serper',
                            'query' => $query,
                            'status' => $response->status(),
                            'body' => mb_substr(trim((string) $response->body()), 0, 500),
                        ]);

                        continue;
                    }

                    foreach ((array) ($response->json('organic') ?? []) as $row) {
                        $appendResult(
                            trim((string) ($row['title'] ?? '')),
                            trim((string) ($row['link'] ?? '')),
                            trim((string) ($row['snippet'] ?? '')),
                            $query
                        );
                    }
                }
            } catch (Throwable $e) {
                $lastError = ucfirst($provider).' '.$this->describeException($e);
                Log::error('AI discovery web search exception', [
                    'provider' => $provider,
                    'query' => $query,
                    'exception' => $e::class,
                    'message' => $e->getMessage(),
                ]);
            }
        }

        if ($results === [] && $quotaExhausted) {
            Log::warning('AI discovery web search quota exhausted; falling back to DuckDuckGo HTML', [
                'provider' => $provider,
            ]);

            $fallbackResults = $this->searchDuckDuckGoHtml(array_slice($queries, 0, 2));
            if ($fallbackResults !== []) {
                return $fallbackResults;
            }
        }

        if ($results === [] && $lastError !== null) {
            throw new AiDiscoveryException(
                'Gagal menghubungi Web Search API: '.$lastError.'. Periksa API key dan provider di Settings.'
            );
        }

        return array_slice($results, 0, 45);
    }

    /**
     * Ask Gemini to extract clean lead candidates strictly from raw snippets.
     *
     * @param  array<int, array<string, mixed>>  $rawResults
     * @return array<int, array<string, mixed>>
     */
    public function extractLeads(string $prompt, string $entityType, array $rawResults, string $geminiKey): array
    {
        if ($rawResults === []) {
            return [];
        }

        if (blank($geminiKey)) {
            throw new AiDiscoveryException(
                'Hubungkan API Key Google AI Studio di Settings terlebih dahulu.'
            );
        }

        $entityType = in_array($entityType, ['business', 'creator', 'person', 'organization'], true)
            ? $entityType
            : 'creator';

        $snippets = array_map(function (array $row): array {
            $item = [
                'title' => (string) ($row['title'] ?? ''),
                'link' => (string) ($row['link'] ?? ''),
                'snippet' => mb_substr((string) ($row['snippet'] ?? ''), 0, 700),
            ];

            if (! empty($row['page_excerpt']) && is_string($row['page_excerpt'])) {
                $item['page_excerpt'] = mb_substr($row['page_excerpt'], 0, 3200);
            }

            if (! empty($row['found_contacts']) && is_array($row['found_contacts'])) {
                $item['found_contacts'] = $row['found_contacts'];
            }

            return $item;
        }, array_slice($rawResults, 0, 45));

        $metaShape = match ($entityType) {
            'creator' => '{"handle":"... atau null","platform":"instagram|tiktok|youtube|threads|...","followers_est":"... atau null","niche":"...","email":"... atau null","contact_url":"... atau null","ai_score":0-100,"ai_reason":"...","source_url":"..."}',
            'person', 'organization' => '{"role_or_type":"... atau null","company_or_org":"... atau null","platform":"...","handle":"... atau null","email":"... atau null","contact_url":"... atau null","ai_score":0-100,"ai_reason":"...","source_url":"..."}',
            default => '{"source_url":"...","contact_url":"... atau null","platform":"...","email":"... atau null","ai_score":0-100,"ai_reason":"..."}',
        };

        $instructions = <<<PROMPT
Kamu adalah ekstraktor prospek untuk ToufuLeads.
Ekstrak kandidat prospek paling relevan HANYA dari data hasil pencarian yang diberikan (termasuk `page_excerpt` dan `found_contacts` bila tersedia). Jangan mengarang nama, nomor telepon, handle, email, followers, atau data lain yang tidak ada di data sumber.
Jawab HANYA dengan JSON valid berbentuk:
{"leads":[{"name":"...","phone_raw":"... atau null","source_type":"ai_web_search","entity_type":"{$entityType}","notes":"... atau null","meta":{$metaShape}}]}

Aturan:
- entity_type setiap kandidat harus "{$entityType}".
- phone_raw, email, followers_est, handle, contact_url: isi null jika tidak disebutkan eksplisit di snippet, page_excerpt, atau found_contacts. JANGAN mengarang angka atau kontak.
- Bila data sumber (snippet, page_excerpt, atau found_contacts) mencantumkan nomor WhatsApp/telepon, email bisnis/endorse, atau link kontak/bio (seperti Linktree, Lynk.id, halaman /contact, atau mailto), WAJIB ekstrak dan pasangkan ke kandidat yang tepat.
- notes boleh null jika tidak ada info tambahan; isi singkat bila ada info penting.
- JANGAN membuang kandidat hanya karena followers_est, nomor telepon, email, atau kontak tidak tercantum. Selama akun/orang/organisasi tersebut relevan dengan niche & lokasi pada permintaan pengguna, tetap masukkan sebagai kandidat.
- Jika `page_excerpt` atau artikel/direktori menyebut banyak akun, dosen, staf, founder, atau organisasi yang relevan, gali dan ekstrak MASING-MASING sebagai kandidat terpisah (jangan hanya ambil 1-2 teratas).
- ai_score angka 0-100 yang mencerminkan kecocokan dengan permintaan pengguna sekaligus kelengkapan data (profil + lokasi + niche jelas dan kontak tersedia = skor lebih tinggi; data minim tetap masuk dengan skor lebih rendah).
- ai_reason maksimal 1 kalimat pendek (<= 15 kata) mengapa kandidat relevan, berdasarkan data sumber.
- source_url harus salah satu link dari hasil pencarian.
- Abaikan hasil yang jelas tidak relevan atau bukan orang/organisasi/bisnis yang dicari.
- Kembalikan maksimal 25 kandidat paling relevan (utamakan yang paling cocok dan lengkap kontaknya), jangan lebih dari 25.
PROMPT;

        $userText = "Permintaan pengguna: {$prompt}\n\nData hasil pencarian:\n".json_encode($snippets, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        $decoded = $this->generateJson($geminiKey, $instructions, $userText);

        $rawLeads = [];
        if (isset($decoded['leads']) && is_array($decoded['leads'])) {
            $rawLeads = $decoded['leads'];
        } elseif (isset($decoded['items']) && is_array($decoded['items'])) {
            $rawLeads = $decoded['items'];
        } elseif (array_is_list($decoded)) {
            $rawLeads = $decoded;
        }

        $leads = [];
        $seen = [];

        foreach ($rawLeads as $item) {
            if (! is_array($item)) {
                continue;
            }

            $normalized = $this->normalizeExtractedLead($item, $entityType);

            if ($normalized === null) {
                continue;
            }

            if (isset($seen[$normalized['place_id']])) {
                continue;
            }

            $seen[$normalized['place_id']] = true;
            $leads[] = $normalized;

            if (count($leads) >= 25) {
                break;
            }
        }

        return $leads;
    }

    /**
     * @param  array<string, mixed>  $item
     * @return array<string, mixed>|null
     */
    private function normalizeExtractedLead(array $item, string $entityType): ?array
    {
        $metaIn = is_array($item['meta'] ?? null) ? $item['meta'] : $item;
        $name = $this->cleanString($item['name'] ?? $metaIn['name'] ?? null);

        if ($name === null) {
            return null;
        }

        $phoneRaw = $this->cleanString($item['phone_raw'] ?? $metaIn['phone_raw'] ?? null);
        $phoneWa = PhoneNormalizer::normalize($phoneRaw);

        $sourceUrl = $this->cleanString($metaIn['source_url'] ?? $item['source_url'] ?? null);
        $platform = $this->cleanString($metaIn['platform'] ?? null);
        $platform = $platform ? strtolower($platform) : $this->derivePlatform($sourceUrl);

        $handle = $this->cleanString($metaIn['handle'] ?? null);
        if ($handle === null) {
            // Only derive a handle from the URL when the URL itself is an actual
            // social profile, not an article/listicle that mentions multiple accounts.
            $socialPlatforms = ['instagram', 'tiktok', 'youtube', 'linkedin', 'x', 'facebook', 'threads'];
            $urlPlatform = $this->derivePlatform($sourceUrl);

            if (in_array($urlPlatform, $socialPlatforms, true)) {
                $handle = $this->deriveHandleFromUrl($sourceUrl);
            }
        }
        $cleanHandle = $handle !== null ? ltrim((string) $handle, '@') : null;
        if ($cleanHandle === '') {
            $cleanHandle = null;
        }

        $handleForId = $cleanHandle ?? $this->slugify($name);

        $platformSlug = trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower($platform ?: 'web')), '-');
        $handleSlug = trim((string) preg_replace('/[^a-z0-9._-]+/', '-', strtolower($handleForId)), '-');
        if ($handleSlug === '') {
            $handleSlug = $this->slugify($name);
        }

        $placeId = 'ai:'.($platformSlug ?: 'web').':'.$handleSlug;
        $placeId = substr($placeId, 0, 200);

        $aiScore = $this->normalizeScore($metaIn['ai_score'] ?? $item['ai_score'] ?? null);
        $aiReason = $this->cleanString($metaIn['ai_reason'] ?? $item['ai_reason'] ?? null);
        $notes = $this->cleanString($item['notes'] ?? null) ?? $aiReason;
        $email = $this->cleanString($metaIn['email'] ?? $item['email'] ?? null);
        $contactUrl = $this->cleanString($metaIn['contact_url'] ?? $item['contact_url'] ?? null);
        $website = $this->cleanString($item['website'] ?? null) ?? $contactUrl ?? $sourceUrl;

        $meta = match ($entityType) {
            'creator' => [
                'handle' => $cleanHandle,
                'platform' => $platform ?: 'web',
                'followers_est' => $this->cleanString($metaIn['followers_est'] ?? null),
                'niche' => $this->cleanString($metaIn['niche'] ?? null),
                'email' => $email,
                'contact_url' => $contactUrl,
                'ai_score' => $aiScore,
                'ai_reason' => $aiReason,
                'source_url' => $sourceUrl,
            ],
            'person', 'organization' => [
                'role_or_type' => $this->cleanString($metaIn['role_or_type'] ?? null),
                'company_or_org' => $this->cleanString($metaIn['company_or_org'] ?? null),
                'platform' => $platform ?: 'web',
                'handle' => $cleanHandle,
                'email' => $email,
                'contact_url' => $contactUrl,
                'ai_score' => $aiScore,
                'ai_reason' => $aiReason,
                'source_url' => $sourceUrl,
            ],
            default => [
                'source_url' => $sourceUrl,
                'contact_url' => $contactUrl,
                'platform' => $platform ?: 'web',
                'email' => $email,
                'ai_score' => $aiScore,
                'ai_reason' => $aiReason,
            ],
        };

        return [
            'name' => $name,
            'phone_raw' => $phoneRaw,
            'phone_wa' => $phoneWa,
            'website' => $website,
            'source_type' => Lead::SOURCE_AI_WEB_SEARCH,
            'entity_type' => $entityType,
            'place_id' => $placeId,
            'notes' => $notes,
            'meta' => $meta,
        ];
    }

    /**
     * Call Gemini and decode the JSON text response.
     *
     * @return array<string, mixed>
     */
    private function generateJson(string $apiKey, string $instructions, string $userText): array
    {
        $model = trim((string) config('services.gemini.model', self::GEMINI_MODEL_DEFAULT));
        if ($model === '') {
            $model = self::GEMINI_MODEL_DEFAULT;
        }

        $payload = [
            'contents' => [
                [
                    'role' => 'user',
                    'parts' => [
                        ['text' => $instructions."\n\n".$userText],
                    ],
                ],
            ],
            'generationConfig' => [
                'temperature' => 0.2,
                'maxOutputTokens' => 8192,
                'responseMimeType' => 'application/json',
            ],
        ];

        try {
            $response = $this->sendGeminiGenerate($apiKey, $model, $payload);
        } catch (Throwable $e) {
            Log::error('AI discovery Gemini request exception', [
                'model' => $model,
                'exception' => $e::class,
                'message' => $e->getMessage(),
            ]);

            throw new AiDiscoveryException(
                'Gagal menghubungi Gemini API ('.$model.'): '.$this->describeException($e).'. Periksa API key Anda di Settings.'
            );
        }

        if (! $response->successful()) {
            $failure = $this->describeHttpFailure($response);

            Log::error('AI discovery Gemini request failed', [
                'model' => $model,
                'status' => $response->status(),
                'body' => mb_substr(trim((string) $response->body()), 0, 500),
            ]);

            if (in_array($response->status(), [404, 429, 500, 502, 503, 504], true)) {
                $fallbackModels = $this->discoverFallbackGeminiModels($apiKey, $model);

                if ($fallbackModels !== []) {
                    $lastRetryFailure = null;

                    foreach (array_slice($fallbackModels, 0, 2) as $fallbackModel) {
                        Log::warning('AI discovery Gemini switching to fallback model', [
                            'requested_model' => $model,
                            'status' => $response->status(),
                            'fallback_model' => $fallbackModel,
                        ]);

                        try {
                            $retry = $this->sendGeminiGenerate($apiKey, $fallbackModel, $payload);
                        } catch (Throwable $e) {
                            Log::error('AI discovery Gemini fallback request exception', [
                                'model' => $fallbackModel,
                                'exception' => $e::class,
                                'message' => $e->getMessage(),
                            ]);
                            $lastRetryFailure = $this->describeException($e);
                            continue;
                        }

                        if ($retry->successful()) {
                            $response = $retry;
                            $model = $fallbackModel;
                            $lastRetryFailure = null;
                            break;
                        }

                        $lastRetryFailure = 'Gemini '.$this->describeHttpFailure($retry);

                        Log::error('AI discovery Gemini fallback request failed', [
                            'model' => $fallbackModel,
                            'status' => $retry->status(),
                            'body' => mb_substr(trim((string) $retry->body()), 0, 500),
                        ]);

                        if (! in_array($retry->status(), [404, 429, 500, 502, 503, 504], true)) {
                            break;
                        }
                    }

                    if ($lastRetryFailure !== null) {
                        throw new AiDiscoveryException(
                            'Gagal memproses permintaan AI — Gemini '.$failure.' (fallback juga gagal: '.$lastRetryFailure.'). Coba lagi beberapa saat atau periksa Settings.'
                        );
                    }
                } else {
                    throw new AiDiscoveryException(
                        'Gagal memproses permintaan AI — Gemini '.$failure.'. Tidak ada model flash aktif yang bisa dipakai sebagai fallback.'
                    );
                }
            } else {
                throw new AiDiscoveryException(
                    'Gagal memproses permintaan AI — Gemini '.$failure.'. Periksa model/API key Gemini Anda di Settings.'
                );
            }
        }

        $finishReason = $response->json('candidates.0.finishReason');

        if (is_string($finishReason) && strtoupper($finishReason) === 'MAX_TOKENS') {
            $truncatedText = $response->json('candidates.0.content.parts.0.text');

            Log::warning('AI discovery Gemini response truncated (MAX_TOKENS)', [
                'model' => $model,
                'finish_reason' => $finishReason,
                'text_length' => is_string($truncatedText) ? mb_strlen($truncatedText) : 0,
            ]);
        }

        $text = $response->json('candidates.0.content.parts.0.text');

        if (! is_string($text) || trim($text) === '') {
            Log::error('AI discovery Gemini empty response', [
                'model' => $model,
                'body' => mb_substr(trim((string) $response->body()), 0, 500),
            ]);

            throw new AiDiscoveryException('Respons AI kosong. Coba lagi.');
        }

        $decoded = $this->decodeJsonPayload($text);

        if ($decoded === null) {
            Log::error('AI discovery Gemini invalid JSON response', [
                'model' => $model,
                'text' => mb_substr(trim($text), 0, 500),
            ]);

            throw new AiDiscoveryException(
                'Respons AI tidak dapat dibaca (bukan JSON valid): '.mb_substr(trim($text), 0, 160)
            );
        }

        return $decoded;
    }

    /**
     * Send a generateContent request for the given model.
     */
    private function sendGeminiGenerate(string $apiKey, string $model, array $payload)
    {
        $url = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent";

        return $this->pendingHttp(45)
            ->withHeaders(['x-goog-api-key' => $apiKey])
            ->post($url, $payload);
    }

    /**
     * On HTTP 404, list available Gemini models (cached 6 hours per key hash)
     * and pick an active flash model that supports generateContent.
     */
    /**
     * @return array<int, string>
     */
    private function discoverFallbackGeminiModels(string $apiKey, string $excludedModel): array
    {
        $cacheKey = 'gemini_flash_models:'.hash('sha256', $apiKey);
        $models = Cache::get($cacheKey);

        if (! is_array($models)) {
            $models = $this->fetchGeminiFlashModels($apiKey);

            if ($models === null) {
                return [];
            }

            Cache::put($cacheKey, $models, now()->addHours(self::GEMINI_MODELS_CACHE_HOURS));
        }

        if ($models === []) {
            return [];
        }

        $candidates = array_values(array_filter(
            $models,
            fn (string $name) => $name !== $excludedModel
        ));

        if ($candidates === []) {
            return [];
        }

        usort($candidates, fn (string $a, string $b) => $this->scoreGeminiFlashModel($b) <=> $this->scoreGeminiFlashModel($a));

        return $candidates;
    }

    /**
     * Fetch and normalize active flash models supporting generateContent.
     *
     * @return array<int, string>|null
     */
    private function fetchGeminiFlashModels(string $apiKey): ?array
    {
        try {
            $response = $this->pendingHttp(15)
                ->withHeaders(['x-goog-api-key' => $apiKey])
                ->get('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000');
        } catch (Throwable $e) {
            Log::warning('AI discovery Gemini model list exception', [
                'exception' => $e::class,
                'message' => $e->getMessage(),
            ]);

            return null;
        }

        if (! $response->successful()) {
            Log::warning('AI discovery Gemini model list failed', [
                'status' => $response->status(),
                'body' => mb_substr(trim((string) $response->body()), 0, 500),
            ]);

            return null;
        }

        $rows = $response->json('models');
        if (! is_array($rows)) {
            return null;
        }

        $models = [];

        foreach ($rows as $row) {
            if (! is_array($row)) {
                continue;
            }

            $methods = (array) ($row['supportedGenerationMethods'] ?? []);
            if (! in_array('generateContent', $methods, true)) {
                continue;
            }

            $state = strtoupper(trim((string) ($row['state'] ?? 'ACTIVE')));
            if (isset($row['state']) && $state !== 'ACTIVE') {
                continue;
            }

            $name = ltrim(trim((string) ($row['name'] ?? '')), 'models/');
            $lower = strtolower($name);

            if ($name === '' || ! str_contains($lower, 'flash')) {
                continue;
            }

            $blocked = ['image', 'tts', 'audio', 'embedding', 'live', 'native-audio', 'thinking', 'veo'];
            foreach ($blocked as $needle) {
                if (str_contains($lower, $needle)) {
                    continue 2;
                }
            }

            $models[] = $name;
        }

        return array_values(array_unique($models));
    }

    /**
     * Prefer stable numbered flash models, non-lite, newest version first.
     */
    private function scoreGeminiFlashModel(string $name): int
    {
        $lower = strtolower($name);
        $score = 0;

        if (! preg_match('/preview|exp|experimental|latest/', $lower)) {
            $score += 100;
        }

        if (! str_contains($lower, 'lite')) {
            $score += 20;
        }

        if (preg_match('/gemini-(\d+(?:\.\d+)?)-flash/', $lower, $match)) {
            $score += (int) round(((float) $match[1]) * 10);
        }

        return $score;
    }

    /**
     * Decode Gemini JSON output, tolerating markdown code fences or surrounding prose.
     *
     * @return array<string, mixed>|null
     */
    private function decodeJsonPayload(string $text): ?array
    {
        $clean = trim($text);

        // Strip a fenced block (```json ... ``` or ``` ... ```) wherever it appears.
        if (preg_match('/```(?:json)?\s*([\s\S]*?)```/i', $clean, $match)) {
            $clean = trim($match[1]);
        } else {
            $clean = (string) preg_replace('/^```(?:json)?\s*/i', '', $clean);
            $clean = (string) preg_replace('/\s*```$/', '', $clean);
            $clean = trim($clean);
        }

        $decoded = json_decode($clean, true);
        if (is_array($decoded)) {
            return $decoded;
        }

        // Fall back to the outermost object/array embedded in prose.
        foreach (['{', '['] as $opening) {
            $closing = $opening === '{' ? '}' : ']';
            $start = strpos($clean, $opening);
            $end = strrpos($clean, $closing);

            if ($start !== false && $end !== false && $end > $start) {
                $decoded = json_decode(substr($clean, $start, $end - $start + 1), true);

                if (is_array($decoded)) {
                    return $decoded;
                }
            }
        }

        // Last resort: salvage complete objects from a truncated leads/items array.
        $salvaged = $this->salvageTruncatedLeads($clean);

        if ($salvaged !== null) {
            $salvagedLeads = $salvaged['leads'] ?? $salvaged['items'] ?? $salvaged;

            Log::warning('AI discovery Gemini truncated JSON salvaged', [
                'leads' => is_array($salvagedLeads) ? count($salvagedLeads) : 0,
            ]);

            return $salvaged;
        }

        return null;
    }

    /**
     * Salvage complete lead objects from a JSON payload truncated mid-array
     * (for example when Gemini stops with finishReason MAX_TOKENS).
     *
     * @return array<string, mixed>|null
     */
    private function salvageTruncatedLeads(string $text): ?array
    {
        $key = null;
        $arrayStart = null;

        foreach (['leads', 'items'] as $candidateKey) {
            if (preg_match('/"'.preg_quote($candidateKey, '/').'"\s*:\s*\[/', $text, $match, PREG_OFFSET_CAPTURE)) {
                $key = $candidateKey;
                $arrayStart = $match[0][1] + strlen($match[0][0]) - 1;
                break;
            }
        }

        if ($arrayStart === null) {
            $firstBracket = strpos($text, '[');

            if ($firstBracket === false) {
                return null;
            }

            $arrayStart = $firstBracket;
        }

        $objects = $this->extractCompleteJsonObjects($text, $arrayStart + 1);

        if ($objects === []) {
            return null;
        }

        return $key === null ? $objects : [$key => $objects];
    }

    /**
     * Collect top-level JSON objects that are fully closed before the
     * truncation point, ignoring the last incomplete object.
     *
     * @return array<int, array<string, mixed>>
     */
    private function extractCompleteJsonObjects(string $text, int $offset): array
    {
        $length = strlen($text);
        $objects = [];
        $depth = 0;
        $inString = false;
        $escaped = false;
        $start = null;

        for ($i = $offset; $i < $length; $i++) {
            $char = $text[$i];

            if ($inString) {
                if ($escaped) {
                    $escaped = false;
                } elseif ($char === '\\') {
                    $escaped = true;
                } elseif ($char === '"') {
                    $inString = false;
                }

                continue;
            }

            if ($char === '"') {
                $inString = true;

                continue;
            }

            if ($char === '{') {
                if ($depth === 0) {
                    $start = $i;
                }

                $depth++;

                continue;
            }

            if ($char === '}') {
                if ($depth === 0) {
                    continue;
                }

                $depth--;

                if ($depth === 0 && $start !== null) {
                    $decoded = json_decode(substr($text, $start, $i - $start + 1), true);

                    if (is_array($decoded)) {
                        $objects[] = $decoded;
                    }

                    $start = null;
                }
            }
        }

        return $objects;
    }

    /**
     * Build a concise error detail with HTTP status and provider error body.
     */
    private function describeHttpFailure($response): string
    {
        $status = $response->status();
        $detail = $response->json('error.message')
            ?? $response->json('message')
            ?? $response->json('detail');

        if (! is_string($detail) || trim($detail) === '') {
            $body = trim((string) $response->body());

            if ($body !== '') {
                $body = (string) preg_replace('/\s+/', ' ', strip_tags($body));
                $detail = mb_substr($body, 0, 200);
            }
        }

        $detail = is_string($detail) ? $this->redactKey($detail) : null;

        return $status.($detail ? ': '.$detail : '');
    }

    private function describeException(Throwable $e): string
    {
        $message = trim($e->getMessage());

        if (preg_match('/cURL error 60|SSL certificate/i', $message)) {
            return $message.' [SSL certificate issue: set curl.cainfo in php.ini]';
        }

        return $message !== '' ? mb_substr($message, 0, 300) : $e::class;
    }

    /**
     * Make sure an accidentally echoed API key never reaches logs or UI messages.
     */
    private function redactKey(string $text): string
    {
        return (string) preg_replace('/(AIza[0-9A-Za-z\-_]{16,}|[A-Za-z0-9_\-]{32,})/', '[redacted]', $text);
    }

    /**
     * Local Windows PHP often lacks a CA bundle (cURL error 60).
     * Only relax TLS verification locally; production stays verified.
     */
    private function pendingHttp(int $timeout)
    {
        $request = Http::timeout($timeout)->acceptJson();

        if (app()->isLocal()) {
            $request = $request->withoutVerifying();
        }

        return $request;
    }

    /**
     * Remove rigid numeric follower/like filters from search queries,
     * e.g. "5k-50k followers" or "10k+ pengikut".
     */
    private function stripRigidFollowerFilters(string $text): string
    {
        $clean = trim($text);
        $unit = '(?:followers?|pengikut|fans?|subscribers?)';
        $num = '\d+(?:[.,]\d+)?\s*[kKmM]?';

        $clean = (string) preg_replace(
            '/\b'.$num.'\s*(?:[-–—]|s\/d|sampai|hingga|to)\s*'.$num.'\s*'.$unit.'\b/iu',
            ' ',
            $clean
        );
        $clean = (string) preg_replace('/\b'.$num.'\s*\+?\s*'.$unit.'\b/iu', ' ', $clean);
        $clean = (string) preg_replace('/\s+/u', ' ', $clean);

        return trim($clean, " \t\n\r\0\x0B,;-");
    }

    /**
     * Build broad fallback queries when Gemini returns too few queries.
     *
     * @return array<int, string>
     */
    private function fallbackSearchQueries(string $prompt, string $intent): array
    {
        $base = $this->stripRigidFollowerFilters($prompt);
        if ($base === '') {
            $base = trim($prompt);
        }

        if ($base === '') {
            return [];
        }

        return match ($intent) {
            'creator_kol' => [
                "{$base} site:instagram.com",
                "{$base} site:tiktok.com",
                "rekomendasi {$base}",
                "{$base} site:linktr.ee",
            ],
            'b2b_web' => [
                "{$base} founder linkedin",
                "{$base} direktori daftar",
                "daftar startup {$base}",
                "{$base} kontak email",
            ],
            'community_partner' => [
                "{$base} komunitas",
                "{$base} asosiasi daftar anggota",
                "{$base} event kontak",
                "{$base} organisasi",
            ],
            default => [
                $base,
                "rekomendasi {$base}",
                "{$base} kontak",
                "{$base} terdekat",
            ],
        };
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function splitKeywordAndLocation(string $prompt): array
    {
        $prompt = trim($prompt);

        if (preg_match('/^(.+?)\s+(?:di|in|near|around)\s+(.+)$/iu', $prompt, $match)) {
            return [trim($match[1]), trim($match[2])];
        }

        if (preg_match('/^(.+?)\s*[·,]\s*(.+)$/u', $prompt, $match)) {
            return [trim($match[1]), trim($match[2])];
        }

        return [$prompt, ''];
    }

    private function derivePlatform(?string $url): string
    {
        if ($url === null) {
            return 'web';
        }

        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        $host = (string) preg_replace('/^www\./', '', $host);

        return match (true) {
            str_contains($host, 'instagram.com') => 'instagram',
            str_contains($host, 'tiktok.com') => 'tiktok',
            str_contains($host, 'threads.net'), str_contains($host, 'threads.com') => 'threads',
            str_contains($host, 'youtube.com'), str_contains($host, 'youtu.be') => 'youtube',
            str_contains($host, 'linkedin.com') => 'linkedin',
            str_contains($host, 'twitter.com'), str_contains($host, 'x.com') => 'x',
            str_contains($host, 'facebook.com') => 'facebook',
            default => 'web',
        };
    }

    private function deriveHandleFromUrl(?string $url): ?string
    {
        if ($url === null) {
            return null;
        }

        $path = trim((string) parse_url($url, PHP_URL_PATH), '/');
        if ($path === '') {
            return null;
        }

        $segment = explode('/', $path)[0] ?? '';
        $segment = ltrim($segment, '@');

        return $segment !== '' ? $segment : null;
    }

    private function slugify(string $value): string
    {
        $slug = strtolower(trim($value));
        $slug = (string) preg_replace('/[^a-z0-9]+/', '-', $slug);

        return trim($slug, '-') ?: 'lead';
    }

    private function cleanString(mixed $value): ?string
    {
        if (! is_string($value) && ! is_numeric($value)) {
            return null;
        }

        $cleaned = trim((string) $value);

        if ($cleaned === '' || strtolower($cleaned) === 'null') {
            return null;
        }

        return $cleaned;
    }

    /**
     * Free fallback web search using DuckDuckGo HTML endpoint (no API key needed).
     *
     * @param  array<int, string>  $queries
     * @return array<int, array{title: string, link: string, snippet: string, query: string}>
     */
    private function searchDuckDuckGoHtml(array $queries): array
    {
        $results = [];
        $seenLinks = [];

        foreach ($queries as $query) {
            try {
                $response = $this->pendingHttp(12)
                    ->withHeaders([
                        'User-Agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                        'Accept' => 'text/html,application/xhtml+xml',
                        'Accept-Language' => 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
                    ])
                    ->asForm()
                    ->post('https://html.duckduckgo.com/html/', [
                        'q' => $query,
                        'kl' => 'id-id',
                    ]);

                if (! $response->successful()) {
                    continue;
                }

                foreach ($this->parseDuckDuckGoHtml((string) $response->body(), $query) as $row) {
                    $dedupeKey = strtolower(rtrim($row['link'], '/'));
                    if ($dedupeKey === '' || isset($seenLinks[$dedupeKey])) {
                        continue;
                    }
                    $seenLinks[$dedupeKey] = true;
                    $results[] = $row;
                }
            } catch (Throwable $e) {
                Log::warning('AI discovery DuckDuckGo fallback failed', [
                    'query' => $query,
                    'message' => $e->getMessage(),
                ]);
            }
        }

        return array_slice($results, 0, 30);
    }

    /**
     * @return array<int, array{title: string, link: string, snippet: string, query: string}>
     */
    private function parseDuckDuckGoHtml(string $html, string $query): array
    {
        if (trim($html) === '') {
            return [];
        }

        $dom = new \DOMDocument();
        $previousErrors = libxml_use_internal_errors(true);
        $dom->loadHTML('<?xml encoding="UTF-8">'.$html, LIBXML_NOERROR | LIBXML_NOWARNING);
        libxml_clear_errors();
        libxml_use_internal_errors($previousErrors);

        $xpath = new \DOMXPath($dom);
        $nodes = $xpath->query("//a[contains(@class, 'result__a')]");

        if ($nodes === false) {
            return [];
        }

        $items = [];

        foreach ($nodes as $anchor) {
            if (! $anchor instanceof \DOMElement) {
                continue;
            }

            $rawHref = trim($anchor->getAttribute('href'));
            $link = $this->resolveDuckDuckGoHref($rawHref);

            if ($link === '' || str_contains($link, 'duckduckgo.com')) {
                continue;
            }

            $title = trim((string) preg_replace('/\s+/', ' ', $anchor->textContent));
            $snippet = '';

            $container = $xpath->query("ancestor::div[contains(@class, 'result__body') or contains(@class, 'result')][1]", $anchor)?->item(0);
            if ($container !== null) {
                $snippetNode = $xpath->query(".//*[contains(@class, 'result__snippet')]", $container)?->item(0);
                if ($snippetNode !== null) {
                    $snippet = trim((string) preg_replace('/\s+/', ' ', $snippetNode->textContent));
                }
            }

            $items[] = [
                'title' => $title !== '' ? $title : $link,
                'link' => $link,
                'snippet' => $snippet,
                'query' => $query,
            ];
        }

        return $items;
    }

    private function resolveDuckDuckGoHref(string $href): string
    {
        if ($href === '') {
            return '';
        }

        if (str_starts_with($href, '//')) {
            $href = 'https:'.$href;
        }

        $queryStr = (string) parse_url($href, PHP_URL_QUERY);
        if ($queryStr !== '') {
            parse_str($queryStr, $params);
            if (! empty($params['uddg']) && is_string($params['uddg'])) {
                return trim($params['uddg']);
            }
        }

        return preg_match('/^https?:\/\//i', $href) ? $href : '';
    }

    private function normalizeScore(mixed $value): ?int
    {
        if ($value === null || $value === '' || ! is_numeric($value)) {
            return null;
        }

        return max(0, min(100, (int) round((float) $value)));
    }
}
