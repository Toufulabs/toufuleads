<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserAiSetting extends Model
{
    use HasFactory;

    public const PROVIDER_GEMINI = 'gemini';
    public const PROVIDER_OPENAI = 'openai';
    public const PROVIDER_ANTHROPIC = 'anthropic';
    public const PROVIDER_OPENROUTER = 'openrouter';
    public const PROVIDER_GROQ = 'groq';
    public const PROVIDER_DEEPSEEK = 'deepseek';
    public const PROVIDER_CUSTOM = 'custom';

    public const SEARCH_SERPER = 'serper';
    public const SEARCH_TAVILY = 'tavily';
    public const SEARCH_BRAVE = 'brave';
    public const SEARCH_EXA = 'exa';
    public const SEARCH_DUCKDUCKGO = 'duckduckgo';
    public const SEARCH_CUSTOM = 'custom';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'user_id',
        'ai_provider',
        'ai_model',
        'ai_base_url',
        'gemini_api_key',
        'ai_api_key',
        'web_search_provider',
        'web_search_base_url',
        'web_search_auth_header',
        'web_search_api_key',
        'default_offer_profile',
        'onboarding_completed_at',
    ];

    /**
     * Hide secrets from accidental serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'gemini_api_key',
        'ai_api_key',
        'web_search_api_key',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'gemini_api_key' => 'encrypted',
            'ai_api_key' => 'encrypted',
            'web_search_api_key' => 'encrypted',
            'onboarding_completed_at' => 'datetime',
        ];
    }

    /**
     * Resolve the active AI API key, staying backward-compatible with legacy
     * rows that only stored gemini_api_key.
     */
    public function resolvedAiApiKey(): ?string
    {
        if (filled($this->ai_api_key)) {
            return trim((string) $this->ai_api_key);
        }

        if (($this->ai_provider ?: self::PROVIDER_GEMINI) === self::PROVIDER_GEMINI && filled($this->gemini_api_key)) {
            return trim((string) $this->gemini_api_key);
        }

        return null;
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
