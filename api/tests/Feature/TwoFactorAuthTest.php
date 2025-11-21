<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\Totp;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\Fluent\AssertableJson;
use Tests\TestCase;

class TwoFactorAuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_setup_and_enable_totp(): void
    {
        $user = User::factory()->create([
            'totp_secret' => null,
            'security_metadata' => null,
        ]);

        $setup = $this->actingAs($user)->getJson('/api/auth/totp/setup');

        $setup
            ->assertOk()
            ->assertJson(fn (AssertableJson $json) => $json
                ->has('secret')
                ->has('provisioning_uri')
            );

        $secret = $setup->json('secret');
        $code = Totp::generateCode($secret);

        $enable = $this->postJson('/api/auth/totp/enable', [
            'totp_code' => $code,
        ]);

        $enable
            ->assertOk()
            ->assertJson(fn (AssertableJson $json) => $json
                ->where('message', 'Two-factor authentication enabled.')
                ->has('backup_codes', 8)
            );

        $fresh = $user->fresh();
        $this->assertTrue($fresh->two_factor_enabled);
        $this->assertCount(8, $fresh->totp_backup_codes);
        $this->assertArrayNotHasKey('pending_totp', $fresh->security_metadata ?? []);
    }

    public function test_login_requires_two_factor_when_enabled(): void
    {
        $password = 'SecurePass123!';
        $secret = Totp::generateSecret();
        $backupCode = 'BACKUPCODE';

        $user = User::factory()->create([
            'email' => 'totp-user@example.com',
            'password' => Hash::make($password),
            'totp_secret' => $secret,
            'totp_backup_codes' => [Hash::make($backupCode)],
        ]);

        $missing = $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => $password,
        ]);

        $missing->assertStatus(422)->assertJsonValidationErrors(['totp_code']);

        $totpCode = Totp::generateCode($secret);

        $success = $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => $password,
            'totp_code' => $totpCode,
        ]);

        $success->assertOk()->assertJson(fn (AssertableJson $json) => $json
            ->where('user.two_factor_enabled', true)
            ->etc()
        );

        $backup = $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => $password,
            'backup_code' => $backupCode,
        ]);

        $backup->assertOk();
        $this->assertCount(0, $user->fresh()->totp_backup_codes);
    }
}
