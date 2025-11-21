<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdjustBalanceRequest;
use App\Models\AuditLog;
use App\Models\Transaction;
use App\Models\Wallet;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AdminTransactionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Transaction::query()
            ->with(['user', 'asset', 'reviewer'])
            ->latest();

        if ($request->filled('status')) {
            $status = $request->string('status')->toString();
            $query->where('status', $status);
        }

        if ($request->filled('type')) {
            $type = $request->string('type')->toString();
            if (in_array($type, ['deposit', 'withdraw'], true)) {
                $query->where('type', $type);
            }
        }

        $perPage = (int) min(max($request->integer('per_page', 25), 1), 100);

        return response()->json(
            $query->paginate($perPage)->withQueryString()
        );
    }

    public function approve(Request $request, Transaction $transaction): JsonResponse
    {
        if ($transaction->status !== 'pending') {
            abort(422, 'Only pending transactions can be approved.');
        }

        $data = $request->validate([
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        DB::transaction(function () use ($transaction, $request, $data) {
            $wallet = Wallet::where('user_id', $transaction->user_id)
                ->where('asset_id', $transaction->asset_id)
                ->lockForUpdate()
                ->firstOrFail();

            $amount = (string) $transaction->amount;

            if ($transaction->type === 'deposit') {
                $wallet->balance_available = bcadd((string) $wallet->balance_available, $amount, 8);
            } else {
                if (bccomp((string) $wallet->balance_locked, $amount, 8) < 0) {
                    throw ValidationException::withMessages([
                        'transaction' => 'Locked balance is insufficient to approve this withdrawal.',
                    ]);
                }

                $wallet->balance_locked = bcsub((string) $wallet->balance_locked, $amount, 8);
            }

            $wallet->save();

            $transaction->fill([
                'status' => 'approved',
                'approved_at' => now(),
                'reviewer_id' => $request->user()->id,
                'notes' => $data['notes'] ?? $transaction->notes,
            ])->save();

            AuditLog::create([
                'actor_user_id' => $request->user()->id,
                'action' => 'admin.transaction.approved',
                'target_type' => Transaction::class,
                'target_id' => $transaction->id,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'metadata' => [
                    'transaction_type' => $transaction->type,
                    'amount' => $amount,
                    'asset_id' => $transaction->asset_id,
                ],
            ]);
        });

        return response()->json([
            'transaction' => $transaction->load(['user', 'asset', 'reviewer']),
        ]);
    }

    public function reject(Request $request, Transaction $transaction): JsonResponse
    {
        if ($transaction->status !== 'pending') {
            abort(422, 'Only pending transactions can be rejected.');
        }

        $data = $request->validate([
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        DB::transaction(function () use ($transaction, $request, $data) {
            if ($transaction->type === 'withdraw') {
                $wallet = Wallet::where('user_id', $transaction->user_id)
                    ->where('asset_id', $transaction->asset_id)
                    ->lockForUpdate()
                    ->firstOrFail();

                if (bccomp((string) $wallet->balance_locked, (string) $transaction->amount, 8) < 0) {
                    throw ValidationException::withMessages([
                        'transaction' => 'Locked balance is insufficient to reject this withdrawal.',
                    ]);
                }

                $wallet->balance_locked = bcsub((string) $wallet->balance_locked, (string) $transaction->amount, 8);
                $wallet->balance_available = bcadd((string) $wallet->balance_available, (string) $transaction->amount, 8);
                $wallet->save();
            }

            $transaction->fill([
                'status' => 'rejected',
                'reviewer_id' => $request->user()->id,
                'notes' => $data['notes'] ?? $transaction->notes,
            ])->save();

            AuditLog::create([
                'actor_user_id' => $request->user()->id,
                'action' => 'admin.transaction.rejected',
                'target_type' => Transaction::class,
                'target_id' => $transaction->id,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'metadata' => [
                    'transaction_type' => $transaction->type,
                    'amount' => (string) $transaction->amount,
                    'asset_id' => $transaction->asset_id,
                ],
            ]);
        });

        return response()->json([
            'transaction' => $transaction->load(['user', 'asset', 'reviewer']),
        ]);
    }

    public function credit(AdjustBalanceRequest $request): JsonResponse
    {
        $data = $request->validated();

        $transaction = DB::transaction(function () use ($data, $request) {
            $wallet = Wallet::where('user_id', $data['user_id'])
                ->where('asset_id', $data['asset_id'])
                ->lockForUpdate()
                ->first();

            if (! $wallet) {
                $wallet = Wallet::create([
                    'user_id' => $data['user_id'],
                    'asset_id' => $data['asset_id'],
                    'balance_available' => 0,
                    'balance_locked' => 0,
                    'is_primary' => false,
                ]);
            }

            $amount = bcadd((string) $data['amount'], '0', 8);
            $wallet->balance_available = bcadd((string) $wallet->balance_available, $amount, 8);
            $wallet->save();

            $transaction = Transaction::create([
                'user_id' => $data['user_id'],
                'asset_id' => $data['asset_id'],
                'type' => 'deposit',
                'amount' => $amount,
                'status' => 'approved',
                'reference' => (string) Str::uuid(),
                'approved_at' => now(),
                'reviewer_id' => $request->user()->id,
                'notes' => $data['notes'] ?? null,
                'meta' => ['source' => 'admin-credit'],
            ]);

            AuditLog::create([
                'actor_user_id' => $request->user()->id,
                'action' => 'admin.transaction.credit',
                'target_type' => Transaction::class,
                'target_id' => $transaction->id,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'metadata' => [
                    'amount' => $amount,
                    'asset_id' => $data['asset_id'],
                    'user_id' => $data['user_id'],
                ],
            ]);

            return $transaction;
        });

        return response()->json([
            'transaction' => $transaction->load(['user', 'asset', 'reviewer']),
        ], 201);
    }

    public function debit(AdjustBalanceRequest $request): JsonResponse
    {
        $data = $request->validated();

        $transaction = DB::transaction(function () use ($data, $request) {
            $wallet = Wallet::where('user_id', $data['user_id'])
                ->where('asset_id', $data['asset_id'])
                ->lockForUpdate()
                ->firstOrFail();

            $amount = bcadd((string) $data['amount'], '0', 8);

            if (bccomp((string) $wallet->balance_available, $amount, 8) < 0) {
                throw ValidationException::withMessages([
                    'amount' => 'Available balance is insufficient to perform this debit.',
                ]);
            }

            $wallet->balance_available = bcsub((string) $wallet->balance_available, $amount, 8);
            $wallet->save();

            $transaction = Transaction::create([
                'user_id' => $data['user_id'],
                'asset_id' => $data['asset_id'],
                'type' => 'withdraw',
                'amount' => $amount,
                'status' => 'approved',
                'reference' => (string) Str::uuid(),
                'approved_at' => now(),
                'reviewer_id' => $request->user()->id,
                'notes' => $data['notes'] ?? null,
                'meta' => ['source' => 'admin-debit'],
            ]);

            AuditLog::create([
                'actor_user_id' => $request->user()->id,
                'action' => 'admin.transaction.debit',
                'target_type' => Transaction::class,
                'target_id' => $transaction->id,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'metadata' => [
                    'amount' => $amount,
                    'asset_id' => $data['asset_id'],
                    'user_id' => $data['user_id'],
                ],
            ]);

            return $transaction;
        });

        return response()->json([
            'transaction' => $transaction->load(['user', 'asset', 'reviewer']),
        ], 201);
    }
}
