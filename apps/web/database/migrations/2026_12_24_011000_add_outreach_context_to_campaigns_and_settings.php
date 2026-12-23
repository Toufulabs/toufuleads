<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_ai_settings', function (Blueprint $table): void {
            $table->text('default_offer_profile')->nullable()->after('web_search_api_key');
        });

        Schema::table('campaigns', function (Blueprint $table): void {
            $table->string('offer_niche', 120)->nullable()->after('location');
            $table->text('offer_context')->nullable()->after('offer_niche');
            $table->foreignId('default_wa_template_id')
                ->nullable()
                ->after('offer_context')
                ->constrained('wa_templates')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('campaigns', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('default_wa_template_id');
            $table->dropColumn(['offer_niche', 'offer_context']);
        });

        Schema::table('user_ai_settings', function (Blueprint $table): void {
            $table->dropColumn('default_offer_profile');
        });
    }
};
