<?php

return [
    'cache_ttl_seconds' => env('MARKET_PRICE_CACHE_TTL', 30),
    'force_fallback' => env('MARKET_FORCE_FALLBACK', false),
    'ticker_reference_threshold' => env('MARKET_TICKER_REFERENCE_THRESHOLD', 0.25),
    'min_refresh_interval_seconds' => env('MARKET_MIN_REFRESH_INTERVAL', 60),

    'markets' => [
        'BTC/USDT' => [
            'base_symbol' => 'BTC',
            'quote_symbol' => 'USDT',
            'base_coingecko_id' => 'bitcoin',
            'quote_coingecko_id' => 'tether',
            'fallback_price' => 35000,
        ],
        'ETH/USDT' => [
            'base_symbol' => 'ETH',
            'quote_symbol' => 'USDT',
            'base_coingecko_id' => 'ethereum',
            'quote_coingecko_id' => 'tether',
            'fallback_price' => 2000,
        ],
    ],
];
