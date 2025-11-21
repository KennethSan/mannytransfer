<?php

namespace App\Console\Commands;

use App\Services\MarketPriceService;
use Illuminate\Console\Command;

class RefreshMarketPrices extends Command
{
    protected $signature = 'market:prices';

    protected $description = 'Fetch latest market prices from CoinGecko and cache them';

    public function handle(MarketPriceService $service): int
    {
        $results = $service->refreshAll();

        if (empty($results)) {
            $this->warn('No market prices were updated.');

            return self::FAILURE;
        }

        foreach ($results as $market => $data) {
            $this->info(sprintf('%s -> %s (updated %s)', $market, $data['price'], $data['updated_at']));
        }

        return self::SUCCESS;
    }
}
