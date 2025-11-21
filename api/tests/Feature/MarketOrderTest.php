<?php

namespace Tests\Feature;

use App\Models\Asset;
use App\Models\Order;
use App\Models\User;
use App\Models\Wallet;
use App\Jobs\MatchOrderJob;
use App\Services\MarketPriceService;
use Database\Seeders\AssetSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class MarketOrderTest extends TestCase
{
    use RefreshDatabase;

    public function test_market_buy_order_uses_live_price(): void
    {
        $this->seed(AssetSeeder::class);

    Queue::fake();

    $service = $this->app->make(MarketPriceService::class);
        $service->seedPrice('BTC/USDT', '20000');

        $btc = Asset::where('symbol', 'BTC')->firstOrFail();
        $usdt = Asset::where('symbol', 'USDT')->firstOrFail();

        $user = User::factory()->create([
            'role' => 'user',
            'kyc_status' => 'approved',
        ]);

        Wallet::create([
            'user_id' => $user->id,
            'asset_id' => $btc->id,
            'balance_available' => '0.00000000',
            'balance_locked' => '0.00000000',
            'is_primary' => false,
        ]);

        $quoteWallet = Wallet::create([
            'user_id' => $user->id,
            'asset_id' => $usdt->id,
            'balance_available' => '10000.00000000',
            'balance_locked' => '0.00000000',
            'is_primary' => true,
        ]);

        $payload = [
            'market' => 'BTC/USDT',
            'side' => 'buy',
            'type' => 'market',
            'quantity' => 0.1,
        ];

        $response = $this->actingAs($user)->postJson('/api/orders', $payload);
        $response->assertCreated();

        $order = Order::firstOrFail();
        $this->assertSame('market', $order->type);
        $this->assertSame('20100.00000000', $order->price);
        $this->assertSame('open', $order->status);

        $quoteWallet->refresh();
    $this->assertSame('7990.00000000', $quoteWallet->balance_available);
    $this->assertSame('2010.00000000', $quoteWallet->balance_locked);

        Queue::assertPushed(MatchOrderJob::class, function (MatchOrderJob $job) use ($order): bool {
            return $job->orderId === $order->id;
        });
    }

    public function test_market_order_returns_error_when_price_missing(): void
    {
        $this->seed(AssetSeeder::class);

        $btc = Asset::where('symbol', 'BTC')->firstOrFail();
        $usdt = Asset::where('symbol', 'USDT')->firstOrFail();

        $user = User::factory()->create([
            'role' => 'user',
            'kyc_status' => 'approved',
        ]);

        Wallet::create([
            'user_id' => $user->id,
            'asset_id' => $btc->id,
            'balance_available' => '1.00000000',
            'balance_locked' => '0.00000000',
            'is_primary' => false,
        ]);

        Wallet::create([
            'user_id' => $user->id,
            'asset_id' => $usdt->id,
            'balance_available' => '5000.00000000',
            'balance_locked' => '0.00000000',
            'is_primary' => true,
        ]);

        Queue::fake();

        $response = $this->actingAs($user)->postJson('/api/orders', [
            'market' => 'BTC/USDT',
            'side' => 'sell',
            'type' => 'market',
            'quantity' => 0.2,
        ]);

        $response->assertStatus(422)->assertJsonValidationErrors(['market']);
    }
}
