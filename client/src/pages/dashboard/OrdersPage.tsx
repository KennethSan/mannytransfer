import { FormEvent, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import type { Order, Trade, PaginatedResponse } from "../../types";
import { ApiError } from "../../lib/api";

type Side = "buy" | "sell";

const OrdersPage = () => {
  const { authorizedRequest, refreshProfile } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [side, setSide] = useState<Side>("buy");
  const [price, setPrice] = useState("68000");
  const [quantity, setQuantity] = useState("0.01");
  const [submissionMessage, setSubmissionMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancelingId, setCancelingId] = useState<number | null>(null);

  const fetchOrders = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await authorizedRequest<PaginatedResponse<Order>>("/orders?per_page=50");
      setOrders(response.data);
    } catch (err) {
      if (err instanceof ApiError && err.status !== 401) {
        setError("We could not load your orders. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmissionMessage(null);
    setSubmitting(true);

    try {
      const response = await authorizedRequest<{ order: Order }>("/orders", {
        method: "POST",
        body: JSON.stringify({
          market: "BTC/USDT",
          side,
          type: "market",
          price: Number(price),
          quantity: Number(quantity),
        }),
      });

      setOrders((current) => [response.order, ...current]);
      setSubmissionMessage("Order executed instantly using the virtual liquidity pool.");
      await refreshProfile();
  await fetchOrders();
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as Record<string, string[]> | undefined;
        const firstMessage = details ? Object.values(details)[0]?.[0] : null;
        setSubmissionMessage(firstMessage ?? "Order placement failed. Check your balances and try again.");
      } else {
        setSubmissionMessage("Order placement failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (order: Order) => {
    setSubmissionMessage(null);
    setCancelingId(order.id);

    try {
      const response = await authorizedRequest<{ message: string; order: Order }>(`/orders/${order.id}/cancel`, {
        method: "POST",
      });

      setOrders((current) => current.map((existing) => (existing.id === order.id ? response.order : existing)));
      setSubmissionMessage("Order cancelled successfully.");
      await refreshProfile();
  await fetchOrders();
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as Record<string, string[]> | undefined;
        const firstMessage = details ? Object.values(details)[0]?.[0] : null;
        setSubmissionMessage(firstMessage ?? "Could not cancel this order. Try again.");
      } else {
        setSubmissionMessage("Could not cancel this order. Try again.");
      }
    } finally {
      setCancelingId(null);
    }
  };

  const openOrders = useMemo(() => orders.filter((order) => order.status === "open" || order.status === "partially_filled"), [orders]);
  const recentTrades = useMemo(() => {
    const trades: Trade[] = [];
    orders.forEach((order) => {
      if (order.buy_trades) {
        trades.push(...order.buy_trades);
      }
      if (order.sell_trades) {
        trades.push(...order.sell_trades);
      }
    });
    return trades.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 6);
  }, [orders]);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-white">Orders</h1>
        <p className="text-sm text-white/60">Place new trades and monitor their fills in real time.</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleSubmit} className="space-y-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
          <header>
            <h2 className="text-lg font-semibold text-white">Place Order</h2>
            <p className="text-sm text-white/60">Trades are matched instantly against a seeded admin liquidity account.</p>
          </header>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="text-sm">
              <span className="text-white/70">Side</span>
              <select
                value={side}
                onChange={(event) => setSide(event.target.value as Side)}
                className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              >
                <option value="buy">Buy</option>
                <option value="sell">Sell</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="text-white/70">Price (USDT)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
                required
              />
            </label>
            <label className="text-sm">
              <span className="text-white/70">Quantity (BTC)</span>
              <input
                type="number"
                min="0"
                step="0.00000001"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
                required
              />
            </label>
          </div>
          {submissionMessage && <p className="text-sm text-white/70">{submissionMessage}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting ? "Submitting…" : `Execute ${side.toUpperCase()} Order`}
          </button>
        </form>

        <section className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
          <header className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">Open Orders</h2>
              <p className="text-sm text-white/60">Orders still resting in the book.</p>
            </div>
            {loading && <span className="text-xs text-white/50">Refreshing…</span>}
          </header>
          {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
          <ul className="mt-4 space-y-3 text-sm text-white/80">
            {openOrders.map((order) => (
              <li key={order.id} className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                <span>
                  {order.side.toUpperCase()} {order.quantity} BTC @ {order.price ?? "market"}
                </span>
                <span className="flex items-center gap-3 text-xs text-white/60">
                  {order.status}
                  <button
                    type="button"
                    onClick={() => handleCancel(order)}
                    className="rounded-full border border-white/20 px-3 py-1 text-xs transition hover:border-rose-300 hover:text-rose-200"
                    disabled={cancelingId === order.id}
                  >
                    {cancelingId === order.id ? "Cancelling…" : "Cancel"}
                  </button>
                </span>
              </li>
            ))}
            {openOrders.length === 0 && !loading && (
              <li className="rounded-2xl border border-dashed border-white/10 bg-white/5 px-4 py-3 text-sm text-white/60">
                No open orders.
              </li>
            )}
          </ul>
        </section>
      </div>

      <section className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
        <header className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Recent Trades</h2>
            <p className="text-sm text-white/60">Matched fills generated from your latest orders.</p>
          </div>
          <button
            type="button"
            onClick={() => fetchOrders().catch(() => undefined)}
            className="rounded-full border border-white/15 px-4 py-1 text-xs text-white/70 transition hover:border-accent hover:text-white"
          >
            Refresh
          </button>
        </header>
        <ul className="mt-4 space-y-3 text-sm text-white/80">
          {recentTrades.map((trade) => (
            <li key={trade.id} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">
                  {trade.taker_side.toUpperCase()} {trade.quantity} BTC @ {trade.price}
                </span>
                <span className="text-xs text-white/50">{new Date(trade.created_at).toLocaleString()}</span>
              </div>
              <p className="text-xs text-white/60">Quote total: {trade.quote_quantity} USDT</p>
            </li>
          ))}
          {recentTrades.length === 0 && !loading && (
            <li className="rounded-2xl border border-dashed border-white/10 bg-white/5 px-4 py-3 text-sm text-white/60">
              No trade history yet. Execute an order to generate a fill.
            </li>
          )}
        </ul>
      </section>
    </div>
  );
};

export default OrdersPage;
