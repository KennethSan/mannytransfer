<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Support\Totp;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class TwoFactorController extends Controller
{
    public function setup(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user) {
            abort(401, 'Authentication required.');
        }

        if ($user->totp_secret) {
            abort(409, 'Two-factor authentication is already enabled.');
        }

        $secret = Totp::generateSecret();
        $metadata = $user->security_metadata ?? [];
        $metadata['pending_totp'] = [
            'secret' => $secret,
            'generated_at' => now()->toIso8601String(),
        ];

        $user->forceFill([
            'security_metadata' => $metadata,
        ])->save();

        return response()->json([
            'secret' => $secret,
            'provisioning_uri' => Totp::provisioningUri($user->email, config('app.name', 'MannyTransfer'), $secret),
        ]);
    }

    public function enable(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user) {
            abort(401, 'Authentication required.');
        }

        if ($user->totp_secret) {
            abort(409, 'Two-factor authentication already enabled.');
        }

        $data = $request->validate([
            'totp_code' => ['required', 'string', 'size:6'],
        ]);

        $metadata = $user->security_metadata ?? [];
        $pending = $metadata['pending_totp']['secret'] ?? null;

        if (! $pending) {
            abort(400, 'Generate a setup key before enabling two-factor authentication.');
        }

        if (! Totp::verify($pending, $data['totp_code'])) {
            abort(422, 'Invalid TOTP code.');
        }

        $backupCodes = collect(range(1, 8))->map(function () {
            return strtoupper(Str::random(10));
        });

        $user->forceFill([
            'totp_secret' => $pending,
            'totp_backup_codes' => $backupCodes->map(fn ($code) => Hash::make($code))->all(),
            'security_metadata' => collect($metadata)->except('pending_totp')->all(),
        ])->save();

        AuditLog::create([
            'actor_user_id' => $user->id,
            'action' => 'auth.totp.enabled',
            'target_type' => get_class($user),
            'target_id' => $user->id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'message' => 'Two-factor authentication enabled.',
            'backup_codes' => $backupCodes->all(),
        ]);
    }

    public function disable(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user) {
            abort(401, 'Authentication required.');
        }

        if (! $user->totp_secret) {
            abort(400, 'Two-factor authentication is not enabled.');
        }

        $data = $request->validate([
            'totp_code' => ['nullable', 'string', 'size:6'],
            'backup_code' => ['nullable', 'string', 'min:6', 'max:16'],
        ]);

        $totpValid = false;

        if (! empty($data['totp_code'])) {
            $totpValid = Totp::verify($user->totp_secret, $data['totp_code']);
        }

        $backupValid = false;
        $remainingCodes = $user->totp_backup_codes ?? [];

        if (! $totpValid && ! empty($data['backup_code'])) {
            foreach ($remainingCodes as $index => $stored) {
                if (Hash::check($data['backup_code'], $stored)) {
                    $backupValid = true;
                    unset($remainingCodes[$index]);
                    break;
                }
            }
        }

        if (! $totpValid && ! $backupValid) {
            abort(422, 'Provide a valid TOTP code or backup code to disable.');
        }

        $user->forceFill([
            'totp_secret' => null,
            'totp_backup_codes' => $backupValid ? array_values($remainingCodes) : [],
        ])->save();

        $metadata = $user->security_metadata ?? [];
        unset($metadata['pending_totp']);
        $user->forceFill(['security_metadata' => $metadata])->save();

        AuditLog::create([
            'actor_user_id' => $user->id,
            'action' => 'auth.totp.disabled',
            'target_type' => get_class($user),
            'target_id' => $user->id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'message' => 'Two-factor authentication disabled.',
        ]);
    }
}
