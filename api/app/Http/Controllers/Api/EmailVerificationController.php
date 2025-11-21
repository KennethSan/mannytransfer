<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\EmailVerificationToken;
use App\Models\User;
use App\Services\EmailVerificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class EmailVerificationController extends Controller
{
    public function resend(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user) {
            abort(401, 'Authenticated user required.');
        }

        if ($user->email_verified_at) {
            return response()->json([
                'message' => 'Email address is already verified.',
            ]);
        }

        /** @var EmailVerificationService $service */
        $service = resolve(EmailVerificationService::class);
        $expiresAt = $service->send($user);

        AuditLog::create([
            'actor_user_id' => $user->id,
            'action' => 'auth.email_verification.requested',
            'target_type' => User::class,
            'target_id' => $user->id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'metadata' => [
                'expires_at' => $expiresAt->toIso8601String(),
            ],
        ]);

        return response()->json([
            'message' => 'Verification email sent. Check your inbox for the 6-digit code.',
        ]);
    }

    public function verify(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'digits:6'],
            'email' => ['required', 'string', 'email', Rule::exists('users', 'email')],
        ]);

        $user = User::where('email', $data['email'])->firstOrFail();

        if ($user->email_verified_at) {
            return response()->json([
                'message' => 'Email has already been verified.',
            ]);
        }

        $hashedToken = hash('sha256', $data['token']);

        $tokenRecord = EmailVerificationToken::where('user_id', $user->id)
            ->where('token', $hashedToken)
            ->first();

        if (! $tokenRecord) {
            abort(422, 'Invalid or expired verification token.');
        }

        if ($tokenRecord->expires_at && $tokenRecord->expires_at->isPast()) {
            $tokenRecord->delete();
            abort(422, 'Verification token has expired.');
        }

        $user->forceFill([
            'email_verified_at' => now(),
        ])->save();

        $tokenRecord->delete();

        AuditLog::create([
            'actor_user_id' => $request->user()?->id,
            'action' => 'auth.email_verification.completed',
            'target_type' => User::class,
            'target_id' => $user->id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'metadata' => [
                'email' => $user->email,
            ],
        ]);

        return response()->json([
            'message' => 'Email verified successfully.',
            'user' => $user->fresh(['wallets.asset']),
        ]);
    }
}
