<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Models\Asset;
use App\Models\AuditLog;
use App\Models\User;
use App\Models\Wallet;
use App\Support\SystemSettings;
use App\Support\Totp;
use App\Services\EmailVerificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(RegisterRequest $request): JsonResponse
    {
        $data = $request->validated();

        $user = DB::transaction(function () use ($data, $request) {
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['password'],
                'role' => 'user',
                'kyc_status' => 'pending',
                'security_metadata' => ['source' => 'self-register'],
            ]);

            $assets = Asset::all();

            foreach ($assets as $asset) {
                Wallet::firstOrCreate(
                    [
                        'user_id' => $user->id,
                        'asset_id' => $asset->id,
                    ],
                    [
                        'balance_available' => 0,
                        'balance_locked' => 0,
                        'is_primary' => $asset->symbol === 'USDT',
                    ]
                );
            }

            AuditLog::create([
                'actor_user_id' => $user->id,
                'action' => 'auth.register',
                'target_type' => User::class,
                'target_id' => $user->id,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'metadata' => ['email' => $user->email],
            ]);

            return $user;
        });

        $expiresAt = null;

        if (! $user->email_verified_at) {
            /** @var EmailVerificationService $verificationService */
            $verificationService = resolve(EmailVerificationService::class);
            $expiresAt = $verificationService->send($user);

            AuditLog::create([
                'actor_user_id' => $user->id,
                'action' => 'auth.email_verification.requested',
                'target_type' => User::class,
                'target_id' => $user->id,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'metadata' => [
                    'expires_at' => $expiresAt->toIso8601String(),
                    'auto_issued' => true,
                ],
            ]);
        }

        $token = $user->createToken('auth_token')->plainTextToken;

        $user->setAttribute('system_flags', SystemSettings::snapshot());

        return response()->json([
            'token' => $token,
            'user' => $user->load('wallets.asset'),
        ], 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $data = $request->validated();

        $user = User::where('email', $data['email'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => __('auth.failed'),
            ]);
        }

        if ($user->is_frozen) {
            throw ValidationException::withMessages([
                'email' => __('Your account is currently frozen. Please contact support.'),
            ]);
        }

        $twoFactorVerified = false;
        $backupUsed = false;
        $totpAttributes = [];

        if ($user->totp_secret) {
            if (! empty($data['totp_code']) && Totp::verify($user->totp_secret, $data['totp_code'])) {
                $twoFactorVerified = true;
            }

            $remainingCodes = $user->totp_backup_codes ?? [];

            if (! $twoFactorVerified && ! empty($data['backup_code'])) {
                foreach ($remainingCodes as $index => $stored) {
                    if (Hash::check($data['backup_code'], $stored)) {
                        $twoFactorVerified = true;
                        $backupUsed = true;
                        unset($remainingCodes[$index]);
                        $totpAttributes['totp_backup_codes'] = array_values($remainingCodes);
                        break;
                    }
                }
            }

            if (! $twoFactorVerified) {
                throw ValidationException::withMessages([
                    'totp_code' => __('Two-factor authentication code is invalid or missing.'),
                ]);
            }
        }

        $totpAttributes['last_login_at'] = now();
        $totpAttributes['last_login_ip'] = $request->ip();

        $user->forceFill($totpAttributes)->save();

        $user->tokens()->delete();
        $token = $user->createToken('auth_token')->plainTextToken;

        $user->setAttribute('system_flags', SystemSettings::snapshot());

        AuditLog::create([
            'actor_user_id' => $user->id,
            'action' => 'auth.login',
            'target_type' => User::class,
            'target_id' => $user->id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'metadata' => $user->totp_secret ? ['two_factor_method' => $backupUsed ? 'backup_code' : 'totp'] : null,
        ]);

        return response()->json([
            'token' => $token,
            'user' => $user->load('wallets.asset'),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = $request->user();

        if ($user && $request->user()?->currentAccessToken()) {
            $request->user()->currentAccessToken()->delete();
        }

        AuditLog::create([
            'actor_user_id' => $user?->id,
            'action' => 'auth.logout',
            'target_type' => User::class,
            'target_id' => $user?->id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(['message' => 'Logged out']);
    }
}
