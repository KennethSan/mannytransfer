<?php

namespace App\Mail;

use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class EmailVerificationCodeMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public User $user,
        public string $token,
        public CarbonInterface $expiresAt
    ) {
    }

    public function build(): self
    {
        return $this
            ->subject('Verify your MannyTransfer email address')
            ->view('emails.auth.verify_code')
            ->with([
                'user' => $this->user,
                'token' => $this->token,
                'expiresAt' => $this->expiresAt,
            ]);
    }
}
