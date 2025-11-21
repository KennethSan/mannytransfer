<?php

namespace Database\Seeders;

use App\Models\Asset;
use Illuminate\Database\Seeder;

class AssetSeeder extends Seeder
{
    public function run(): void
    {
        $assets = [
            [
                'symbol' => 'BTC',
                'name' => 'Bitcoin',
                'precision' => 8,
                'withdrawal_fee' => '0.00050000',
                'is_tradable' => true,
                'is_withdrawable' => true,
            ],
            [
                'symbol' => 'ETH',
                'name' => 'Ethereum',
                'precision' => 8,
                'withdrawal_fee' => '0.01000000',
                'is_tradable' => true,
                'is_withdrawable' => true,
            ],
            [
                'symbol' => 'USDT',
                'name' => 'Tether USD',
                'precision' => 2,
                'withdrawal_fee' => '1.50',
                'is_tradable' => true,
                'is_withdrawable' => true,
            ],
        ];

        foreach ($assets as $asset) {
            Asset::query()->updateOrCreate(
                ['symbol' => $asset['symbol']],
                $asset
            );
        }
    }
}
