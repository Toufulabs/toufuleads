<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add composite indexes matching Dashboard feed, stage tabs, WhatsApp filter,
     * pipeline ordering, and sidebar campaign queries.
     */
    public function up(): void
    {
        Schema::table('leads', function (Blueprint $table): void {
            $table->index(['user_id', 'campaign_id', 'id'], 'leads_user_campaign_id_idx');
            $table->index(['user_id', 'campaign_id', 'status'], 'leads_user_campaign_status_idx');
            $table->index(['user_id', 'phone_wa'], 'leads_user_phone_wa_idx');
            $table->index(['user_id', 'status', 'pipeline_position'], 'leads_user_status_pipeline_idx');
        });

        Schema::table('campaigns', function (Blueprint $table): void {
            $table->index(['user_id', 'name'], 'campaigns_user_name_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('leads', function (Blueprint $table): void {
            $table->dropIndex('leads_user_campaign_id_idx');
            $table->dropIndex('leads_user_campaign_status_idx');
            $table->dropIndex('leads_user_phone_wa_idx');
            $table->dropIndex('leads_user_status_pipeline_idx');
        });

        Schema::table('campaigns', function (Blueprint $table): void {
            $table->dropIndex('campaigns_user_name_idx');
        });
    }
};
