<?php

use App\Http\Controllers\Web\AiSettingsController;
use App\Http\Controllers\Web\Auth\AuthenticatedSessionController;
use App\Http\Controllers\Web\Auth\GoogleOAuthController;
use App\Http\Controllers\Web\Auth\RegisteredUserController;
use App\Http\Controllers\Web\CampaignController;
use App\Http\Controllers\Web\DashboardController;
use App\Http\Controllers\Web\DiscoverController;
use App\Http\Controllers\Web\ExtensionController;
use App\Http\Controllers\Web\ExtensionTokenController;
use App\Http\Controllers\Web\LeadController;
use App\Http\Controllers\Web\OnboardingController;
use App\Http\Controllers\Web\WaTemplateController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', function () {
    return Inertia::render('Landing');
})->name('home');

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthenticatedSessionController::class, 'create'])->name('login');
    Route::post('/login', [AuthenticatedSessionController::class, 'store'])->middleware('throttle:15,1');

    Route::get('/register', [RegisteredUserController::class, 'create'])->name('register');
    Route::post('/register', [RegisteredUserController::class, 'store'])->middleware('throttle:15,1');

    Route::get('/auth/google/redirect', [GoogleOAuthController::class, 'redirect'])
        ->middleware('throttle:20,1')
        ->name('auth.google.redirect');
    Route::get('/auth/google/callback', [GoogleOAuthController::class, 'callback'])
        ->middleware('throttle:20,1')
        ->name('auth.google.callback');
});

Route::middleware('auth')->group(function () {
    Route::post('/logout', [AuthenticatedSessionController::class, 'destroy'])->name('logout');

    Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');
    Route::get('/dashboard/export/preview', [LeadController::class, 'exportPreview'])->name('dashboard.export.preview');
    Route::get('/dashboard/export', [LeadController::class, 'export'])->name('dashboard.export');
    Route::post('/dashboard/extension-token', [ExtensionTokenController::class, 'store'])->name('dashboard.extension-token');
    Route::get('/dashboard/extension/download', [ExtensionController::class, 'download'])->name('extension.download');
    Route::get('/extension', [ExtensionController::class, 'index'])->name('extension.index');

    Route::post('/leads/reorder', [LeadController::class, 'reorder'])->name('leads.reorder');
    Route::post('/leads/enrich', [LeadController::class, 'enrich'])->name('leads.enrich');
    Route::post('/leads/ai-clean', [LeadController::class, 'aiClean'])->name('leads.ai-clean');
    Route::post('/leads/{lead}/generate-pitch', [LeadController::class, 'generatePitch'])->whereNumber('lead')->name('leads.generate-pitch');
    Route::patch('/leads/{lead}', [LeadController::class, 'update'])->whereNumber('lead')->name('leads.update');
    Route::delete('/leads/{lead}', [LeadController::class, 'destroy'])->whereNumber('lead')->name('leads.destroy');
    Route::post('/leads/bulk-destroy', [LeadController::class, 'bulkDestroy'])->name('leads.bulk-destroy');

    Route::get('/campaigns', [CampaignController::class, 'index'])->name('campaigns.index');
    Route::post('/campaigns', [CampaignController::class, 'store'])->name('campaigns.store');
    Route::post('/campaigns/{campaign}/generate-template', [CampaignController::class, 'generateTemplate'])->whereNumber('campaign')->name('campaigns.generate-template');
    Route::patch('/campaigns/{campaign}', [CampaignController::class, 'update'])->whereNumber('campaign')->name('campaigns.update');
    Route::delete('/campaigns/{campaign}', [CampaignController::class, 'destroy'])->whereNumber('campaign')->name('campaigns.destroy');

    Route::get('/onboarding', [OnboardingController::class, 'show'])->name('onboarding');
    Route::post('/onboarding', [OnboardingController::class, 'store'])->name('onboarding.store');
    Route::post('/onboarding/skip', [OnboardingController::class, 'skip'])->name('onboarding.skip');

    Route::get('/discover', [DiscoverController::class, 'index'])->name('discover');
    Route::post('/discover/prepare-google-query', [DiscoverController::class, 'prepareGoogleQuery'])->name('discover.prepare-google-query');
    Route::post('/discover/search', [DiscoverController::class, 'search'])->name('discover.search');
    Route::post('/discover/save', [DiscoverController::class, 'save'])->name('discover.save');

    Route::get('/settings/ai', [AiSettingsController::class, 'edit'])->name('settings.ai');
    Route::post('/settings/ai', [AiSettingsController::class, 'update'])->name('settings.ai.update');
    Route::post('/settings/ai/test', [AiSettingsController::class, 'test'])->name('settings.ai.test');

    Route::post('/wa-templates', [WaTemplateController::class, 'store'])->name('wa-templates.store');
    Route::patch('/wa-templates/{waTemplate}', [WaTemplateController::class, 'update'])->whereNumber('waTemplate')->name('wa-templates.update');
    Route::delete('/wa-templates/{waTemplate}', [WaTemplateController::class, 'destroy'])->whereNumber('waTemplate')->name('wa-templates.destroy');
});

Route::fallback(function () {
    abort(404);
});
