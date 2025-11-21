<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Orders\StoreOrderRequest;
use App\Models\Asset;
use App\Models\AuditLog;
use App\Models\Order;
use App\Models\Trade;
use App\Models\User;
use App\Support\SystemSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OrderController extends Controller
{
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

        return DB::transaction(function () use ($data, $user, $baseSymbol, $quoteSymbol, $request) {
            $baseAsset = Asset::where('symbol', $baseSymbol)->lockForUpdate()->firstOrFail();
            $quoteAsset = Asset::where('symbol', $quoteSymbol)->lockForUpdate()->firstOrFail();

            $quantity = bcadd((string) $data['quantity'], '0', 8);
            $price = bcadd((string) $data['price'], '0', 8);
            $quoteAmount = bcmul($quantity, $price, 8);

            $userBaseWallet = $user->wallets()->where('asset_id', $baseAsset->id)->lockForUpdate()->firstOrFail();
            $userQuoteWallet = $user->wallets()->where('asset_id', $quoteAsset->id)->lockForUpdate()->firstOrFail();

            $admin = User::where('role', 'admin')->lockForUpdate()->first();
            if (! $admin) {
                throw ValidationException::withMessages([
                    'market' => 'Admin liquidity account not found.',
                ]);
            }

            $adminBaseWallet = $admin->wallets()->where('asset_id', $baseAsset->id)->lockForUpdate()->first();
            $adminQuoteWallet = $admin->wallets()->where('asset_id', $quoteAsset->id)->lockForUpdate()->first();

            if (! $adminBaseWallet || ! $adminQuoteWallet) {
                throw ValidationException::withMessages([
                    'market' => 'Admin liquidity wallets are not provisioned.',
                ]);
            }

            if ($data['side'] === 'buy') {
                $available = (string) $userQuoteWallet->balance_available;
                if (bccomp($available, $quoteAmount, 8) < 0) {
                    throw ValidationException::withMessages([
                        'quantity' => 'Insufficient quote balance to place this order.',
                    ]);
                }

                if (bccomp((string) $adminBaseWallet->balance_available, $quantity, 8) < 0) {
                    throw ValidationException::withMessages([
                        'market' => 'Not enough liquidity is available to fill this order right now.',
                    ]);
                }

                $userQuoteWallet->balance_available = bcsub($available, $quoteAmount, 8);
                $userBaseWallet->balance_available = bcadd((string) $userBaseWallet->balance_available, $quantity, 8);

                $adminBaseWallet->balance_available = bcsub((string) $adminBaseWallet->balance_available, $quantity, 8);
                $adminQuoteWallet->balance_available = bcadd((string) $adminQuoteWallet->balance_available, $quoteAmount, 8);

                $takerSide = 'buy';
                $makerSide = 'sell';
            } else {
                $available = (string) $userBaseWallet->balance_available;
                if (bccomp($available, $quantity, 8) < 0) {
                    throw ValidationException::withMessages([
                        'quantity' => 'Insufficient base balance to place this order.',
                    ]);
                }

                if (bccomp((string) $adminQuoteWallet->balance_available, $quoteAmount, 8) < 0) {
                    throw ValidationException::withMessages([
                        'market' => 'Not enough buy-side liquidity is available to fill this order right now.',
                    ]);
                }

                $userBaseWallet->balance_available = bcsub($available, $quantity, 8);
                $userQuoteWallet->balance_available = bcadd((string) $userQuoteWallet->balance_available, $quoteAmount, 8);

                $adminBaseWallet->balance_available = bcadd((string) $adminBaseWallet->balance_available, $quantity, 8);
                $adminQuoteWallet->balance_available = bcsub((string) $adminQuoteWallet->balance_available, $quoteAmount, 8);

                $takerSide = 'sell';
                $makerSide = 'buy';
            }

            $userBaseWallet->save();
            $userQuoteWallet->save();
            $adminBaseWallet->save();
            $adminQuoteWallet->save();

            $userOrder = Order::create([
                'user_id' => $user->id,
                'market' => $data['market'],
                'side' => $data['side'],
                'type' => $data['type'],
                'price' => $price,
                'quantity' => $quantity,
                'quantity_filled' => $quantity,
                'quote_quantity_filled' => $quoteAmount,
                'status' => 'filled',
                'meta' => ['engine' => 'instant-fill'],
            ]);

            $adminOrder = Order::create([
                'user_id' => $admin->id,
                'market' => $data['market'],
                'side' => $makerSide,
                'type' => 'market',
                'price' => $price,
                'quantity' => $quantity,
                'quantity_filled' => $quantity,
                'quote_quantity_filled' => $quoteAmount,
                'status' => 'filled',
                'meta' => ['counterparty' => $user->id, 'engine' => 'virtual-liquidity'],
            ]);

            Trade::create([
                'market' => $data['market'],
                'buy_order_id' => $data['side'] === 'buy' ? $userOrder->id : $adminOrder->id,
                'sell_order_id' => $data['side'] === 'sell' ? $userOrder->id : $adminOrder->id,
                'taker_user_id' => $user->id,
                'maker_user_id' => $admin->id,
                'price' => $price,
                'quantity' => $quantity,
                'quote_quantity' => $quoteAmount,
                'taker_side' => $takerSide,
                'meta' => ['matched_at' => now()->toIso8601String()],
            ]);

            AuditLog::create([
                'actor_user_id' => $user->id,
                'action' => 'order.placed',
                'target_type' => Order::class,
                'target_id' => $userOrder->id,
                'ip' => $request->ip(),
                'user_agent' => $request->userAgent(),
                'metadata' => [
                    'market' => $data['market'],
                    'side' => $data['side'],
                    'quantity' => $quantity,
                    'price' => $price,
                ],
            ]);

            return response()->json([
                'order' => $userOrder->load(['buyTrades', 'sellTrades']),
            ], 201);
        });
    }

    public function cancel(Request $request, Order $order): JsonResponse
    {
        if ($order->user_id !== $request->user()->id) {
            abort(403, 'You are not allowed to cancel this order.');
        }

        if (! in_array($order->status, ['open', 'partially_filled'], true)) {
            return response()->json([
                'message' => 'Only open or partially filled orders may be cancelled.',
            ], 422);
        }

        [$baseSymbol, $quoteSymbol] = explode('/', $order->market);
        $baseAsset = Asset::where('symbol', $baseSymbol)->first();
        $quoteAsset = Asset::where('symbol', $quoteSymbol)->first();

        if ($baseAsset && $quoteAsset) {
            DB::transaction(function () use ($order, $request, $baseAsset, $quoteAsset) {
                $user = $request->user();
                $userBaseWallet = $user->wallets()->where('asset_id', $baseAsset->id)->lockForUpdate()->first();
                $userQuoteWallet = $user->wallets()->where('asset_id', $quoteAsset->id)->lockForUpdate()->first();

                $remainingQuantity = bcsub((string) $order->quantity, (string) $order->quantity_filled, 8);
                $reservedQuote = bcmul((string) $order->quantity, (string) ($order->price ?? '0'), 8);
                $remainingQuote = bcsub($reservedQuote, (string) $order->quote_quantity_filled, 8);

                if ($order->side === 'buy' && $userQuoteWallet && bccomp($remainingQuote, '0', 8) > 0) {
                    $userQuoteWallet->balance_available = bcadd((string) $userQuoteWallet->balance_available, $remainingQuote, 8);
                    $userQuoteWallet->save();
                }

                if ($order->side === 'sell' && $userBaseWallet && bccomp($remainingQuantity, '0', 8) > 0) {
                    $userBaseWallet->balance_available = bcadd((string) $userBaseWallet->balance_available, $remainingQuantity, 8);
                    $userBaseWallet->save();
                }
            });
        }

        $order->status = 'cancelled';
        $order->cancelled_at = now();
        $order->save();

        AuditLog::create([
            'actor_user_id' => $request->user()->id,
            'action' => 'order.cancelled',
            'target_type' => Order::class,
            'target_id' => $order->id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'message' => 'Order cancelled.',
            'order' => $order,
        ]);
    }
}
