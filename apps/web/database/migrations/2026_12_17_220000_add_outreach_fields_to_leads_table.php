<?php

use App\Services\WebsiteClassifier;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('leads', function (Blueprint $table): void {
            $table->string('website_type', 16)->default(WebsiteClassifier::TYPE_NONE)->after('website');
            $table->timestamp('last_contacted_at')->nullable()->after('notes');
            $table->timestamp('next_follow_up_at')->nullable()->after('last_contacted_at');

            $table->index(['user_id', 'website_type']);
            $table->index(['user_id', 'next_follow_up_at']);
        });

        // Backfill website_type for existing records
        DB::table('leads')
            ->select(['id', 'website'])
            ->orderBy('id')
            ->chunkById(200, function ($rows): void {
                foreach ($rows as $row) {
                    DB::table('leads')
                        ->where('id', $row->id)
                        ->update([
                            'website_type' => WebsiteClassifier::classify($row->website),
                        ]);
                }
            });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('leads', function (Blueprint $table): void {
            $table->dropIndex(['user_id', 'website_type']);
            $table->dropIndex(['user_id', 'next_follow_up_at']);
            $table->dropColumn(['website_type', 'last_contacted_at', 'next_follow_up_at']);
        });
    }
};
