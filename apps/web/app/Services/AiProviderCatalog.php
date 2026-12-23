<?php

namespace App\Services;

class AiProviderCatalog
{
    /**
     * Centralized catalog of supported AI providers, their protocol drivers,
     * recommended models, default base URLs, and official API key links.
     *
     * @return array<string, array<string, mixed>>
     */
    public static function aiProviders(): array
    {
        return [
            'gemini' => [
                'id' => 'gemini',
                'name' => 'Google Gemini',
                'badge_id' => 'Gratis Tier',
                'badge_en' => 'Free Tier',
                'protocol' => 'gemini',
                'default_model' => 'gemini-3.5-flash-lite',
                'models' => [
                    'gemini-3.5-flash-lite',
                    'gemini-3.5-flash',
                    'gemini-2.5-flash',
                    'gemini-2.5-pro',
                ],
                'default_base_url' => 'https://generativelanguage.googleapis.com/v1beta',
                'requires_key' => true,
                'supports_custom_url' => false,
                'key_url' => 'https://aistudio.google.com/app/apikey',
                'key_placeholder' => 'AIzaSy...',
            ],
            'openai' => [
                'id' => 'openai',
                'name' => 'OpenAI',
                'badge_id' => 'Stabil',
                'badge_en' => 'Reliable',
                'protocol' => 'openai_compatible',
                'default_model' => 'gpt-4o-mini',
                'models' => [
                    'gpt-4o-mini',
                    'gpt-4.1-mini',
                    'gpt-4.1',
                    'o4-mini',
                ],
                'default_base_url' => 'https://api.openai.com/v1',
                'requires_key' => true,
                'supports_custom_url' => true,
                'key_url' => 'https://platform.openai.com/api-keys',
                'key_placeholder' => 'sk-proj-...',
            ],
            'anthropic' => [
                'id' => 'anthropic',
                'name' => 'Anthropic Claude',
                'badge_id' => 'Akurat',
                'badge_en' => 'High Accuracy',
                'protocol' => 'anthropic',
                'default_model' => 'claude-3-5-haiku-latest',
                'models' => [
                    'claude-3-5-haiku-latest',
                    'claude-3-7-sonnet-latest',
                    'claude-sonnet-4-20250514',
                ],
                'default_base_url' => 'https://api.anthropic.com/v1',
                'requires_key' => true,
                'supports_custom_url' => true,
                'key_url' => 'https://console.anthropic.com/settings/keys',
                'key_placeholder' => 'sk-ant-...',
            ],
            'openrouter' => [
                'id' => 'openrouter',
                'name' => 'OpenRouter',
                'badge_id' => '100+ Model',
                'badge_en' => '100+ Models',
                'protocol' => 'openai_compatible',
                'default_model' => 'google/gemini-2.0-flash-001',
                'models' => [
                    'google/gemini-2.0-flash-001',
                    'meta-llama/llama-3.3-70b-instruct:free',
                    'anthropic/claude-3.5-haiku',
                    'deepseek/deepseek-chat-v3-0324:free',
                ],
                'default_base_url' => 'https://openrouter.ai/api/v1',
                'requires_key' => true,
                'supports_custom_url' => true,
                'key_url' => 'https://openrouter.ai/keys',
                'key_placeholder' => 'sk-or-v1-...',
            ],
            'groq' => [
                'id' => 'groq',
                'name' => 'Groq',
                'badge_id' => 'Super Cepat',
                'badge_en' => 'Ultra Fast',
                'protocol' => 'openai_compatible',
                'default_model' => 'llama-3.3-70b-versatile',
                'models' => [
                    'llama-3.3-70b-versatile',
                    'llama-3.1-8b-instant',
                    'qwen-qwq-32b',
                ],
                'default_base_url' => 'https://api.groq.com/openai/v1',
                'requires_key' => true,
                'supports_custom_url' => true,
                'key_url' => 'https://console.groq.com/keys',
                'key_placeholder' => 'gsk_...',
            ],
            'deepseek' => [
                'id' => 'deepseek',
                'name' => 'DeepSeek',
                'badge_id' => 'Hemat Biaya',
                'badge_en' => 'Cost-Effective',
                'protocol' => 'openai_compatible',
                'default_model' => 'deepseek-chat',
                'models' => [
                    'deepseek-chat',
                    'deepseek-reasoner',
                ],
                'default_base_url' => 'https://api.deepseek.com/v1',
                'requires_key' => true,
                'supports_custom_url' => true,
                'key_url' => 'https://platform.deepseek.com/api_keys',
                'key_placeholder' => 'sk-...',
            ],
            'custom' => [
                'id' => 'custom',
                'name' => 'Custom / Ollama',
                'badge_id' => 'Self-Hosted',
                'badge_en' => 'Self-Hosted',
                'protocol' => 'openai_compatible',
                'default_model' => 'llama3.2',
                'models' => [
                    'llama3.2',
                    'qwen2.5:14b',
                    'mistral',
                    'gpt-4o-mini',
                ],
                'default_base_url' => 'http://127.0.0.1:11434/v1',
                'requires_key' => false,
                'supports_custom_url' => true,
                'key_url' => null,
                'key_placeholder' => 'sk-... (opsional untuk lokal)',
            ],
        ];
    }

    /**
     * Centralized catalog of supported Web Search engines + Custom/SearXNG.
     *
     * @return array<string, array<string, mixed>>
     */
    public static function searchProviders(): array
    {
        return [
            'serper' => [
                'id' => 'serper',
                'name' => 'Serper.dev',
                'badge_id' => 'Google SERP',
                'badge_en' => 'Google SERP',
                'requires_key' => true,
                'supports_custom_url' => false,
                'key_url' => 'https://serper.dev/api-key',
                'key_placeholder' => 'Serper X-API-KEY...',
            ],
            'tavily' => [
                'id' => 'tavily',
                'name' => 'Tavily',
                'badge_id' => 'AI Search',
                'badge_en' => 'AI Search',
                'requires_key' => true,
                'supports_custom_url' => false,
                'key_url' => 'https://app.tavily.com/home',
                'key_placeholder' => 'tvly-...',
            ],
            'brave' => [
                'id' => 'brave',
                'name' => 'Brave Search',
                'badge_id' => '2k/bln Gratis',
                'badge_en' => '2k/mo Free',
                'requires_key' => true,
                'supports_custom_url' => false,
                'key_url' => 'https://api-dashboard.search.brave.com/app/keys',
                'key_placeholder' => 'BSA...',
            ],
            'exa' => [
                'id' => 'exa',
                'name' => 'Exa.ai',
                'badge_id' => 'Neural Web',
                'badge_en' => 'Neural Web',
                'requires_key' => true,
                'supports_custom_url' => false,
                'key_url' => 'https://dashboard.exa.ai/api-keys',
                'key_placeholder' => 'Exa API key...',
            ],
            'duckduckgo' => [
                'id' => 'duckduckgo',
                'name' => 'DuckDuckGo',
                'badge_id' => 'Tanpa Key',
                'badge_en' => 'No Key Needed',
                'requires_key' => false,
                'supports_custom_url' => false,
                'key_url' => null,
                'key_placeholder' => '',
            ],
            'custom' => [
                'id' => 'custom',
                'name' => 'Custom / SearXNG',
                'badge_id' => 'Full Custom',
                'badge_en' => 'Full Custom',
                'requires_key' => false,
                'supports_custom_url' => true,
                'key_url' => null,
                'key_placeholder' => 'Bearer / X-API-KEY (opsional)',
            ],
        ];
    }

    /**
     * @return list<string>
     */
    public static function aiProviderIds(): array
    {
        return array_keys(self::aiProviders());
    }

    /**
     * @return list<string>
     */
    public static function searchProviderIds(): array
    {
        return array_keys(self::searchProviders());
    }

    /**
     * Validate custom AI or Search endpoint URLs against SSRF / metadata endpoints.
     * Localhost / private LAN addresses are allowed ONLY in local development so
     * users can connect Ollama or local SearXNG safely.
     */
    public static function isSafeEndpointUrl(string $url): bool
    {
        $parts = parse_url(trim($url));
        if (! is_array($parts)) {
            return false;
        }

        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        $rawHost = strtolower((string) ($parts['host'] ?? ''));
        $host = trim($rawHost, '[]');

        if ($host === '' || ! in_array($scheme, app()->isLocal() ? ['http', 'https'] : ['https'], true)) {
            return false;
        }

        // Always block cloud instance metadata endpoints regardless of environment.
        if (self::isMetadataHost($host)) {
            return false;
        }

        if (app()->isLocal()) {
            return true;
        }

        if (
            $host === 'localhost'
            || str_ends_with($host, '.localhost')
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.internal')
        ) {
            return false;
        }

        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            return self::isPublicIp($host);
        }

        return self::hostResolvesToPublicIps($host);
    }

    public static function isMetadataHost(string $host): bool
    {
        $bare = strtolower(trim($host, '[]'));
        if ($bare === '') {
            return true;
        }

        if (
            $bare === '169.254.169.254'
            || $bare === 'metadata.google.internal'
            || str_starts_with($bare, '169.254.')
            || $bare === 'fd00:ec2::254'
        ) {
            return true;
        }

        $packed = @inet_pton($bare);
        if ($packed !== false && strlen($packed) === 16 && substr($packed, 0, 12) === str_repeat("\x00", 10)."\xff\xff") {
            $mappedV4 = inet_ntop(substr($packed, 12, 4));
            if (is_string($mappedV4) && str_starts_with($mappedV4, '169.254.')) {
                return true;
            }
        }

        return false;
    }

    public static function isPublicIp(string $ip): bool
    {
        $bare = trim($ip, '[]');
        if (filter_var($bare, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
            return false;
        }

        $packed = @inet_pton($bare);
        if ($packed === false) {
            return false;
        }

        if (strlen($packed) === 16) {
            $firstByte = ord($packed[0]);
            $secondByte = ord($packed[1]);

            // Block IPv6 ULA (fc00::/7) and link-local (fe80::/10) across all OS/PHP builds.
            if (($firstByte & 0xFE) === 0xFC) {
                return false;
            }
            if ($firstByte === 0xFE && ($secondByte & 0xC0) === 0x80) {
                return false;
            }

            // Block IPv4-mapped IPv6 addresses unless embedded IPv4 is also public.
            if (substr($packed, 0, 12) === str_repeat("\x00", 10)."\xff\xff") {
                $mappedV4 = inet_ntop(substr($packed, 12, 4));

                return is_string($mappedV4)
                    && filter_var($mappedV4, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
            }
        }

        return true;
    }

    public static function hostResolvesToPublicIps(string $host): bool
    {
        $ips = [];

        if (function_exists('dns_get_record')) {
            $records = @dns_get_record($host, DNS_A | DNS_AAAA);
            if (is_array($records)) {
                foreach ($records as $record) {
                    if (! is_array($record)) {
                        continue;
                    }
                    $candidate = $record['ip'] ?? $record['ipv6'] ?? null;
                    if (is_string($candidate) && $candidate !== '') {
                        $ips[] = $candidate;
                    }
                }
            }
        }

        if ($ips === [] && function_exists('gethostbynamel')) {
            $resolvedList = @gethostbynamel($host);
            if (is_array($resolvedList)) {
                $ips = $resolvedList;
            }
        }

        foreach ($ips as $ip) {
            if (! self::isPublicIp($ip)) {
                return false;
            }
        }

        return true;
    }
}
