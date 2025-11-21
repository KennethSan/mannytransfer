<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\TransientToken;
use Symfony\Component\HttpFoundation\Response;

class EnforceSanctumTokenFreshness
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $token = $user?->currentAccessToken();

        if ($token) {
            if ($token instanceof TransientToken) {
                return $next($request);
            }

            $idleTimeout = (int) config('sanctum.idle_timeout', 30);
            $absoluteTimeout = (int) config('sanctum.absolute_timeout', 1440);
            $now = now();

            $lastUsedAt = $token->last_used_at ?? $token->created_at;
            if ($idleTimeout > 0 && $lastUsedAt && $lastUsedAt->lte($now->copy()->subMinutes($idleTimeout))) {
                $token->delete();

                abort(401, 'Session expired due to inactivity. Please log in again.');
            }

            $createdAt = $token->created_at;
            if ($absoluteTimeout > 0 && $createdAt && $createdAt->lte($now->copy()->subMinutes($absoluteTimeout))) {
                $token->delete();

                abort(401, 'Session expired. Please log in again.');
            }
        }

        return $next($request);
    }
}
