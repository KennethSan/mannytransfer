<?php

namespace App\Services;

use App\Mail\EmailVerificationCodeMail;
use App\Models\EmailVerificationToken;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;

class EmailVerificationService
{
    public function send(User $user): CarbonInterface
    {
        $plainToken = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $expiresAt = Carbon::now()->addMinutes(30);

        EmailVerificationToken::updateOrCreate(
            ['user_id' => $user->id],
            [
                'token' => hash('sha256', $plainToken),
                'expires_at' => $expiresAt,
            ]
        );

        Mail::to($user->email)->send(new EmailVerificationCodeMail($user, $plainToken, $expiresAt));

        return $expiresAt;
    }
}
