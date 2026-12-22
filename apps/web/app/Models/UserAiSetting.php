<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserAiSetting extends Model
{
    use HasFactory;

    public const PROVIDER_GEMINI = 'gemini';

    public const SEARCH_SERPER = 'serper';

    public const SEARCH_TAVILY = 'tavily';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'user_id',
        'ai_provider',
        'gemini_api_key',
        'web_search_provider',
        'web_search_api_key',
    ];

    /**
     * Hide secrets from accidental serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'gemini_api_key',
        'web_search_api_key',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'gemini_api_key' => 'encrypted',
            'web_search_api_key' => 'encrypted',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
