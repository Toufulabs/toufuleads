<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_ai_settings', function (Blueprint $table): void {
            $table->timestamp('onboarding_completed_at')->nullable()->after('default_offer_profile');
        });
    }

    public function down(): void
    {
        Schema::table('user_ai_settings', function (Blueprint $table): void {
            $table->dropColumn('onboarding_completed_at');
        });
    }
};
