<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\Fluent\AssertableJson;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_request_reset_token(): void
    {
        $user = User::factory()->create([
            'email' => 'learner@example.com',
        ]);

        $response = $this->postJson('/api/auth/password/forgot', [
            'email' => $user->email,
        ]);

        $response
            ->assertOk()
            ->assertJson(fn (AssertableJson $json) => $json
                ->where('message', 'If that email is registered, a reset token has been prepared for the instructor.')
                ->whereType('reset_token', 'string|null')
            );

        $record = DB::table('password_reset_tokens')->where('email', $user->email)->first();
        $this->assertNotNull($record);
        $this->assertTrue(Hash::check($response->json('reset_token'), $record->token));
    }

    public function test_password_can_be_reset_with_valid_token(): void
    {
        $user = User::factory()->create([
            'password' => Hash::make('OldPassword123!'),
        ]);

        $tokenResponse = $this->postJson('/api/auth/password/forgot', [
            'email' => $user->email,
        ]);

        $plainToken = $tokenResponse->json('reset_token');

        $reset = $this->postJson('/api/auth/password/reset', [
            'email' => $user->email,
            'token' => $plainToken,
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ]);

        $reset->assertOk()->assertJson(fn (AssertableJson $json) => $json
            ->where('message', 'Password updated successfully. You can now log in with the new credentials.')
        );

        $user->refresh();
        $this->assertTrue(Hash::check('NewPassword123!', $user->password));
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $user->email]);
    }

    public function test_reset_with_invalid_token_fails(): void
    {
        $user = User::factory()->create([
            'email' => 'student@example.com',
        ]);

        $this->postJson('/api/auth/password/forgot', [
            'email' => $user->email,
        ]);

        $response = $this->postJson('/api/auth/password/reset', [
            'email' => $user->email,
            'token' => 'invalid-token',
            'password' => 'AnotherPassword12!',
            'password_confirmation' => 'AnotherPassword12!',
        ]);

        $response->assertStatus(422)->assertJsonValidationErrors(['token']);
        $this->assertNull($user->fresh()->password_changed_at);
    }
}
