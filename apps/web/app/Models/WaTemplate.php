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
                'name' => 'Penawaran Jasa / B2B',
                'body' => 'Halo {name}, izin perkenalan singkat. Saya lihat profil {category} Anda di {location} sangat potensial. Boleh saya kirimkan info singkat kerja sama yang mungkin relevan?',
                'is_default' => true,
            ],
            [
                'name' => 'Kolaborasi / Kreator',
                'body' => 'Halo kak {name}, saya lihat konten/karya {category} Anda menarik sekali. Apakah saat ini terbuka untuk diskusi kolaborasi atau penawaran proyek singkat?',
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
