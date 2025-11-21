<?php

namespace App\Support;

use App\Models\SystemSetting;
use Illuminate\Support\Facades\Cache;

class SystemSettings
{
    public static function get(string $key, mixed $default = null): mixed
    {
        return Cache::remember("system_setting:{$key}", 60, function () use ($key, $default) {
            $record = SystemSetting::find($key);

            if (! $record) {
                return $default;
            }

            return $record->value ?? $default;
        });
    }

    public static function bool(string $key, bool $default = false): bool
    {
        return (bool) static::get($key, $default);
    }

    public static function int(string $key, int $default = 0): int
    {
        return (int) static::get($key, $default);
    }

    public static function set(string $key, mixed $value): void
    {
        SystemSetting::updateOrCreate(
            ['key' => $key],
            ['value' => $value]
        );

        Cache::forget("system_setting:{$key}");
    }

    public static function snapshot(): array
    {
        return [
            'trading_paused' => static::bool('trading_paused', false),
            'order_rate_limit_per_minute' => max(static::int('order_rate_limit_per_minute', 10), 1),
        ];
    }
}
