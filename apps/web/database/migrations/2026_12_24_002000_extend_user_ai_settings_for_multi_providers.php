<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Expand user_ai_settings to support multi-provider AI reasoning (Gemini, OpenAI,
     * Claude, OpenRouter, Groq, DeepSeek, Custom/Ollama) and expanded/custom Web Search.
     */
    public function up(): void
    {
        Schema::table('user_ai_settings', function (Blueprint $table): void {
            $table->string('ai_model', 120)->nullable()->after('ai_provider');
            $table->string('ai_base_url', 512)->nullable()->after('ai_model');
            $table->text('ai_api_key')->nullable()->after('gemini_api_key');
            $table->string('web_search_base_url', 512)->nullable()->after('web_search_provider');
            $table->string('web_search_auth_header', 64)->nullable()->after('web_search_base_url');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('user_ai_settings', function (Blueprint $table): void {
            $table->dropColumn([
                'ai_model',
                'ai_base_url',
                'ai_api_key',
                'web_search_base_url',
                'web_search_auth_header',
            ]);
        });
    }
};
