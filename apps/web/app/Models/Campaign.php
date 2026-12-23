<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Campaign extends Model
{
    use HasFactory;

    /**
     * Campaign mode values.
     */
    public const MODE_B2B_MAPS = 'b2b_maps';
    public const MODE_KOL_CREATOR = 'kol_creator';
    public const MODE_PARTNERSHIP = 'partnership';

    /**
     * Default Google Maps schema fallback when a campaign has no custom schema yet.
     *
     * @var array<int, array{key: string, label: string, type: string}>
     */
    public const DEFAULT_SCHEMA = [
        ['key' => 'category', 'label' => 'Category', 'type' => 'badge'],
        ['key' => 'rating', 'label' => 'Rating', 'type' => 'number'],
        ['key' => 'address', 'label' => 'Address', 'type' => 'text'],
    ];

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'user_id',
        'name',
        'keyword',
        'location',
        'offer_niche',
        'offer_context',
        'default_wa_template_id',
        'mode',
        'status',
        'schema',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'schema' => 'array',
        ];
    }

    /**
     * Return the campaign's dynamic column schema, falling back to the
     * default Google Maps schema for legacy campaigns, capped at 4 columns.
     *
     * @return array<int, array{key: string, label: string, type: string}>
     */
    public function resolvedSchema(): array
    {
        $schema = $this->schema;

        if (! is_array($schema) || $schema === []) {
            return self::DEFAULT_SCHEMA;
        }

        $allowedTypes = ['text', 'number', 'badge', 'url'];
        $normalized = [];

        foreach ($schema as $column) {
            if (! is_array($column)) {
                continue;
            }

            $key = isset($column['key']) ? trim((string) $column['key']) : '';
            $label = isset($column['label']) ? trim((string) $column['label']) : '';
            $type = isset($column['type']) ? trim((string) $column['type']) : 'text';

            if ($key === '' || $label === '' || $key === 'company_or_org') {
                continue;
            }

            $normalized[] = [
                'key' => $key,
                'label' => $label,
                'type' => in_array($type, $allowedTypes, true) ? $type : 'text',
            ];

            if (count($normalized) >= 4) {
                break;
            }
        }

        return $normalized !== [] ? $normalized : self::DEFAULT_SCHEMA;
    }

    /**
     * The user that owns this campaign.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * The leads belonging to this campaign.
     */
    public function leads(): HasMany
    {
        return $this->hasMany(Lead::class);
    }

    /**
     * Default WhatsApp outreach template locked to this database.
     */
    public function defaultWaTemplate(): BelongsTo
    {
        return $this->belongsTo(WaTemplate::class, 'default_wa_template_id');
    }
}
