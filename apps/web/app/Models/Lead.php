<?php

namespace App\Models;

use App\Services\WebsiteClassifier;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Lead extends Model
{
    use HasFactory;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'user_id',
        'campaign_id',
        'place_id',
        'name',
        'category',
        'address',
        'phone_raw',
        'phone_wa',
        'website',
        'website_type',
        'google_maps_url',
        'photo_url',
        'rating',
        'reviews_count',
        'status',
        'pipeline_position',
        'notes',
        'last_contacted_at',
        'next_follow_up_at',
        'scraped_at',
    ];

    /**
     * Automatically keep website_type synchronized when website changes on Eloquent writes.
     */
    protected static function booted(): void
    {
        static::saving(function (Lead $lead): void {
            if (! $lead->exists || $lead->isDirty('website')) {
                $lead->website_type = WebsiteClassifier::classify($lead->website);
            }
        });
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'rating' => 'float',
            'reviews_count' => 'integer',
            'pipeline_position' => 'integer',
            'last_contacted_at' => 'datetime',
            'next_follow_up_at' => 'datetime',
            'scraped_at' => 'datetime',
        ];
    }

    /**
     * The user that owns this lead.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * The campaign this lead belongs to.
     */
    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }
}
