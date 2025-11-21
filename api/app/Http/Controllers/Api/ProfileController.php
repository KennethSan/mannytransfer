<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProfileController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $user = $request->user()->load(['wallets.asset', 'orders' => function ($query) {
            $query->latest()->limit(10);
        }]);

        return response()->json([
            'user' => $user,
        ]);
    }
}
