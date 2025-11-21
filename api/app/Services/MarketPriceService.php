<?php

namespace App\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use InvalidArgumentException;
use Throwable;

class MarketPriceService
{
    private const CACHE_PREFIX = 'market:price:';
    private const HISTORY_CACHE_PREFIX = 'market:history:';

    /**
     * Retrieve the cached price for a market as a string with 8 decimal places.
     */
    public function getPrice(string $market): ?string
    {
        $cached = $this->resolveCachedMarketData($market);

        return $cached['price'] ?? null;
    }

    /**
     * Retrieve the cached timestamp for the last update of a market price.
     */
    public function getUpdatedAt(string $market): ?string
    {
        $cached = $this->resolveCachedMarketData($market);

        return $cached['updated_at'] ?? null;
    }

    /**
     * Refresh cached prices for all configured markets.
     *
     * @return array<string, array{price: string, updated_at: string}>
     */
    public function refreshAll(): array
    {
        $markets = config('market.markets', []);

        if (empty($markets)) {
            return [];
        }

        if (config('market.force_fallback', false)) {
            return $this->seedFallbackResults($markets);
        }

        $minInterval = max((int) config('market.min_refresh_interval_seconds', 60), 1);
        $lastRefreshKey = 'market:prices:last_refresh';
        $now = Carbon::now();
        $lastRefreshAt = null;

        if ($lastRefreshRaw = Cache::get($lastRefreshKey)) {
            try {
                $lastRefreshAt = Carbon::parse($lastRefreshRaw);
            } catch (Throwable $exception) {
                Log::debug('MarketPriceService: unable to parse last refresh timestamp', [
                    'value' => $lastRefreshRaw,
                    'error' => $exception->getMessage(),
                ]);
            }
        }

        if ($lastRefreshAt && $lastRefreshAt->addSeconds($minInterval)->isFuture()) {
            return $this->collectCachedResults($markets);
        }

        // Build unique CoinGecko IDs for batch request
        $coinGeckoIds = collect($markets)
            ->flatMap(fn ($entry) => [$entry['base_coingecko_id'], $entry['quote_coingecko_id']])
            ->filter()
            ->unique()
            ->values()
            ->all();

        $response = Http::timeout(5)
            ->retry(2, 100)
            ->get('https://api.coingecko.com/api/v3/simple/price', [
                'ids' => implode(',', $coinGeckoIds),
                'vs_currencies' => 'usd',
            ]);

        if ($response->failed()) {
            $status = $response->status();

            Log::warning('MarketPriceService: failed to fetch prices', [
                'status' => $status,
            ]);

            $backoffSeconds = max($minInterval, $status === 429 ? $minInterval * 2 : $minInterval);
            Cache::put($lastRefreshKey, $now->toIso8601String(), now()->addSeconds($backoffSeconds));

            $cachedResults = $this->collectCachedResults($markets);

            if (!empty($cachedResults)) {
                return $cachedResults;
            }

            return [];
        }

        $payload = $response->json();
        $ttl = now()->addSeconds((int) config('market.cache_ttl_seconds', 30));
        $results = [];

        foreach ($markets as $market => $entry) {
            $price = $this->computePrice($payload, $entry['base_coingecko_id'], $entry['quote_coingecko_id']);

            if ($price === null) {
                continue;
            }

            $formatted = number_format((float) $price, 8, '.', '');

            Cache::put($this->cacheKey($market), [
                'price' => $formatted,
                'updated_at' => $now->toIso8601String(),
            ], $ttl);

            $results[$market] = [
                'price' => $formatted,
                'updated_at' => $now->toIso8601String(),
            ];
        }

        Cache::put($lastRefreshKey, $now->toIso8601String(), now()->addSeconds($minInterval));

        return $results;
    }

    /**
     * Seed cache entries using fallback prices for each market.
     *
     * @param array<string, array<string, mixed>> $markets
     * @return array<string, array{price: string, updated_at: string}>
     */
    private function seedFallbackResults(array $markets): array
    {
        $now = Carbon::now();
        $ttl = now()->addSeconds((int) config('market.cache_ttl_seconds', 30));
        $results = [];

        foreach ($markets as $market => $entry) {
            if (!isset($entry['fallback_price'])) {
                continue;
            }

            $formatted = number_format((float) $entry['fallback_price'], 8, '.', '');

            Cache::put($this->cacheKey($market), [
                'price' => $formatted,
                'updated_at' => $now->toIso8601String(),
            ], $ttl);

            $results[$market] = [
                'price' => $formatted,
                'updated_at' => $now->toIso8601String(),
            ];
        }

        return $results;
    }

    /**
     * @param array<string, array<string, mixed>> $markets
     * @return array<string, array{price: string, updated_at: string}>
     */
    private function collectCachedResults(array $markets): array
    {
        $results = [];

        foreach (array_keys($markets) as $market) {
            $cached = Cache::get($this->cacheKey($market));

            if (is_array($cached) && isset($cached['price'], $cached['updated_at'])) {
                $results[$market] = $cached;
            }
        }

        return $results;
    }

    /**
     * Manually seed a price (useful for testing).
     */
    public function seedPrice(string $market, string $price, ?string $timestamp = null): void
    {
        $formatted = number_format((float) $price, 8, '.', '');

        Cache::put($this->cacheKey($market), [
            'price' => $formatted,
            'updated_at' => $timestamp ?? now()->toIso8601String(),
        ], now()->addSeconds((int) config('market.cache_ttl_seconds', 30)));
    }

    /**
     * Retrieve historical price series for a market and time range.
     *
     * @return array<int, array{time: string, price: string}>
     */
    public function getHistoricalSeries(string $market, string $range): array
    {
        $marketConfig = config("market.markets.{$market}");

        if ($marketConfig === null) {
            throw new InvalidArgumentException('Unsupported market requested.');
        }

        $rangeKey = strtolower($range);
        $rangeConfig = $this->resolveHistoryRange($rangeKey);

        $cacheKey = self::HISTORY_CACHE_PREFIX . $market . ':' . $rangeKey;

        $resolver = function () use ($market, $marketConfig, $rangeConfig, $rangeKey): array {
            return $this->buildHistoricalSeries($market, $marketConfig, $rangeConfig, $rangeKey);
        };

        try {
            return Cache::remember($cacheKey, now()->addMinutes(10), $resolver);
        } catch (Throwable $exception) {
            Log::warning('MarketPriceService: failed to cache history series', [
                'market' => $market,
                'range' => $rangeKey,
                'error' => $exception->getMessage(),
            ]);

            return $resolver();
        }
    }

    private function cacheKey(string $market): string
    {
        return self::CACHE_PREFIX . $market;
    }

    /**
     * Ensure we always have either a real price or a synthetic fallback cached for the market.
     */
    private function resolveCachedMarketData(string $market): array
    {
        $cacheKey = $this->cacheKey($market);
        $cached = Cache::get($cacheKey);

        if (is_array($cached) && isset($cached['price'])) {
            return $cached;
        }

        if (!config('market.force_fallback', false)) {
            $this->refreshAll();
            $cached = Cache::get($cacheKey);

            if (is_array($cached) && isset($cached['price'])) {
                return $cached;
            }
        }

        $fallback = $this->buildFallbackPayload($market);

        if ($fallback !== null) {
            Cache::put($cacheKey, $fallback, now()->addSeconds((int) config('market.cache_ttl_seconds', 30)));

            return $fallback;
        }

        return [];
    }

    /**
     * Build a fallback payload using the configured fallback price for a market.
     */
    private function buildFallbackPayload(string $market): ?array
    {
        $config = config("market.markets.{$market}");

        if ($config === null) {
            return null;
        }

        $fallbackPrice = $config['fallback_price'] ?? null;

        if ($fallbackPrice === null) {
            return null;
        }

        $formatted = number_format((float) $fallbackPrice, 8, '.', '');

        return [
            'price' => $formatted,
            'updated_at' => Carbon::now()->toIso8601String(),
        ];
    }

    private function computePrice(array $payload, string $baseId, string $quoteId): ?float
    {
        $base = $payload[$baseId]['usd'] ?? null;
        $quote = $payload[$quoteId]['usd'] ?? null;

        if ($base === null || $quote === null || (float) $quote === 0.0) {
            return null;
        }

        return (float) $base / (float) $quote;
    }

    /**
     * @return array{days: string, interval: string, seconds: int, points: int}
     */
    private function resolveHistoryRange(string $range): array
    {
        $mapping = [
            '1d' => ['days' => '1', 'interval' => 'hourly', 'seconds' => 86_400, 'points' => 24],
            '1w' => ['days' => '7', 'interval' => 'hourly', 'seconds' => 604_800, 'points' => 7 * 24],
            '1m' => ['days' => '30', 'interval' => 'daily', 'seconds' => 2_592_000, 'points' => 30],
            '1y' => ['days' => '365', 'interval' => 'daily', 'seconds' => 31_536_000, 'points' => 365],
            '5y' => ['days' => '1825', 'interval' => 'daily', 'seconds' => 157_680_000, 'points' => 365 * 5],
        ];

        if (!isset($mapping[$range])) {
            throw new InvalidArgumentException('Unsupported history range.');
        }

        return $mapping[$range];
    }

    private function buildHistoricalSeries(string $market, array $marketConfig, array $rangeConfig, string $rangeKey): array
    {
        $baseSeries = $this->fetchMarketChart(
            $marketConfig['base_coingecko_id'],
            $rangeConfig['days'],
            $rangeConfig['interval']
        );

        $series = [];

        if (!empty($baseSeries)) {
            $quoteSeries = null;

            if (!empty($marketConfig['quote_coingecko_id']) && $marketConfig['quote_coingecko_id'] !== $marketConfig['base_coingecko_id']) {
                $quoteSeries = $this->fetchMarketChart(
                    $marketConfig['quote_coingecko_id'],
                    $rangeConfig['days'],
                    $rangeConfig['interval']
                );
            }

            $length = $quoteSeries ? min(count($baseSeries), count($quoteSeries)) : count($baseSeries);

            for ($index = 0; $index < $length; $index++) {
                $basePoint = $baseSeries[$index] ?? null;
                $quotePoint = $quoteSeries[$index] ?? null;

                if (!is_array($basePoint) || count($basePoint) < 2) {
                    continue;
                }

                [$timestamp, $basePrice] = $basePoint;

                if (!is_numeric($timestamp) || !is_numeric($basePrice)) {
                    continue;
                }

                $price = (float) $basePrice;

                if ($quotePoint && is_array($quotePoint) && count($quotePoint) >= 2 && is_numeric($quotePoint[1]) && (float) $quotePoint[1] > 0.0) {
                    $price = (float) $basePrice / (float) $quotePoint[1];
                }

                $series[] = [
                    'time' => Carbon::createFromTimestampMs((int) round((float) $timestamp))->toIso8601String(),
                    'price' => number_format($price, 8, '.', ''),
                ];
            }
        }

        if (!count($series)) {
            return $this->generateSyntheticSeries($market, $marketConfig, $rangeConfig, $rangeKey);
        }

        return $series;
    }

    private function generateSyntheticSeries(string $market, array $marketConfig, array $rangeConfig, string $rangeKey): array
    {
        $points = max(10, $rangeConfig['points'] ?? 120);
        $durationSeconds = max(1, $rangeConfig['seconds'] ?? 86_400);

        $end = Carbon::now();
        $start = (clone $end)->subSeconds($durationSeconds);

        $priceSeed = $this->getPrice($market);
        $fallbackPrice = isset($marketConfig['fallback_price']) ? (float) $marketConfig['fallback_price'] : 1_000.0;
        $basePrice = $priceSeed ? (float) $priceSeed : $fallbackPrice;

        if ($basePrice <= 0.0) {
            $basePrice = max(1.0, $fallbackPrice);
        }

        $seed = crc32($market . ':' . $rangeKey);
        $random = function () use (&$seed): float {
            $seed = ($seed * 1664525 + 1013904223) % 0xFFFFFFFF;
            return $seed / 0xFFFFFFFF;
        };

        $series = [];
        $step = $points > 1 ? $durationSeconds / ($points - 1) : $durationSeconds;

        for ($index = 0; $index < $points; $index++) {
            $time = (clone $start)->addSeconds((int) round($step * $index));
            $progress = $points > 1 ? $index / ($points - 1) : 1.0;

            $seasonal = sin($progress * pi() * 2) * 0.06;
            $drift = ($progress - 0.5) * 0.12;
            $noise = ($random() - 0.5) * 0.04;

            $price = $basePrice * (1 + $seasonal + $drift + $noise);
            $price = max(0.0001, $price);

            $series[] = [
                'time' => $time->toIso8601String(),
                'price' => number_format($price, 8, '.', ''),
            ];
        }

        return $series;
    }

    /**
     * @return array<int, array<int, float|int>>
     */
    private function fetchMarketChart(string $coinId, string $days, string $interval): array
    {
        try {
            $response = Http::timeout(5)
                ->retry(2, 100)
                ->get("https://api.coingecko.com/api/v3/coins/{$coinId}/market_chart", [
                    'vs_currency' => 'usd',
                    'days' => $days,
                    'interval' => $interval,
                ]);

            if ($response->failed()) {
                Log::warning('MarketPriceService: failed to fetch market chart', [
                    'coin' => $coinId,
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);

                return [];
            }

            $prices = $response->json('prices');

            return is_array($prices) ? $prices : [];
        } catch (Throwable $exception) {
            Log::warning('MarketPriceService: exception fetching market chart', [
                'coin' => $coinId,
                'error' => $exception->getMessage(),
            ]);

            return [];
        }
    }
}
