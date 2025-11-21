<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Verify your email</title>
    <style>
        body { font-family: Arial, sans-serif; background-color: #f6f6f6; color: #111827; margin: 0; padding: 0; }
        .wrapper { max-width: 560px; margin: 32px auto; background-color: #ffffff; border-radius: 12px; padding: 32px; }
        .cta { display: inline-block; background-color: #2563eb; color: #ffffff; padding: 12px 24px; border-radius: 9999px; text-decoration: none; font-weight: 600; }
        .token { font-size: 24px; font-weight: 700; letter-spacing: 4px; margin: 24px 0; }
        p { line-height: 1.6; }
        small { color: #6b7280; }
    </style>
</head>
<body>
    <div class="wrapper">
        <h1>Confirm your email</h1>
        <p>Hello {{ $user->name ?? 'there' }},</p>
        <p>Use the verification code below to confirm your MannyTransfer account.</p>
        <div class="token">{{ $token }}</div>
        <p>For your security, this code expires at {{ $expiresAt->setTimezone('UTC')->format('Y-m-d H:i \U\T\C') }}.</p>
        <p>If you did not create an account, you can ignore this email.</p>
        <p>Thanks,<br>The MannyTransfer Team</p>
        <p><small>This email was sent automatically. Replies to this address are not monitored.</small></p>
    </div>
</body>
</html>
