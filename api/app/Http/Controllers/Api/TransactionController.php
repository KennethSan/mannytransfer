<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Transactions\StoreDepositRequest;
use App\Http\Requests\Transactions\StoreWithdrawRequest;
use App\Models\AuditLog;
use App\Models\Transaction;
use App\Support\Totp;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class TransactionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $transactions = $request->user()
            ->transactions()
            ->with('asset')
            ->latest()
            ->paginate(20);

        return response()->json($transactions);
    }

    public function deposit(StoreDepositRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = $request->user();

        if ($user->is_frozen) {
            abort(403, 'Your account is currently frozen.');
        }

        $wallet = $user->wallets()->where('asset_id', $data['asset_id'])->firstOrFail();

        $amount = bcadd((string) $data['amount'], '0', 8);

        $transaction = Transaction::create([
            'user_id' => $user->id,
            'asset_id' => $wallet->asset_id,
            'type' => 'deposit',
            'amount' => $amount,
            'status' => 'pending',
            'reference' => (string) Str::uuid(),
            'notes' => $data['notes'] ?? null,
        ]);

        AuditLog::create([
            'actor_user_id' => $user->id,
            'action' => 'transaction.deposit.requested',
            'target_type' => Transaction::class,
            'target_id' => $transaction->id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'metadata' => [
                'amount' => $amount,
                'asset_id' => $wallet->asset_id,
            ],
        ]);

        return response()->json([
            'transaction' => $transaction->load('asset'),
        ], 201);
    }

    public function withdraw(StoreWithdrawRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = $request->user();

        if ($user->is_frozen) {
            abort(403, 'Your account is currently frozen.');
        }

        if (! $user->totp_secret) {
            abort(403, 'Enable two-factor authentication before withdrawing funds.');
        }

        $twoFactorVerified = false;
        $backupUsed = false;
        $updatedBackupCodes = null;

        if (! empty($data['totp_code']) && Totp::verify((string) $user->totp_secret, (string) $data['totp_code'])) {
            $twoFactorVerified = true;
        }

        $remainingCodes = $user->totp_backup_codes ?? [];

        if (! $twoFactorVerified && ! empty($data['backup_code'])) {
            foreach ($remainingCodes as $index => $stored) {
                if (Hash::check((string) $data['backup_code'], $stored)) {
                    $twoFactorVerified = true;
                    $backupUsed = true;
                    unset($remainingCodes[$index]);
                    $updatedBackupCodes = array_values($remainingCodes);
                    break;
                }
            }
        }

        if (! $twoFactorVerified) {
            throw ValidationException::withMessages([
                'totp_code' => 'Valid two-factor authentication code is required to withdraw.',
            ]);
        }

        return DB::transaction(function () use ($data, $user, $request, $backupUsed, $updatedBackupCodes) {
            $wallet = $user->wallets()
                ->where('asset_id', $data['asset_id'])
                ->lockForUpdate()
                ->firstOrFail();

            $amount = bcadd((string) $data['amount'], '0', 8);
            $available = (string) $wallet->balance_available;

            if (bccomp($available, $amount, 8) < 0) {
                throw ValidationException::withMessages([
                    'amount' => 'Insufficient balance to place this withdraw request.',
                ]);
            }

            $wallet->balance_available = bcsub($available, $amount, 8);
            $wallet->balance_locked = bcadd((string) $wallet->balance_locked, $amount, 8);
            $wallet->save();

            $transaction = Transaction::create([
                'user_id' => $user->id,
                'asset_id' => $wallet->asset_id,
                'type' => 'withdraw',
                'amount' => $amount,
                'status' => 'pending',
                'reference' => (string) Str::uuid(),
                'external_address' => $data['external_address'] ?? null,
                'notes' => $data['notes'] ?? null,
            ]);

            AuditLog::create([
                'actor_user_id' => $user->id,
                'action' => 'transaction.withdraw.requested',
                'target_type' => Transaction::class,
                'target_id' => $transaction->id,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'metadata' => [
                    'amount' => $amount,
                    'asset_id' => $wallet->asset_id,
                    'two_factor_method' => $backupUsed ? 'backup_code' : 'totp',
                ],
            ]);

            if ($backupUsed && $updatedBackupCodes !== null) {
                $user->forceFill(['totp_backup_codes' => $updatedBackupCodes])->save();
            }

            return response()->json([
                'transaction' => $transaction->load('asset'),
            ], 201);
        });
    }
}
