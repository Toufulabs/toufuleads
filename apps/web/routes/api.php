<?php

use App\Http\Controllers\Api\V1\CampaignController;
use App\Http\Controllers\Api\V1\DiscoverExtractController;
use App\Http\Controllers\Api\V1\LeadBatchController;
use App\Http\Controllers\Api\V1\VerifyUserController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

Route::prefix('v1')->middleware('auth:sanctum')->group(function () {
    Route::get('/user/verify', VerifyUserController::class);
    Route::post('/campaigns', [CampaignController::class, 'store']);
    Route::get('/leads/place-ids', [LeadBatchController::class, 'placeIds']);
    Route::post('/leads/batch', [LeadBatchController::class, 'store']);
    Route::post('/discover/extract', DiscoverExtractController::class);
});
