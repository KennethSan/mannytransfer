<?php

namespace App\Providers;

use App\Models\User;
use App\Support\SystemSettings;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(Schedule $schedule): void
    {
        if ($this->app->runningInConsole()) {
            $schedule->command('market:prices')->everyFiveMinutes();
        }

        Gate::define('access-admin', function (User $user): bool {
            return $user->role === 'admin';
        });

        Gate::before(function (?User $user): ?bool {
            if ($user && $user->role === 'admin') {
                return true;
            }

            return null;
        });

        RateLimiter::for('auth-login', function (Request $request): Limit {
            $email = (string) $request->input('email');

            return Limit::perMinutes(1, 5)->by(Str::lower($email).'|'.$request->ip());
        });

        RateLimiter::for('auth-email-resend', function (Request $request): Limit {
            return Limit::perMinutes(5, 3)->by(optional($request->user())->id ?? $request->ip());
        });

        RateLimiter::for('auth-email-verify', function (Request $request): Limit {
            $email = (string) $request->input('email');

            return Limit::perMinutes(10, 6)->by(Str::lower($email).'|'.$request->ip());
        });

        RateLimiter::for('auth-password-forgot', function (Request $request): Limit {
            $email = (string) $request->input('email');

            return Limit::perHour(3)->by(Str::lower($email).'|'.$request->ip());
        });

        RateLimiter::for('auth-password-reset', function (Request $request): Limit {
            $email = (string) $request->input('email');

            return Limit::perHour(5)->by(Str::lower($email).'|'.$request->ip());
        });

        RateLimiter::for('order-placement', function (Request $request): Limit {
            $user = $request->user();
            $limit = max(SystemSettings::int('order_rate_limit_per_minute', 10), 1);

            return Limit::perMinute($limit)->by($user?->id ?? $request->ip());
        });

        RateLimiter::for('auth-totp', function (Request $request): Limit {
            $identifier = $request->user()?->id ?? $request->ip();

            return Limit::perMinutes(1, 6)->by($identifier.'|totp');
        });

        RateLimiter::for('withdrawals', function (Request $request): Limit {
            $identifier = $request->user()?->id ?? $request->ip();

            return Limit::perMinutes(1, 3)->by($identifier.'|withdraw');
        });
    }
}
