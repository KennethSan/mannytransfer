import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError } from "../../lib/api";
import type { SystemFlags } from "../../types";

const AdminSystemPage = () => {
  const { authorizedRequest, refreshProfile } = useAuth();
  const [settings, setSettings] = useState<SystemFlags | null>(null);
  const [tradingPaused, setTradingPaused] = useState(false);
  const [orderRateLimit, setOrderRateLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const fetchSettings = async () => {
      setLoading(true);
      setError(null);

      try {
        const data = await authorizedRequest<SystemFlags>("/admin/system/settings");

        if (!active) {
          return;
        }

        setSettings(data);
        setTradingPaused(data.trading_paused);
        setOrderRateLimit(data.order_rate_limit_per_minute);
      } catch (err) {
        if (err instanceof ApiError && err.status !== 401) {
          setError("Unable to fetch system settings.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchSettings().catch(() => undefined);

    return () => {
      active = false;
    };
  }, [authorizedRequest]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      const updated = await authorizedRequest<SystemFlags>("/admin/system/settings", {
        method: "PUT",
        body: JSON.stringify({
          trading_paused: tradingPaused,
          order_rate_limit_per_minute: orderRateLimit,
        }),
      });

      setSettings(updated);
      setSuccess("System settings updated successfully.");
      
      // Refresh the profile to update system flags in auth context
      await refreshProfile();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || "Failed to update system settings.");
      } else {
        setError("An unexpected error occurred.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-white">System Control Panel</h1>
        <p className="text-sm text-white/60">
          Manage global trading settings and rate limits. Changes take effect immediately for all users.
        </p>
      </header>

      <section className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
        <h2 className="text-lg font-semibold text-white">Current System State</h2>
        {settings && (
          <div className="mt-4 space-y-2 text-sm">
            <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <span className="text-white/70">Trading Status</span>
              <span className={`font-semibold ${settings.trading_paused ? "text-rose-400" : "text-emerald-400"}`}>
                {settings.trading_paused ? "PAUSED" : "ACTIVE"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <span className="text-white/70">Order Rate Limit</span>
              <span className="font-semibold text-white">{settings.order_rate_limit_per_minute} / minute</span>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
        <h2 className="text-lg font-semibold text-white">Update Settings</h2>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-2">
            <label className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm">
              <input
                type="checkbox"
                checked={tradingPaused}
                onChange={(e) => setTradingPaused(e.target.checked)}
                className="h-5 w-5 rounded border-white/20 bg-white/10 text-primary focus:ring-2 focus:ring-primary/50"
              />
              <span className="text-white/70">Pause All Trading</span>
            </label>
            <p className="px-4 text-xs text-white/50">
              When enabled, all students will be blocked from placing new orders. Existing orders remain open.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-sm text-white/70">Order Rate Limit (per minute)</label>
            <input
              type="number"
              min={1}
              max={100}
              value={orderRateLimit}
              onChange={(e) => setOrderRateLimit(Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 1)))}
              className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <p className="px-1 text-xs text-white/50">Maximum orders each user can place per minute (1-100).</p>
          </div>

          {error && (
            <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              {error}
            </div>
          )}

          {success && (
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-primary/30 transition hover:bg-primary/90 disabled:opacity-50"
          >
            {loading ? "Saving..." : "Update System Settings"}
          </button>
        </form>
      </section>

      <section className="rounded-3xl border border-amber-500/20 bg-amber-500/10 p-6">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-300">
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          Instructor Notice
        </h3>
        <p className="mt-2 text-xs text-amber-200/80">
          Use the trading pause as a "kill switch" during simulations or maintenance windows to freeze market activity instantly.
          Adjust rate limits to prevent spam or simulate realistic exchange constraints. All changes are logged in the audit trail.
        </p>
      </section>
    </div>
  );
};

export default AdminSystemPage;
