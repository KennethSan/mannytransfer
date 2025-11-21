<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Orders\StoreOrderRequest;
use App\Jobs\MatchOrderJob;
use App\Models\Asset;
use App\Models\AuditLog;
use App\Models\Order;
use App\Services\MarketPriceService;
use App\Support\SystemSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OrderControllerV2 extends Controller
{
    public function __construct(private readonly MarketPriceService $marketPriceService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $orders = $request->user()
            ->orders()
            ->with(['buyTrades', 'sellTrades'])
            ->latest()
            ->paginate(15);

        return response()->json($orders);
    }

    public function store(StoreOrderRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = $request->user();

        if (SystemSettings::bool('trading_paused', false)) {
            abort(423, 'Trading is temporarily paused by your instructor.');
        }

        [$baseSymbol, $quoteSymbol] = explode('/', $data['market']);

        $price = isset($data['price']) ? bcadd((string) $data['price'], '0', 8) : null;

        if ($data['type'] === 'market') {
            $marketPrice = $this->marketPriceService->getPrice($data['market']);

            if (! $marketPrice) {
                throw ValidationException::withMessages([
                    'market' => 'Market price is currently unavailable. Try again shortly or place a limit order.',
                ]);
            }

            $price = $marketPrice;

            if ($data['side'] === 'buy') {
                // Add a small buffer so buys lock enough quote currency for slippage
                $price = bcmul($price, '1.005', 8);
            }
        }

        $order = DB::transaction(function () use ($data, $user, $baseSymbol, $quoteSymbol, $request, $price) {
            $baseAsset = Asset::where('symbol', $baseSymbol)->lockForUpdate()->firstOrFail();
            $quoteAsset = Asset::where('symbol', $quoteSymbol)->lockForUpdate()->firstOrFail();

            $quantity = bcadd((string) $data['quantity'], '0', 8);

            if (! $price) {
                throw ValidationException::withMessages([
                    'price' => 'A reference price could not be determined for this order.',
                ]);
            }

            $quoteAmount = bcmul($quantity, $price, 8);

            $userBaseWallet = $user->wallets()->where('asset_id', $baseAsset->id)->lockForUpdate()->firstOrFail();
            $userQuoteWallet = $user->wallets()->where('asset_id', $quoteAsset->id)->lockForUpdate()->firstOrFail();

            // Lock the required funds
            if ($data['side'] === 'buy') {
                $available = (string) $userQuoteWallet->balance_available;
                if (bccomp($available, $quoteAmount, 8) < 0) {
                    throw ValidationException::withMessages([
                        'quantity' => 'Insufficient quote balance to place this order.',
                    ]);
                }

                $userQuoteWallet->balance_available = bcsub($userQuoteWallet->balance_available, $quoteAmount, 8);
                $userQuoteWallet->balance_locked = bcadd($userQuoteWallet->balance_locked, $quoteAmount, 8);
                $userQuoteWallet->save();
            } else {
                $available = (string) $userBaseWallet->balance_available;
                if (bccomp($available, $quantity, 8) < 0) {
                    throw ValidationException::withMessages([
                        'quantity' => 'Insufficient base balance to place this order.',
                    ]);
                }

                $userBaseWallet->balance_available = bcsub($userBaseWallet->balance_available, $quantity, 8);
                $userBaseWallet->balance_locked = bcadd($userBaseWallet->balance_locked, $quantity, 8);
                $userBaseWallet->save();
            }

            // Create the order
            $order = Order::create([
                'user_id' => $user->id,
                'market' => $data['market'],
                'side' => $data['side'],
                'type' => $data['type'],
                'price' => $price,
                'quantity' => $quantity,
                'quantity_filled' => '0',
                'quote_quantity_filled' => '0',
                'status' => 'open',
                'post_only' => $data['post_only'] ?? false,
                'trigger_price' => $data['trigger_price'] ?? null,
                'expires_at' => $data['expires_at'] ?? null,
            ]);

            AuditLog::create([
                'actor_user_id' => $user->id,
                'action' => 'order.placed',
                'target_type' => 'Order',
                'target_id' => $order->id,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'metadata' => [
                    'market' => $data['market'],
                    'side' => $data['side'],
                    'type' => $data['type'],
                    'price' => $price,
                    'quantity' => $quantity,
                ],
            ]);

            return $order;
        });

        // Dispatch matching job
        MatchOrderJob::dispatch($order->id);

        return response()->json($order->fresh(), 201);
    }

    public function destroy(Request $request, Order $order): JsonResponse
    {
        if ($order->user_id !== $request->user()->id) {
            abort(403, 'You can only cancel your own orders.');
        }

        if (! in_array($order->status, ['open', 'partially_filled'])) {
            abort(422, 'Only open or partially filled orders can be cancelled.');
        }

        DB::transaction(function () use ($order, $request) {
            $order->lockForUpdate()->find($order->id);

            [$baseSymbol, $quoteSymbol] = explode('/', $order->market);
            $baseAsset = Asset::where('symbol', $baseSymbol)->lockForUpdate()->firstOrFail();
            $quoteAsset = Asset::where('symbol', $quoteSymbol)->lockForUpdate()->firstOrFail();

            $remainingQty = bcsub($order->quantity, $order->quantity_filled, 8);

            if ($order->side === 'buy') {
                $remainingQuote = bcmul($remainingQty, $order->price ?? '0', 8);
                $wallet = $order->user->wallets()->where('asset_id', $quoteAsset->id)->lockForUpdate()->firstOrFail();
                $wallet->balance_locked = bcsub($wallet->balance_locked, $remainingQuote, 8);
                $wallet->balance_available = bcadd($wallet->balance_available, $remainingQuote, 8);
                $wallet->save();
            } else {
                $wallet = $order->user->wallets()->where('asset_id', $baseAsset->id)->lockForUpdate()->firstOrFail();
                $wallet->balance_locked = bcsub($wallet->balance_locked, $remainingQty, 8);
                $wallet->balance_available = bcadd($wallet->balance_available, $remainingQty, 8);
                $wallet->save();
            }

            $order->status = 'cancelled';
            $order->cancelled_at = now();
            $order->save();

            AuditLog::create([
                'actor_user_id' => $order->user_id,
                'action' => 'order.cancelled',
                'target_type' => 'Order',
                'target_id' => $order->id,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);
        });

        return response()->json(['message' => 'Order cancelled successfully.']);
    }

    public function open(Request $request): JsonResponse
    {
        $orders = $request->user()
            ->orders()
            ->whereIn('status', ['open', 'partially_filled'])
            ->with(['buyTrades', 'sellTrades'])
            ->latest()
            ->get();

        return response()->json($orders);
    }

    public function history(Request $request): JsonResponse
    {
        $orders = $request->user()
            ->orders()
            ->whereIn('status', ['filled', 'cancelled', 'expired'])
            ->with(['buyTrades', 'sellTrades'])
            ->latest()
            ->paginate(20);

        return response()->json($orders);
    }
}
