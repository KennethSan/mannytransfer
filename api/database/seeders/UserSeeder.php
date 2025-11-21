<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class UserSeeder extends Seeder
{
    public function run(): void
    {
        $adminTotpSecret = 'JBSWY3DPEHPK3PXP';
        $adminBackupCodesPlain = [
            'ADMIN-1A2B',
            'ADMIN-3C4D',
            'ADMIN-5E6F',
            'ADMIN-7G8H',
            'ADMIN-9J0K',
            'ADMIN-L1M2',
            'ADMIN-N3P4',
            'ADMIN-Q5R6',
        ];

        $admin = User::query()->updateOrCreate(
            ['email' => 'admin@mannytransfer.test'],
            [
                'name' => 'Manny Admin',
                'password' => Hash::make('ChangeMeNow!23'),
                'role' => 'admin',
                'kyc_status' => 'approved',
                'email_verified_at' => now(),
                'totp_secret' => $adminTotpSecret,
                'totp_backup_codes' => array_map(fn ($code) => Hash::make($code), $adminBackupCodesPlain),
                'security_metadata' => ['seeded' => true, 'totp_seeded' => true],
            ]
        );

        User::query()->updateOrCreate(
            ['email' => 'student@mannytransfer.test'],
            [
                'name' => 'Student Trader',
                'password' => Hash::make('LearnSafe123!'),
                'role' => 'user',
                'kyc_status' => 'pending',
                'email_verified_at' => now(),
                'security_metadata' => ['seeded' => true],
            ]
        );

        if ($admin->remember_token === null) {
            $admin->forceFill(['remember_token' => Str::random(60)])->save();
        }

        Log::info('Seeded admin account with pre-configured TOTP.', [
            'email' => 'admin@mannytransfer.test',
            'password' => 'ChangeMeNow!23',
            'totp_secret' => $adminTotpSecret,
            'backup_codes' => $adminBackupCodesPlain,
        ]);
    }
}
