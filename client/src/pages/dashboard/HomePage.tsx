import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import type { Order, Wallet } from "../../types";
import { ApiError } from "../../lib/api";

const HomePage = () => {
  const { user, authorizedRequest } = useAuth();
  const [wallets, setWallets] = useState<Wallet[]>(user?.wallets ?? []);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const fetchDashboard = async () => {
      setLoading(true);
      setError(null);

      try {
        const [walletResponse, orderResponse] = await Promise.all([
          authorizedRequest<{ wallets: Wallet[] }>("/wallets"),
          authorizedRequest<{ data: Order[] }>("/orders"),
        ]);

        if (!active) {
          return;
        }

        setWallets(walletResponse.wallets);
        setOrders(orderResponse.data);
      } catch (err) {
        if (err instanceof ApiError && err.status !== 401) {
          setError("Unable to load dashboard data right now.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchDashboard().catch(() => undefined);

    return () => {
      active = false;
    };
  }, [authorizedRequest]);

  const metrics = useMemo(() => {
    const usdtWallet = wallets.find((wallet) => wallet.asset?.symbol === "USDT");
    const btcWallet = wallets.find((wallet) => wallet.asset?.symbol === "BTC");
    const recentOrder = orders[0];

    return [
      {
        label: "KYC Status",
        value: user?.kyc_status ?? "pending",
      },
      {
        label: "USDT Available",
        value: usdtWallet ? `${usdtWallet.balance_available} USDT` : "0",
      },
      {
        label: "Last Order",
        value: recentOrder ? `${recentOrder.side.toUpperCase()} @ ${recentOrder.price ?? "Market"}` : "No orders yet",
      },
      {
        label: "BTC Balance",
        value: btcWallet ? `${btcWallet.balance_available} BTC` : "0",
      },
    ];
  }, [orders, user?.kyc_status, wallets]);

  return (
    <div className="space-y-8">
      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {metrics.map((card) => (
          <article key={card.label} className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
            <p className="text-xs uppercase tracking-wide text-white/50">{card.label}</p>
            <p className="mt-2 text-xl font-semibold text-white">{card.value}</p>
          </article>
        ))}
      </section>

      <section className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Recent Orders</h2>
          {loading && <span className="text-xs text-white/50">Refreshing…</span>}
        </div>
        {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
        {!error && orders.length === 0 && !loading && (
          <p className="mt-2 text-sm text-white/60">You have not placed any orders yet. Submit your first trade below.</p>
        )}
        {orders.length > 0 && (
          <ul className="mt-4 space-y-3 text-sm text-white/80">
            {orders.slice(0, 5).map((order) => (
              <li key={order.id} className="rounded-2xl border border-white/5 bg-white/5 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold uppercase tracking-wide text-white/70">{order.side}</span>
                  <span className="text-xs text-white/50">{new Date(order.created_at).toLocaleString()}</span>
                </div>
                <div className="mt-1 text-xs text-white/60">
                  Filled {order.quantity_filled} / {order.quantity} at {order.price ?? "market"} ({order.status})
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default HomePage;
