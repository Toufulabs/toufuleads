<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * Adds multi-source AI discovery fields without dropping or modifying
     * existing columns, so current data and tests remain intact.
     */
    public function up(): void
    {
        Schema::table('campaigns', function (Blueprint $table): void {
            $table->string('mode')->default('b2b_maps')->after('location');
        });

        Schema::table('leads', function (Blueprint $table): void {
            $table->string('source_type')->default('google_maps')->after('place_id');
            $table->string('entity_type')->default('business')->after('source_type');
            $table->json('meta')->nullable()->after('next_follow_up_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('leads', function (Blueprint $table): void {
            $table->dropColumn(['meta', 'entity_type', 'source_type']);
        });

        Schema::table('campaigns', function (Blueprint $table): void {
            $table->dropColumn('mode');
        });
    }
};
