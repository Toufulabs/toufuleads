<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('leads', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('campaign_id')->constrained()->cascadeOnDelete();
            $table->string('place_id');
            $table->string('name');
            $table->string('category')->nullable();
            $table->text('address')->nullable();
            $table->string('phone_raw', 64)->nullable();
            $table->string('phone_wa', 32)->nullable();
            $table->string('website', 512)->nullable();
            $table->string('google_maps_url', 1024)->nullable();
            $table->decimal('rating', 3, 2)->nullable();
            $table->unsignedInteger('reviews_count')->default(0);
            $table->enum('status', ['cold', 'warm', 'hot'])->default('cold');
            $table->text('notes')->nullable();
            $table->timestamp('scraped_at')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'place_id'], 'leads_user_id_place_id_unique');
            $table->index(['campaign_id', 'status'], 'leads_campaign_id_status_index');
            $table->index('phone_wa', 'leads_phone_wa_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('leads');
    }
};
