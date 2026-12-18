<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ExtensionTokenController extends Controller
{
    /**
     * Mint a fresh Sanctum token for the companion Chrome Extension.
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        $user->tokens()->where('name', 'toufuleads-extension')->delete();

        $token = $user->createToken('toufuleads-extension')->plainTextToken;

        return response()->json([
            'token' => $token,
            'apiBaseUrl' => rtrim($request->getSchemeAndHttpHost(), '/'),
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
        ]);
    }
}
