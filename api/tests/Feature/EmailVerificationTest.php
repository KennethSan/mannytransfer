<?php

namespace Tests\Feature;

use App\Mail\EmailVerificationCodeMail;
use App\Models\EmailVerificationToken;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\Fluent\AssertableJson;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class EmailVerificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_request_verification_code(): void
    {
        Mail::fake();

        $user = User::factory()->create([
            'email_verified_at' => null,
        ]);

        $response = $this->actingAs($user)->postJson('/api/auth/email/resend');

        $response
            ->assertOk()
            ->assertJson(fn (AssertableJson $json) => $json
                ->where('message', 'Verification email sent. Check your inbox for the 6-digit code.')
                ->etc()
            );

        $tokenRecord = EmailVerificationToken::where('user_id', $user->id)->first();
        $this->assertNotNull($tokenRecord);
        $this->assertNotNull($tokenRecord->expires_at);

        Mail::assertSent(EmailVerificationCodeMail::class, function (EmailVerificationCodeMail $mail) use ($user) {
            $this->assertEquals(6, strlen($mail->token));
            $this->assertTrue(ctype_digit($mail->token));

            return $mail->hasTo($user->email);
        });
    }

    public function test_token_verifies_email_and_is_deleted(): void
    {
        $user = User::factory()->create([
            'email_verified_at' => null,
        ]);

        $plainToken = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        EmailVerificationToken::create([
            'user_id' => $user->id,
            'token' => hash('sha256', $plainToken),
            'expires_at' => now()->addHour(),
        ]);

        $response = $this->postJson('/api/auth/email/verify', [
            'email' => $user->email,
            'token' => $plainToken,
        ]);

        $response
            ->assertOk()
            ->assertJson(fn (AssertableJson $json) => $json
                ->where('message', 'Email verified successfully.')
                ->etc()
            );

        $this->assertNotNull($user->fresh()->email_verified_at);
        $this->assertDatabaseMissing('email_verification_tokens', [
            'user_id' => $user->id,
        ]);
    }
}
