<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;

class AdminUserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = User::query()
            ->with('wallets.asset')
            ->latest();

        if ($request->filled('role')) {
            $role = $request->string('role')->toString();
            if (in_array($role, ['admin', 'user'], true)) {
                $query->where('role', $role);
            }
        }

        if ($request->has('is_frozen')) {
            $query->where('is_frozen', $request->boolean('is_frozen'));
        }

        if ($request->filled('search')) {
            $search = $request->string('search')->toString();
            $query->where(function ($inner) use ($search) {
                $inner->where('email', 'like', "%{$search}%")
                    ->orWhere('name', 'like', "%{$search}%");
            });
        }

        $perPage = (int) min(max($request->integer('per_page', 20), 1), 100);

        return response()->json(
            $query->paginate($perPage)->withQueryString()
        );
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $data = $request->validate([
            'is_frozen' => ['sometimes', 'boolean'],
            'kyc_status' => ['sometimes', 'string', 'in:pending,approved,rejected'],
            'role' => ['sometimes', 'string', 'in:user,admin'],
        ]);

        if ($request->user()->is($user)) {
            if (array_key_exists('is_frozen', $data) && $data['is_frozen']) {
                abort(422, 'You cannot freeze your own account.');
            }

            if (array_key_exists('role', $data) && $data['role'] !== $user->role) {
                abort(422, 'You cannot change your own role.');
            }
        }

        $user->fill($data);
        $dirty = Arr::except($user->getDirty(), ['updated_at']);

        if (! empty($dirty)) {
            $user->save();

            AuditLog::create([
                'actor_user_id' => $request->user()->id,
                'action' => 'admin.user.updated',
                'target_type' => User::class,
                'target_id' => $user->id,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'metadata' => ['changes' => $dirty],
            ]);
        }

        return response()->json([
            'user' => $user->load('wallets.asset'),
        ]);
    }
}
