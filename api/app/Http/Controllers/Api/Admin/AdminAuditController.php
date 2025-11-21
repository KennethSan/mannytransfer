<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminAuditController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = AuditLog::query()
            ->with('actor')
            ->latest();

        if ($request->filled('action')) {
            $action = $request->string('action')->toString();
            $query->where('action', 'like', "%{$action}%");
        }

        if ($request->filled('actor_email')) {
            $actorEmail = $request->string('actor_email')->toString();
            $query->whereHas('actor', function ($inner) use ($actorEmail) {
                $inner->where('email', 'like', "%{$actorEmail}%");
            });
        }

        $perPage = (int) min(max($request->integer('per_page', 50), 1), 100);

        return response()->json(
            $query->paginate($perPage)->withQueryString()
        );
    }
}
