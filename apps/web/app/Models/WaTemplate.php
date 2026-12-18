<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WaTemplate extends Model
{
    use HasFactory;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'user_id',
        'name',
        'body',
        'is_default',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_default' => 'boolean',
        ];
    }

    /**
     * Starter templates created automatically for new workspaces.
     *
     * @return list<array{name: string, body: string, is_default: bool}>
     */
    public static function starterDefaults(): array
    {
        return [
            [
                'name' => 'B2B Offer',
                'body' => 'Halo {name}, perkenalkan saya dari tim kemitraan kami. Kami melihat bisnis {category} Anda di Google Maps memiliki reputasi sangat baik. Apakah berkenan kami kirimkan info kerjasama singkat?',
                'is_default' => true,
            ],
            [
                'name' => 'Direct Pitch',
                'body' => 'Halo {name}, izin menghubungi terkait kebutuhan produk/layanan untuk bisnis {category} Anda di area {location}. Boleh saya kirim katalog atau detail singkatnya via WhatsApp?',
                'is_default' => false,
            ],
            [
                'name' => 'Follow-up H+3',
                'body' => 'Halo kak dari {name}, izin follow up pesan saya beberapa hari lalu. Apakah sempat dilihat atau ada tim PIC yang bisa kami hubungi?',
                'is_default' => false,
            ],
        ];
    }

    /**
     * The user that owns this template.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
