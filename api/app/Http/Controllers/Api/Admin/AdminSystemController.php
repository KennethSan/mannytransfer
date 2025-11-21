<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Support\SystemSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminSystemController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json([
            'settings' => SystemSettings::snapshot(),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'trading_paused' => ['required', 'boolean'],
            'order_rate_limit_per_minute' => ['required', 'integer', 'min:1', 'max:200'],
        ]);

        SystemSettings::set('trading_paused', $data['trading_paused']);
        SystemSettings::set('order_rate_limit_per_minute', $data['order_rate_limit_per_minute']);

        AuditLog::create([
            'actor_user_id' => $request->user()->id,
            'action' => 'admin.system.settings_updated',
            'target_type' => null,
            'target_id' => null,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'metadata' => $data,
        ]);

        return response()->json([
            'settings' => SystemSettings::snapshot(),
        ]);
    }
}
