<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Asset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssetController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $assets = Asset::query()
            ->orderBy('symbol')
            ->get();

        $wallets = $request->user()
            ->wallets()
            ->with('asset')
            ->get()
            ->keyBy(fn ($wallet) => $wallet->asset->symbol);

        return response()->json([
            'assets' => $assets,
            'wallets' => $wallets,
        ]);
    }

    public function wallets(Request $request): JsonResponse
    {
        $wallets = $request->user()
            ->wallets()
            ->with('asset')
            ->orderByDesc('is_primary')
            ->orderByRaw('balance_available + balance_locked DESC')
            ->get();

        return response()->json([
            'wallets' => $wallets,
        ]);
    }
}
