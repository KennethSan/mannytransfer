<?php

namespace Tests\Feature;

use App\Jobs\MatchOrderJob;
use App\Models\Asset;
use App\Models\Order;
use App\Models\Trade;
use App\Models\User;
use App\Models\Wallet;
use Database\Seeders\AssetSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OrderMatchingTest extends TestCase
{
    use RefreshDatabase;

    public function test_limit_orders_match_and_adjust_wallets(): void
    {
        $this->seed(AssetSeeder::class);

        $btc = Asset::where('symbol', 'BTC')->firstOrFail();
        $usdt = Asset::where('symbol', 'USDT')->firstOrFail();

        $buyer = User::factory()->create([
            'role' => 'user',
            'kyc_status' => 'approved',
        ]);

        $seller = User::factory()->create([
            'role' => 'user',
            'kyc_status' => 'approved',
        ]);

        Wallet::create([
            'user_id' => $buyer->id,
            'asset_id' => $btc->id,
            'balance_available' => '0.00000000',
            'balance_locked' => '0.00000000',
            'is_primary' => false,
        ]);

        $buyerQuoteWallet = Wallet::create([
            'user_id' => $buyer->id,
            'asset_id' => $usdt->id,
            'balance_available' => '10000.00000000',
            'balance_locked' => '0.00000000',
            'is_primary' => true,
        ]);

        $sellerBaseWallet = Wallet::create([
            'user_id' => $seller->id,
            'asset_id' => $btc->id,
            'balance_available' => '1.00000000',
            'balance_locked' => '0.00000000',
            'is_primary' => false,
        ]);

        Wallet::create([
            'user_id' => $seller->id,
            'asset_id' => $usdt->id,
            'balance_available' => '500.00000000',
            'balance_locked' => '0.00000000',
            'is_primary' => true,
        ]);

    $quantity = '0.10000000';
    $price = '20000.00000000';
        $quoteValue = bcmul($quantity, $price, 8);

        // Lock buyer quote funds
        $buyerQuoteWallet->balance_available = bcsub($buyerQuoteWallet->balance_available, $quoteValue, 8);
        $buyerQuoteWallet->balance_locked = bcadd($buyerQuoteWallet->balance_locked, $quoteValue, 8);
        $buyerQuoteWallet->save();

        // Lock seller base funds
        $sellerBaseWallet->balance_available = bcsub($sellerBaseWallet->balance_available, $quantity, 8);
        $sellerBaseWallet->balance_locked = bcadd($sellerBaseWallet->balance_locked, $quantity, 8);
        $sellerBaseWallet->save();

        $sellOrder = Order::create([
            'user_id' => $seller->id,
            'market' => 'BTC/USDT',
            'side' => 'sell',
            'type' => 'limit',
            'price' => $price,
            'quantity' => $quantity,
            'quantity_filled' => '0',
            'quote_quantity_filled' => '0',
            'status' => 'open',
        ]);

        $buyOrder = Order::create([
            'user_id' => $buyer->id,
            'market' => 'BTC/USDT',
            'side' => 'buy',
            'type' => 'limit',
            'price' => $price,
            'quantity' => $quantity,
            'quantity_filled' => '0',
            'quote_quantity_filled' => '0',
            'status' => 'open',
        ]);

        (new MatchOrderJob($buyOrder->id))->handle();

        $buyOrder->refresh();
        $sellOrder->refresh();
        $buyerQuoteWallet->refresh();
        $buyerBaseWallet = $buyer->wallets()->where('asset_id', $btc->id)->firstOrFail();
        $sellerBaseWallet->refresh();
        $sellerQuoteWallet = $seller->wallets()->where('asset_id', $usdt->id)->firstOrFail();

        $this->assertEquals('filled', $buyOrder->status);
        $this->assertEquals('filled', $sellOrder->status);
        $this->assertEquals($quantity, $buyOrder->quantity_filled);
        $this->assertEquals($quantity, $sellOrder->quantity_filled);

        $this->assertEquals('8000.00000000', $buyerQuoteWallet->balance_available);
        $this->assertEquals('0.00000000', $buyerQuoteWallet->balance_locked);
        $this->assertEquals($quantity, $buyerBaseWallet->balance_available);

        $this->assertEquals('0.90000000', $sellerBaseWallet->balance_available);
        $this->assertEquals('0.00000000', $sellerBaseWallet->balance_locked);
        $this->assertEquals('2500.00000000', $sellerQuoteWallet->balance_available);

        $this->assertDatabaseCount('trades', 1);
        $trade = Trade::first();
        $this->assertSame('BTC/USDT', $trade->market);
        $this->assertSame($price, $trade->price);
        $this->assertSame($quantity, $trade->quantity);
        $this->assertSame($quoteValue, $trade->quote_quantity);
    }
}
