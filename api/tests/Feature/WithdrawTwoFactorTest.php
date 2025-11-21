<?php

namespace Tests\Feature;

use App\Models\Asset;
use App\Models\User;
use App\Models\Wallet;
use App\Support\Totp;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class WithdrawTwoFactorTest extends TestCase
{
    use RefreshDatabase;

    private function createAsset(): Asset
    {
        return Asset::create([
            'symbol' => 'BTC',
            'name' => 'Bitcoin',
            'precision' => 8,
            'withdrawal_fee' => '0.00000000',
            'is_tradable' => true,
            'is_withdrawable' => true,
        ]);
    }

    public function test_withdraw_requires_two_factor_to_be_enabled(): void
    {
        $asset = $this->createAsset();

        $user = User::factory()->create([
            'totp_secret' => null,
            'totp_backup_codes' => null,
        ]);

        Wallet::create([
            'user_id' => $user->id,
            'asset_id' => $asset->id,
            'balance_available' => '1.00000000',
            'balance_locked' => '0',
            'is_primary' => true,
        ]);

        $response = $this->actingAs($user)->postJson('/api/transactions/withdraw', [
            'asset_id' => $asset->id,
            'amount' => 0.25,
        ]);

        $response->assertStatus(403)->assertJson([
            'message' => 'Enable two-factor authentication before withdrawing funds.',
        ]);
    }

    public function test_withdraw_allows_valid_totp_code(): void
    {
        $asset = $this->createAsset();

        $secret = Totp::generateSecret();
        $user = User::factory()->create([
            'totp_secret' => $secret,
            'totp_backup_codes' => [],
        ]);

        Wallet::create([
            'user_id' => $user->id,
            'asset_id' => $asset->id,
            'balance_available' => '1.00000000',
            'balance_locked' => '0',
            'is_primary' => true,
        ]);

        $totpCode = Totp::generateCode($secret);

        $response = $this->actingAs($user)->postJson('/api/transactions/withdraw', [
            'asset_id' => $asset->id,
            'amount' => 0.25,
            'totp_code' => $totpCode,
        ]);

        $response->assertCreated()->assertJsonStructure([
            'transaction' => ['id', 'amount', 'status'],
        ]);

        $wallet = $user->wallets()->first()->fresh();
        $this->assertEquals('0.75000000', $wallet->balance_available);
        $this->assertEquals('0.25000000', $wallet->balance_locked);
    }

    public function test_backup_code_is_consumed_when_used(): void
    {
        $asset = $this->createAsset();

        $secret = Totp::generateSecret();
        $plainBackup = 'BACKUPCODE';

        $user = User::factory()->create([
            'totp_secret' => $secret,
            'totp_backup_codes' => [Hash::make($plainBackup)],
        ]);

        Wallet::create([
            'user_id' => $user->id,
            'asset_id' => $asset->id,
            'balance_available' => '0.50000000',
            'balance_locked' => '0',
            'is_primary' => true,
        ]);

        $response = $this->actingAs($user)->postJson('/api/transactions/withdraw', [
            'asset_id' => $asset->id,
            'amount' => 0.1,
            'backup_code' => $plainBackup,
        ]);

        $response->assertCreated();
        $this->assertCount(0, $user->fresh()->totp_backup_codes);
    }
}
