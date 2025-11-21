<?php

use App\Http\Controllers\Api\Admin\AdminAuditController;
use App\Http\Controllers\Api\Admin\AdminSystemController;
use App\Http\Controllers\Api\Admin\AdminKycController;
use App\Http\Controllers\Api\Admin\AdminUserController;
use App\Http\Controllers\Api\Admin\AdminTransactionController;
use App\Http\Controllers\Api\AssetController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\EmailVerificationController;
use App\Http\Controllers\Api\TwoFactorController;
use App\Http\Controllers\Api\PasswordResetController;
use App\Http\Controllers\Api\KycDocumentController;
use App\Http\Controllers\Api\MarketController;
use App\Http\Controllers\Api\OrderControllerV2;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\TransactionController;
use Illuminate\Support\Facades\Route;

Route::get('public/market/summary', [MarketController::class, 'publicSummary']);
Route::get('public/market/history', [MarketController::class, 'publicHistory']);

Route::prefix('auth')->group(function (): void {
    Route::post('register', [AuthController::class, 'register']);
    Route::post('login', [AuthController::class, 'login'])->middleware('throttle:auth-login');

    Route::middleware(['auth:sanctum', 'enforce.token.freshness'])->group(function (): void {
        Route::post('logout', [AuthController::class, 'logout']);
        Route::get('me', [ProfileController::class, 'show']);
        Route::post('email/resend', [EmailVerificationController::class, 'resend'])->middleware('throttle:auth-email-resend');
        Route::group(['middleware' => 'throttle:auth-totp'], function (): void {
            Route::get('totp/setup', [TwoFactorController::class, 'setup']);
            Route::post('totp/enable', [TwoFactorController::class, 'enable']);
            Route::post('totp/disable', [TwoFactorController::class, 'disable']);
        });
    });

    Route::post('email/verify', [EmailVerificationController::class, 'verify'])->middleware('throttle:auth-email-verify');
    Route::post('password/forgot', [PasswordResetController::class, 'request'])->middleware('throttle:auth-password-forgot');
    Route::post('password/reset', [PasswordResetController::class, 'reset'])->middleware('throttle:auth-password-reset');
});

Route::middleware(['auth:sanctum', 'enforce.token.freshness'])->group(function (): void {
    Route::get('assets', [AssetController::class, 'index']);
    Route::get('wallets', [AssetController::class, 'wallets']);

    Route::get('market/orderbook', [MarketController::class, 'orderbook']);
    Route::get('market/trades', [MarketController::class, 'trades']);
    Route::get('market/ticker', [MarketController::class, 'ticker']);
    Route::get('market/markets', [MarketController::class, 'markets']);

    Route::get('orders', [OrderControllerV2::class, 'index']);
    Route::post('orders', [OrderControllerV2::class, 'store'])->middleware('throttle:order-placement');
    Route::post('orders/{order}/cancel', [OrderControllerV2::class, 'destroy']);

    Route::get('kyc/documents', [KycDocumentController::class, 'index']);
    Route::post('kyc/documents', [KycDocumentController::class, 'store']);

    Route::get('transactions', [TransactionController::class, 'index']);
    Route::post('transactions/deposit', [TransactionController::class, 'deposit']);
    Route::post('transactions/withdraw', [TransactionController::class, 'withdraw'])->middleware('throttle:withdrawals');
});

Route::middleware(['auth:sanctum', 'enforce.token.freshness', 'can:access-admin'])->prefix('admin')->group(function (): void {
    Route::get('users', [AdminUserController::class, 'index']);
    Route::patch('users/{user}', [AdminUserController::class, 'update']);

    Route::get('kyc/documents', [AdminKycController::class, 'index']);
    Route::get('kyc/documents/{document}/download', [AdminKycController::class, 'download']);
    Route::post('kyc/documents/{document}/review', [AdminKycController::class, 'review']);

    Route::get('audit-logs', [AdminAuditController::class, 'index']);
    Route::get('system/settings', [AdminSystemController::class, 'show']);
    Route::put('system/settings', [AdminSystemController::class, 'update']);
    Route::get('transactions', [AdminTransactionController::class, 'index']);
    Route::post('transactions/{transaction}/approve', [AdminTransactionController::class, 'approve']);
    Route::post('transactions/{transaction}/reject', [AdminTransactionController::class, 'reject']);
    Route::post('transactions/credit', [AdminTransactionController::class, 'credit']);
    Route::post('transactions/debit', [AdminTransactionController::class, 'debit']);
});
