<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Models\AuditLog;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PasswordResetController extends Controller
{
    public function request(ForgotPasswordRequest $request): JsonResponse
    {
        $data = $request->validated();
        $email = strtolower($data['email']);

        $user = User::whereRaw('LOWER(email) = ?', [$email])->first();
        $plainToken = null;

        if ($user) {
            $plainToken = Str::random(64);
            $hashedToken = Hash::make($plainToken);

            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $user->email],
                [
                    'token' => $hashedToken,
                    'created_at' => now(),
                ]
            );

            AuditLog::create([
                'actor_user_id' => $user->id,
                'action' => 'auth.password.reset_requested',
                'target_type' => User::class,
                'target_id' => $user->id,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);
        }

        return response()->json([
            'message' => 'If that email is registered, a reset token has been prepared for the instructor.',
            'reset_token' => $plainToken,
        ]);
    }

    public function reset(ResetPasswordRequest $request): JsonResponse
    {
        $data = $request->validated();

        $record = DB::table('password_reset_tokens')
            ->where('email', $data['email'])
            ->first();

        if (! $record) {
            throw ValidationException::withMessages([
                'token' => 'Invalid or expired password reset token.',
            ]);
        }

        $createdAt = Carbon::parse($record->created_at);

        if ($createdAt->lt(now()->subHour())) {
            DB::table('password_reset_tokens')->where('email', $data['email'])->delete();

            throw ValidationException::withMessages([
                'token' => 'Password reset token has expired. Request a new one.',
            ]);
        }

        if (! Hash::check($data['token'], $record->token)) {
            throw ValidationException::withMessages([
                'token' => 'Invalid password reset token provided.',
            ]);
        }

        $user = User::where('email', $data['email'])->first();

        if (! $user) {
            DB::table('password_reset_tokens')->where('email', $data['email'])->delete();

            throw ValidationException::withMessages([
                'email' => 'We could not find an account for that email address.',
            ]);
        }

        $metadata = $user->security_metadata ?? [];
        if (! is_array($metadata)) {
            $metadata = [];
        }

        $metadata['last_password_reset'] = now()->toIso8601String();

        $user->forceFill([
            'password' => $data['password'],
            'password_changed_at' => now(),
            'security_metadata' => $metadata,
        ])->save();

        DB::table('password_reset_tokens')->where('email', $data['email'])->delete();

        AuditLog::create([
            'actor_user_id' => $user->id,
            'action' => 'auth.password.reset_completed',
            'target_type' => User::class,
            'target_id' => $user->id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'message' => 'Password updated successfully. You can now log in with the new credentials.',
        ]);
    }
}
