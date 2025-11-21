<?php

namespace Database\Seeders;

use App\Models\Asset;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Database\Seeder;

class WalletSeeder extends Seeder
{
    public function run(): void
    {
        $assets = Asset::query()->get();
        $users = User::query()->get();

        foreach ($users as $user) {
            foreach ($assets as $asset) {
                $available = $asset->symbol === 'BTC' ? '0.50000000' : '10000.00000000';
                $locked = $asset->symbol === 'BTC' ? '0.10000000' : '1000.00000000';

                Wallet::query()->updateOrCreate(
                    [
                        'user_id' => $user->id,
                        'asset_id' => $asset->id,
                    ],
                    [
                        'balance_available' => $available,
                        'balance_locked' => $locked,
                        'is_primary' => $asset->symbol === 'USDT',
                    ]
                );
            }
        }
    }
}
