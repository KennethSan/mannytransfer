<?php

namespace App\Jobs;

use App\Models\Asset;
use App\Models\AuditLog;
use App\Models\Order;
use App\Models\Trade;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class MatchOrderJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function __construct(
        public int $orderId,
    ) {}

    public function handle(): void
    {
        DB::transaction(function () {
            $order = Order::with('user')->lockForUpdate()->find($this->orderId);

            if (! $order || $order->status !== 'open') {
                return;
            }

            [$baseSymbol, $quoteSymbol] = explode('/', $order->market);
            $baseAsset = Asset::where('symbol', $baseSymbol)->lockForUpdate()->firstOrFail();
            $quoteAsset = Asset::where('symbol', $quoteSymbol)->lockForUpdate()->firstOrFail();

            $takerWalletBase = $order->user->wallets()->where('asset_id', $baseAsset->id)->lockForUpdate()->first();
            $takerWalletQuote = $order->user->wallets()->where('asset_id', $quoteAsset->id)->lockForUpdate()->first();

            if (! $takerWalletBase || ! $takerWalletQuote) {
                Log::warning("MatchOrderJob: user {$order->user_id} missing wallets for {$order->market}");
                return;
            }

            // For a market order or limit order, find matching orders on the opposite side
            if ($order->side === 'buy') {
                // Buy order: match against sell orders (asks) with price <= our limit (or any price for market)
                $oppositeQuery = Order::where('market', $order->market)
                    ->where('side', 'sell')
                    ->where('status', 'open')
                    ->where('user_id', '!=', $order->user_id)
                    ->orderBy('price', 'asc')
                    ->orderBy('created_at', 'asc');

                if ($order->type === 'limit' && $order->price !== null) {
                    $oppositeQuery->where('price', '<=', $order->price);
                }
            } else {
                // Sell order: match against buy orders (bids) with price >= our limit
                $oppositeQuery = Order::where('market', $order->market)
                    ->where('side', 'buy')
                    ->where('status', 'open')
                    ->where('user_id', '!=', $order->user_id)
                    ->orderBy('price', 'desc')
                    ->orderBy('created_at', 'asc');

                if ($order->type === 'limit' && $order->price !== null) {
                    $oppositeQuery->where('price', '>=', $order->price);
                }
            }

            $oppositeOrders = $oppositeQuery->lockForUpdate()->get();

            $remainingQty = bcsub($order->quantity, $order->quantity_filled, 8);

            foreach ($oppositeOrders as $makerOrder) {
                if (bccomp($remainingQty, '0', 8) <= 0) {
                    break;
                }

                $makerRemainingQty = bcsub($makerOrder->quantity, $makerOrder->quantity_filled, 8);
                if (bccomp($makerRemainingQty, '0', 8) <= 0) {
                    continue;
                }

                // Trade at maker's price (price-time priority)
                $tradePrice = $makerOrder->price;
                $tradeQty = bccomp($remainingQty, $makerRemainingQty, 8) < 0 ? $remainingQty : $makerRemainingQty;
                $tradeQuoteQty = bcmul($tradeQty, $tradePrice, 8);

                // Lock maker's wallets
                $makerWalletBase = $makerOrder->user->wallets()->where('asset_id', $baseAsset->id)->lockForUpdate()->first();
                $makerWalletQuote = $makerOrder->user->wallets()->where('asset_id', $quoteAsset->id)->lockForUpdate()->first();

                if (! $makerWalletBase || ! $makerWalletQuote) {
                    Log::warning("MatchOrderJob: maker {$makerOrder->user_id} missing wallets");
                    continue;
                }

                // Execute the trade
                if ($order->side === 'buy') {
                    // Taker is buying base, paying quote
                    // Maker is selling base, receiving quote

                    // Release maker's locked base
                    $makerWalletBase->balance_locked = bcsub($makerWalletBase->balance_locked, $tradeQty, 8);
                    $makerWalletBase->save();

                    // Credit maker with quote
                    $makerWalletQuote->balance_available = bcadd($makerWalletQuote->balance_available, $tradeQuoteQty, 8);
                    $makerWalletQuote->save();

                    // Deduct taker's locked quote
                    $takerWalletQuote->balance_locked = bcsub($takerWalletQuote->balance_locked, $tradeQuoteQty, 8);
                    $takerWalletQuote->save();

                    // Credit taker with base
                    $takerWalletBase->balance_available = bcadd($takerWalletBase->balance_available, $tradeQty, 8);
                    $takerWalletBase->save();
                } else {
                    // Taker is selling base, receiving quote
                    // Maker is buying base, paying quote

                    // Release maker's locked quote
                    $makerWalletQuote->balance_locked = bcsub($makerWalletQuote->balance_locked, $tradeQuoteQty, 8);
                    $makerWalletQuote->save();

                    // Credit maker with base
                    $makerWalletBase->balance_available = bcadd($makerWalletBase->balance_available, $tradeQty, 8);
                    $makerWalletBase->save();

                    // Deduct taker's locked base
                    $takerWalletBase->balance_locked = bcsub($takerWalletBase->balance_locked, $tradeQty, 8);
                    $takerWalletBase->save();

                    // Credit taker with quote
                    $takerWalletQuote->balance_available = bcadd($takerWalletQuote->balance_available, $tradeQuoteQty, 8);
                    $takerWalletQuote->save();
                }

                // Update order fill quantities
                $order->quantity_filled = bcadd($order->quantity_filled, $tradeQty, 8);
                $order->quote_quantity_filled = bcadd($order->quote_quantity_filled, $tradeQuoteQty, 8);

                $makerOrder->quantity_filled = bcadd($makerOrder->quantity_filled, $tradeQty, 8);
                $makerOrder->quote_quantity_filled = bcadd($makerOrder->quote_quantity_filled, $tradeQuoteQty, 8);

                // Mark orders as filled or partially filled
                if (bccomp($order->quantity_filled, $order->quantity, 8) >= 0) {
                    $order->status = 'filled';
                } elseif (bccomp($order->quantity_filled, '0', 8) > 0) {
                    $order->status = 'partially_filled';
                }

                if (bccomp($makerOrder->quantity_filled, $makerOrder->quantity, 8) >= 0) {
                    $makerOrder->status = 'filled';
                } elseif (bccomp($makerOrder->quantity_filled, '0', 8) > 0) {
                    $makerOrder->status = 'partially_filled';
                }

                $order->save();
                $makerOrder->save();

                // Create trade record
                Trade::create([
                    'market' => $order->market,
                    'buy_order_id' => $order->side === 'buy' ? $order->id : $makerOrder->id,
                    'sell_order_id' => $order->side === 'sell' ? $order->id : $makerOrder->id,
                    'taker_user_id' => $order->user_id,
                    'maker_user_id' => $makerOrder->user_id,
                    'price' => $tradePrice,
                    'quantity' => $tradeQty,
                    'quote_quantity' => $tradeQuoteQty,
                    'taker_side' => $order->side,
                ]);

                // Audit logs for both parties
                AuditLog::create([
                    'actor_user_id' => $order->user_id,
                    'action' => 'trade.executed',
                    'target_type' => 'Order',
                    'target_id' => $order->id,
                    'metadata' => [
                        'market' => $order->market,
                        'side' => $order->side,
                        'price' => $tradePrice,
                        'quantity' => $tradeQty,
                        'role' => 'taker',
                    ],
                ]);

                AuditLog::create([
                    'actor_user_id' => $makerOrder->user_id,
                    'action' => 'trade.executed',
                    'target_type' => 'Order',
                    'target_id' => $makerOrder->id,
                    'metadata' => [
                        'market' => $order->market,
                        'side' => $makerOrder->side,
                        'price' => $tradePrice,
                        'quantity' => $tradeQty,
                        'role' => 'maker',
                    ],
                ]);

                $remainingQty = bcsub($remainingQty, $tradeQty, 8);
            }

            // If it's a market order and not fully filled, cancel remaining
            if ($order->type === 'market' && $order->status !== 'filled') {
                $this->cancelRemainingMarketOrder($order, $takerWalletBase, $takerWalletQuote, $baseAsset, $quoteAsset);
            }
        });
    }

    private function cancelRemainingMarketOrder(Order $order, $takerWalletBase, $takerWalletQuote, Asset $baseAsset, Asset $quoteAsset): void
    {
        $remainingQty = bcsub($order->quantity, $order->quantity_filled, 8);

        if (bccomp($remainingQty, '0', 8) <= 0) {
            return;
        }

        // Release locked funds
        if ($order->side === 'buy') {
            // Release locked quote
            $remainingQuote = bcmul($remainingQty, $order->price ?? '0', 8);
            $takerWalletQuote->balance_locked = bcsub($takerWalletQuote->balance_locked, $remainingQuote, 8);
            $takerWalletQuote->balance_available = bcadd($takerWalletQuote->balance_available, $remainingQuote, 8);
            $takerWalletQuote->save();
        } else {
            // Release locked base
            $takerWalletBase->balance_locked = bcsub($takerWalletBase->balance_locked, $remainingQty, 8);
            $takerWalletBase->balance_available = bcadd($takerWalletBase->balance_available, $remainingQty, 8);
            $takerWalletBase->save();
        }

        $order->status = bccomp($order->quantity_filled, '0', 8) > 0 ? 'partially_filled' : 'cancelled';
        $order->cancelled_at = now();
        $order->save();

        AuditLog::create([
            'actor_user_id' => $order->user_id,
            'action' => 'order.cancelled',
            'target_type' => 'Order',
            'target_id' => $order->id,
            'metadata' => [
                'reason' => 'market_order_no_liquidity',
                'filled' => $order->quantity_filled,
                'cancelled_qty' => $remainingQty,
            ],
        ]);
    }
}
