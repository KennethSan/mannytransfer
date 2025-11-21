<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Trade;
use App\Services\MarketPriceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use InvalidArgumentException;

class MarketController extends Controller
{
    private const PUBLIC_MARKETS = ['BTC/USDT', 'ETH/USDT'];

    public function __construct(private readonly MarketPriceService $marketPriceService)
    {
    }

    /**
     * Get a public snapshot of supported markets for the landing page.
     */
    public function publicSummary(Request $request): JsonResponse
    {
        $requested = $request->input('markets');
        if (is_array($requested)) {
            $markets = $requested;
        } elseif (is_string($requested)) {
            $markets = explode(',', $requested);
        } else {
            $markets = [];
        }

        $markets = collect($markets)
            ->map(static fn ($market) => strtoupper(trim((string) $market)))
            ->filter(static fn ($market) => $market !== '')
            ->filter(static fn ($market) => in_array($market, self::PUBLIC_MARKETS, true))
            ->unique()
            ->values()
            ->all();

        if (empty($markets)) {
            $markets = self::PUBLIC_MARKETS;
        }

        $payload = array_map(function (string $market) {
            $ticker = $this->buildTicker($market);
            $trades = $this->buildRecentTrades($market, 40);
            $orderBook = Cache::remember("orderbook:{$market}:5", 1, function () use ($market) {
                return $this->buildOrderBook($market, 5);
            });

            return [
                'market' => $market,
                'ticker' => $ticker,
                'orderbook' => [
                    'best_bid' => $orderBook['bids'][0]['price'] ?? null,
                    'best_ask' => $orderBook['asks'][0]['price'] ?? null,
                    'spread' => $orderBook['spread'],
                ],
                'trades' => $trades,
            ];
        }, $markets);

        return response()->json([
            'markets' => $payload,
            'generated_at' => now()->toIso8601String(),
        ]);
    }

    /**
     * Get historical price series for a public market chart.
     */
    public function publicHistory(Request $request): JsonResponse
    {
        $market = strtoupper($request->input('market', 'BTC/USDT'));
        $range = strtolower($request->input('range', '5y'));

        if (!in_array($market, self::PUBLIC_MARKETS, true)) {
            return response()->json([
                'message' => 'Unsupported market.',
            ], 422);
        }

        try {
            $series = $this->marketPriceService->getHistoricalSeries($market, $range);
        } catch (InvalidArgumentException $exception) {
            return response()->json([
                'message' => $exception->getMessage(),
            ], 422);
        }

        return response()->json([
            'market' => $market,
            'range' => $range,
            'series' => $series,
            'generated_at' => now()->toIso8601String(),
        ]);
    }

    /**
     * Get order book for a market
     */
    public function orderbook(Request $request): JsonResponse
    {
        $market = $request->input('market', 'BTC/USDT');
        $limit = min((int) $request->input('limit', 20), 100);

        // Cache the order book for 1 second to reduce DB load
        $cacheKey = "orderbook:{$market}:{$limit}";
        $data = Cache::remember($cacheKey, 1, fn () => $this->buildOrderBook($market, $limit));

        return response()->json($data);
    }

    /**
     * Get recent trades for a market
     */
    public function trades(Request $request): JsonResponse
    {
        $market = $request->input('market', 'BTC/USDT');
        $limit = min((int) $request->input('limit', 50), 200);

        $trades = $this->buildRecentTrades($market, $limit);

        return response()->json([
            'market' => $market,
            'trades' => $trades,
            'reference_price' => $this->marketPriceService->getPrice($market),
            'reference_updated_at' => $this->marketPriceService->getUpdatedAt($market),
        ]);
    }

    /**
     * Get market ticker (24h stats)
     */
    public function ticker(Request $request): JsonResponse
    {
        $market = $request->input('market', 'BTC/USDT');

        $data = $this->buildTicker($market);

        return response()->json($data);
    }

    /**
     * Get list of available markets
     */
    public function markets(): JsonResponse
    {
        // For now, return static list. In production, query distinct markets from orders/trades
        $markets = [
            [
                'symbol' => 'BTC/USDT',
                'base' => 'BTC',
                'quote' => 'USDT',
                'active' => true,
            ],
            [
                'symbol' => 'ETH/USDT',
                'base' => 'ETH',
                'quote' => 'USDT',
                'active' => true,
            ],
            [
                'symbol' => 'BTC/ETH',
                'base' => 'BTC',
                'quote' => 'ETH',
                'active' => false,
            ],
        ];

        return response()->json(['markets' => $markets]);
    }

    private function buildOrderBook(string $market, int $limit): array
    {
        $limit = max($limit, 1);

        $bids = Order::where('market', $market)
            ->where('side', 'buy')
            ->where('status', 'open')
            ->orderBy('price', 'desc')
            ->orderBy('created_at', 'asc')
            ->limit($limit)
            ->get(['price', 'quantity', 'quantity_filled'])
            ->map(function ($order) {
                $remaining = bcsub($order->quantity, $order->quantity_filled, 8);
                return [
                    'price' => $order->price,
                    'quantity' => $remaining,
                    'total' => bcmul($order->price, $remaining, 8),
                ];
            })
            ->values()
            ->all();

        $asks = Order::where('market', $market)
            ->where('side', 'sell')
            ->where('status', 'open')
            ->orderBy('price', 'asc')
            ->orderBy('created_at', 'asc')
            ->limit($limit)
            ->get(['price', 'quantity', 'quantity_filled'])
            ->map(function ($order) {
                $remaining = bcsub($order->quantity, $order->quantity_filled, 8);
                return [
                    'price' => $order->price,
                    'quantity' => $remaining,
                    'total' => bcmul($order->price, $remaining, 8),
                ];
            })
            ->values()
            ->all();

        $bestBid = $bids[0]['price'] ?? '0';
        $bestAsk = $asks[0]['price'] ?? '0';
        $spread = bccomp($bestBid, '0', 8) > 0 && bccomp($bestAsk, '0', 8) > 0
            ? bcsub($bestAsk, $bestBid, 8)
            : null;

        $referencePrice = $this->marketPriceService->getPrice($market);

        return [
            'market' => $market,
            'bids' => $bids,
            'asks' => $asks,
            'spread' => $spread,
            'timestamp' => now()->toIso8601String(),
            'reference_price' => $referencePrice,
            'reference_updated_at' => $referencePrice ? $this->marketPriceService->getUpdatedAt($market) : null,
        ];
    }

    private function buildRecentTrades(string $market, int $limit): array
    {
        $limit = max($limit, 1);

        return Trade::where('market', $market)
            ->orderBy('created_at', 'desc')
            ->limit($limit)
            ->get(['id', 'price', 'quantity', 'quote_quantity', 'taker_side', 'created_at'])
            ->map(static function ($trade) {
                return [
                    'id' => $trade->id,
                    'price' => $trade->price,
                    'quantity' => $trade->quantity,
                    'quote_quantity' => $trade->quote_quantity,
                    'side' => $trade->taker_side,
                    'time' => $trade->created_at->toIso8601String(),
                ];
            })
            ->values()
            ->all();
    }

    private function buildTicker(string $market): array
    {
        $cacheKey = "ticker:{$market}";

        return Cache::remember($cacheKey, 10, function () use ($market) {
            $last24h = now()->subDay();

            $trades = Trade::where('market', $market)
                ->where('created_at', '>=', $last24h)
                ->get(['price', 'quantity', 'created_at']);

            $referencePrice = $this->marketPriceService->getPrice($market);
            $referenceUpdatedAt = $this->marketPriceService->getUpdatedAt($market);

            $threshold = (float) config('market.ticker_reference_threshold', 0.25);
            $normalisePrice = static function (?string $reported, ?string $reference) use ($threshold): ?string {
                if ($reported === null) {
                    return $reference;
                }

                if ($reference === null) {
                    return $reported;
                }

                $reportedFloat = (float) $reported;
                $referenceFloat = (float) $reference;

                if ($reportedFloat <= 0.0 || $referenceFloat <= 0.0) {
                    return $reported;
                }

                $deviation = abs($reportedFloat - $referenceFloat) / $referenceFloat;

                if ($deviation > $threshold) {
                    return $reference;
                }

                return $reported;
            };

            if ($trades->isEmpty()) {
                return [
                    'market' => $market,
                    'last_price' => $referencePrice,
                    'change_24h' => null,
                    'high_24h' => null,
                    'low_24h' => null,
                    'volume_24h' => '0',
                    'trades_24h' => 0,
                    'reference_price' => $referencePrice,
                    'reference_updated_at' => $referenceUpdatedAt,
                ];
            }

            $lastTradePrice = $trades->first()->price;
            $firstPrice = $trades->last()->price;
            $change = bccomp($firstPrice, '0', 8) > 0
                ? bcdiv(bcsub($lastTradePrice, $firstPrice, 8), $firstPrice, 4)
                : null;

            $prices = $trades->pluck('price');
            $high = $prices->max();
            $low = $prices->min();

            $volume = $trades->reduce(static function ($carry, $trade) {
                return bcadd($carry, $trade->quantity, 8);
            }, '0');

            $lastPrice = $normalisePrice($lastTradePrice, $referencePrice);

            if ($lastPrice !== $lastTradePrice) {
                $change = null;
            }

            return [
                'market' => $market,
                'last_price' => $lastPrice,
                'change_24h' => $change,
                'high_24h' => $high,
                'low_24h' => $low,
                'volume_24h' => $volume,
                'trades_24h' => $trades->count(),
                'reference_price' => $referencePrice,
                'reference_updated_at' => $referenceUpdatedAt,
            ];
        });
    }
}
