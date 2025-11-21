import { FormEvent, useEffect, useMemo, useState } from "react";
import CoinIcon from "../../components/CoinIcon";
import Sparkline from "../../components/Sparkline";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError } from "../../lib/api";

const SUPPORTED_MARKETS = ["BTC/USDT", "ETH/USDT"] as const;
type SupportedMarket = typeof SUPPORTED_MARKETS[number];

interface OrderBookEntry {
  price: string;
  quantity: string;
  total: string;
}

interface OrderBook {
  market: string;
  bids: OrderBookEntry[];
  asks: OrderBookEntry[];
  spread: string | null;
  timestamp: string;
  reference_price?: string | null;
  reference_updated_at?: string | null;
}

interface MarketTicker {
  market: string;
  last_price: string | null;
  change_24h: string | null;
  high_24h: string | null;
  low_24h: string | null;
  volume_24h: string;
  trades_24h: number;
  reference_price?: string | null;
  reference_updated_at?: string | null;
}

interface RecentTrade {
  id: number;
  price: string;
  quantity: string;
  quote_quantity: string;
  side: "buy" | "sell";
  time: string;
}

interface MarketSummary {
  ticker: MarketTicker | null;
  trades: RecentTrade[];
}

interface MarketHistoryPoint {
  time: string;
  price: string;
}

interface MarketHistoryResponse {
  market: string;
  range: string;
  series: MarketHistoryPoint[];
}

const initialSummaries = SUPPORTED_MARKETS.reduce<Record<SupportedMarket, MarketSummary>>((acc, symbol) => {
  acc[symbol] = { ticker: null, trades: [] };
  return acc;
}, {} as Record<SupportedMarket, MarketSummary>);

const TradingPage = () => {
  const { authorizedRequest, systemFlags } = useAuth();
  const [market, setMarket] = useState<SupportedMarket>("BTC/USDT");
  const [summaries, setSummaries] = useState<Record<SupportedMarket, MarketSummary>>(initialSummaries);
  const [orderBook, setOrderBook] = useState<OrderBook | null>(null);
  const [orderType, setOrderType] = useState<"limit" | "market">("limit");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [historySeries, setHistorySeries] = useState<MarketHistoryPoint[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const tradingPaused = systemFlags?.trading_paused ?? false;

  useEffect(() => {
    let active = true;

    const fetchMarketData = async () => {
      try {
        const summaryEntries = await Promise.all(
          SUPPORTED_MARKETS.map(async (symbol) => {
            const [tickerResponse, tradesResponse] = await Promise.all([
              authorizedRequest<MarketTicker>(`/market/ticker?market=${encodeURIComponent(symbol)}`),
              authorizedRequest<{ trades: RecentTrade[] }>(
                `/market/trades?market=${encodeURIComponent(symbol)}&limit=40`
              ),
            ]);

            return [symbol, { ticker: tickerResponse, trades: tradesResponse.trades }] as const;
          })
        );

        const orderBookResponse = await authorizedRequest<OrderBook>(
          `/market/orderbook?market=${encodeURIComponent(market)}&limit=40`
        );

        if (!active) {
          return;
        }

        setSummaries((current) => {
          const next = { ...current };
          summaryEntries.forEach(([symbol, summary]) => {
            next[symbol as SupportedMarket] = summary;
          });
          return next;
        });

        setOrderBook(orderBookResponse);
      } catch (error) {
        if (error instanceof ApiError && error.status !== 401) {
          console.error("Failed to refresh market data", error);
        }
      }
    };

    fetchMarketData().catch(() => undefined);
    const intervalId = window.setInterval(() => {
      fetchMarketData().catch(() => undefined);
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [authorizedRequest, market]);

  useEffect(() => {
    let active = true;
    setHistoryLoading(true);
    setHistoryError(null);

    authorizedRequest<MarketHistoryResponse>(
      `/public/market/history?market=${encodeURIComponent(market)}&range=1d`
    )
      .then((response) => {
        if (!active) {
          return;
        }

        setHistorySeries(response.series ?? []);
      })
      .catch((error) => {
        if (!active) {
          return;
        }

        console.error("Failed to load market history", error);
        setHistorySeries([]);
        setHistoryError("Unable to fetch intraday history right now.");
      })
      .finally(() => {
        if (active) {
          setHistoryLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [authorizedRequest, market]);

  const currentSummary = summaries[market];
  const ticker = currentSummary.ticker;
  const recentTrades = currentSummary.trades;
  const bids = orderBook?.bids ?? [];
  const asks = orderBook?.asks ?? [];
  const [baseSymbol, quoteSymbol] = market.split("/") as [string, string];
  const historyValues = useMemo(
    () =>
      historySeries
        .map((point) => Number.parseFloat(point.price))
        .filter((value) => Number.isFinite(value)),
    [historySeries]
  );
  const historyHasValues = historyValues.length > 0;
  const historyTrendPositive = historyValues.length > 1 ? historyValues[historyValues.length - 1] >= historyValues[0] : true;
  const historyColor = historyTrendPositive ? "#22c55e" : "#f43f5e";
  const latestHistoryPrice = historySeries.length ? historySeries[historySeries.length - 1].price : null;
  const displayLastPrice = useMemo(() => {
    const source = ticker?.last_price ?? ticker?.reference_price ?? latestHistoryPrice;
    if (!source) {
      return null;
    }

    const parsed = Number.parseFloat(source);
    if (!Number.isFinite(parsed)) {
      return null;
    }

    return parsed.toFixed(2);
  }, [latestHistoryPrice, ticker]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setSubmitting(true);

    try {
      const payload: {
        market: string;
        side: "buy" | "sell";
        type: "limit" | "market";
        quantity: number;
        price: number;
      } = {
        market,
        side,
        type: orderType,
        quantity: Number.parseFloat(quantity),
        price: 0,
      };

      if (orderType === "limit") {
        payload.price = Number.parseFloat(price);
      } else {
        const tickerPrice = ticker?.last_price ?? ticker?.reference_price ?? null;
        const bookPrice = side === "buy" ? asks[0]?.price : bids[0]?.price;
        const estimated = bookPrice ?? tickerPrice ?? price;
        payload.price = Number.parseFloat(estimated ?? "0");
      }

      if (!Number.isFinite(payload.price) || payload.price <= 0) {
        setFormError("Live pricing is unavailable. Try again shortly or place a limit order.");
        setSubmitting(false);
        return;
      }

      if (!Number.isFinite(payload.quantity) || payload.quantity <= 0) {
        setFormError("Enter a valid quantity.");
        setSubmitting(false);
        return;
      }

      await authorizedRequest("/orders", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setFormSuccess(`${side.toUpperCase()} order placed successfully.`);
      setPrice("");
      setQuantity("");
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message || "Failed to place order.");
      } else {
        setFormError("Unexpected error while placing order.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleFillPrice = (value: string) => {
    setPrice(value);
    setOrderType("limit");
  };

  const priceCards = useMemo(() => {
    return SUPPORTED_MARKETS.map((symbol) => {
      const [base] = symbol.split("/");
      const summary = summaries[symbol];
      const lastPrice = summary.ticker?.last_price ?? summary.ticker?.reference_price ?? null;
      const changeRatio = summary.ticker?.change_24h ? Number.parseFloat(summary.ticker.change_24h) : null;
      const changePercent = changeRatio !== null ? changeRatio * 100 : null;
      const selected = market === symbol;
      const positive = changePercent === null || changePercent >= 0;
      const sparkValues = summary.trades
        .slice()
        .reverse()
        .map((trade) => Number.parseFloat(trade.price))
        .filter((value) => Number.isFinite(value));

      return (
        <button
          key={symbol}
          type="button"
          onClick={() => setMarket(symbol)}
          className={`rounded-3xl border bg-surface/80 p-5 text-left transition focus:outline-none focus:ring-2 focus:ring-accent/50 ${
            selected ? "border-accent/60 shadow-lg shadow-primary/10" : "border-white/10 hover:border-accent/30"
          }`}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CoinIcon symbol={base as "BTC" | "ETH"} size={40} />
              <div>
                <p className="text-xs uppercase tracking-wide text-white/50">{symbol}</p>
                <p className="text-lg font-semibold text-white">
                  {lastPrice
                    ? Number.parseFloat(lastPrice).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    : "—"}
                </p>
              </div>
            </div>
            <div className="text-right">
              {changePercent !== null ? (
                <p className={`text-sm font-semibold ${positive ? "text-emerald-300" : "text-rose-300"}`}>
                  {positive ? "+" : ""}
                  {changePercent.toFixed(2)}%
                </p>
              ) : (
                <p className="text-xs text-white/50">--</p>
              )}
              <p className="text-xs text-white/40">
                Vol 24h: {summary.ticker?.volume_24h
                  ? Number.parseFloat(summary.ticker.volume_24h).toLocaleString(undefined, { maximumFractionDigits: 2 })
                  : "—"}
              </p>
            </div>
          </div>
          <div className="mt-4">
            <Sparkline values={sparkValues} color={positive ? "#22c55e" : "#f43f5e"} />
          </div>
          {summary.ticker?.reference_updated_at && (
            <p className="mt-2 text-right text-[0.65rem] text-white/40">
              Updated {new Date(summary.ticker.reference_updated_at).toLocaleTimeString()}
            </p>
          )}
        </button>
      );
    });
  }, [market, summaries]);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Trading Desk</h1>
          <p className="text-sm text-white/60">Monitor live markets and execute trades instantly.</p>
          {ticker?.last_price && (
            <p className="mt-1 text-xs text-white/50">
              Last price: {Number.parseFloat(ticker.last_price).toFixed(2)} {market.split("/")[1]}
              {ticker.reference_updated_at && (
                <span className="ml-2 text-white/40">
                  Updated {new Date(ticker.reference_updated_at).toLocaleTimeString()}
                </span>
              )}
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/70">
          Active market: <span className="ml-2 font-semibold text-white">{market}</span>
        </div>
      </header>

      {tradingPaused && (
        <div className="rounded-3xl border border-amber-500/20 bg-amber-500/10 p-4 text-center">
          <p className="text-sm font-semibold text-amber-300">⚠️ Trading is currently paused by your instructor</p>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">{priceCards}</div>
      <section className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Market Snapshot</h2>
            <p className="text-sm text-white/60">Intraday pricing trend for {market}.</p>
          </div>
          <div className="text-right text-sm text-white/60">
            <p>
              Last price: {displayLastPrice ?? "—"} {quoteSymbol}
            </p>
            {orderBook?.reference_updated_at && (
              <p className="text-xs text-white/40">
                Updated {new Date(orderBook.reference_updated_at).toLocaleTimeString()}
              </p>
            )}
          </div>
        </div>
        <div className="mt-4 rounded-2xl bg-black/20 p-4">
          {historyLoading && (
            <div className="flex h-32 items-center justify-center text-sm text-white/50">Loading history…</div>
          )}
          {!historyLoading && historyHasValues && (
            <Sparkline values={historyValues} height={120} color={historyColor} />
          )}
          {!historyLoading && !historyHasValues && (
            <div className="flex h-32 items-center justify-center text-sm text-white/50">
              History unavailable.
            </div>
          )}
        </div>
        {historyError && !historyLoading && (
          <p className="mt-2 text-xs text-amber-300">{historyError}</p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="space-y-4 lg:col-span-2">
          <div className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Order Book</h2>
              {orderBook?.spread && (
                <span className="text-xs text-white/50">
                  Spread: {Number.parseFloat(orderBook.spread).toFixed(2)}
                </span>
              )}
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-emerald-400">
                  Bids (Buy Orders)
                </h3>
                <div className="mb-2 grid grid-cols-3 gap-2 text-[0.65rem] uppercase tracking-wide text-white/40">
                  <span>Price ({quoteSymbol})</span>
                  <span className="text-right">Quantity ({baseSymbol})</span>
                  <span className="text-right">Total ({quoteSymbol})</span>
                </div>
                <div className="space-y-1">
                  {bids.slice(0, 10).map((bid, index) => (
                    <button
                      key={`bid-${index}`}
                      type="button"
                      onClick={() => handleFillPrice(bid.price)}
                      className="grid w-full grid-cols-3 items-center gap-2 rounded-lg border border-emerald-500/10 bg-emerald-500/5 px-3 py-1.5 text-xs transition hover:bg-emerald-500/10"
                    >
                      <span className="font-mono font-semibold text-emerald-300">
                        {Number.parseFloat(bid.price).toFixed(2)}
                      </span>
                      <span className="text-right text-white/60">{Number.parseFloat(bid.quantity).toFixed(8)}</span>
                      <span className="text-right text-white/60">
                        {Number.parseFloat(bid.total).toFixed(2)}
                      </span>
                    </button>
                  ))}
                  {bids.length === 0 && (
                    <p className="py-4 text-center text-xs text-white/40">No buy orders</p>
                  )}
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-rose-400">
                  Asks (Sell Orders)
                </h3>
                <div className="mb-2 grid grid-cols-3 gap-2 text-[0.65rem] uppercase tracking-wide text-white/40">
                  <span>Price ({quoteSymbol})</span>
                  <span className="text-right">Quantity ({baseSymbol})</span>
                  <span className="text-right">Total ({quoteSymbol})</span>
                </div>
                <div className="space-y-1">
                  {asks.slice(0, 10).map((ask, index) => (
                    <button
                      key={`ask-${index}`}
                      type="button"
                      onClick={() => handleFillPrice(ask.price)}
                      className="grid w-full grid-cols-3 items-center gap-2 rounded-lg border border-rose-500/10 bg-rose-500/5 px-3 py-1.5 text-xs transition hover:bg-rose-500/10"
                    >
                      <span className="font-mono font-semibold text-rose-300">
                        {Number.parseFloat(ask.price).toFixed(2)}
                      </span>
                      <span className="text-right text-white/60">{Number.parseFloat(ask.quantity).toFixed(8)}</span>
                      <span className="text-right text-white/60">
                        {Number.parseFloat(ask.total).toFixed(2)}
                      </span>
                    </button>
                  ))}
                  {asks.length === 0 && (
                    <p className="py-4 text-center text-xs text-white/40">No sell orders</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
            <h2 className="text-lg font-semibold text-white">Recent Trades</h2>
            <div className="mt-4">
              <div className="grid grid-cols-4 gap-2 text-[0.65rem] uppercase tracking-wide text-white/40">
                <span>Price ({quoteSymbol})</span>
                <span className="text-right">Base Qty ({baseSymbol})</span>
                <span className="text-right">Quote Qty ({quoteSymbol})</span>
                <span className="text-right">Time</span>
              </div>
              <div className="mt-2 space-y-1">
                {recentTrades.slice(0, 8).map((trade) => (
                  <div
                    key={trade.id}
                    className={`grid grid-cols-4 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                      trade.side === "buy"
                        ? "border-emerald-500/10 bg-emerald-500/5"
                        : "border-rose-500/10 bg-rose-500/5"
                    }`}
                  >
                    <span
                      className={`font-mono font-semibold ${
                        trade.side === "buy" ? "text-emerald-300" : "text-rose-300"
                      }`}
                    >
                      {Number.parseFloat(trade.price).toFixed(2)}
                    </span>
                    <span className="text-right text-white/60">
                      {Number.parseFloat(trade.quantity).toFixed(8)}
                    </span>
                    <span className="text-right text-white/60">
                      {Number.parseFloat(trade.quote_quantity).toFixed(2)}
                    </span>
                    <span className="text-right text-white/40">{new Date(trade.time).toLocaleTimeString()}</span>
                  </div>
                ))}
                {recentTrades.length === 0 && (
                  <p className="py-4 text-center text-xs text-white/40">No recent trades</p>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
          <h2 className="text-lg font-semibold text-white">Place Order</h2>
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSide("buy")}
                className={`flex-1 rounded-2xl px-4 py-2 text-sm font-semibold transition ${
                  side === "buy"
                    ? "bg-emerald-500 text-white"
                    : "border border-white/10 bg-white/5 text-white/60 hover:bg-white/10"
                }`}
              >
                Buy
              </button>
              <button
                type="button"
                onClick={() => setSide("sell")}
                className={`flex-1 rounded-2xl px-4 py-2 text-sm font-semibold transition ${
                  side === "sell"
                    ? "bg-rose-500 text-white"
                    : "border border-white/10 bg-white/5 text-white/60 hover:bg-white/10"
                }`}
              >
                Sell
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOrderType("limit")}
                className={`flex-1 rounded-2xl px-4 py-2 text-xs font-semibold transition ${
                  orderType === "limit"
                    ? "bg-primary text-white"
                    : "border border-white/10 bg-white/5 text-white/60 hover:bg-white/10"
                }`}
              >
                Limit
              </button>
              <button
                type="button"
                onClick={() => setOrderType("market")}
                className={`flex-1 rounded-2xl px-4 py-2 text-xs font-semibold transition ${
                  orderType === "market"
                    ? "bg-primary text-white"
                    : "border border-white/10 bg-white/5 text-white/60 hover:bg-white/10"
                }`}
              >
                Market
              </button>
            </div>

            {orderType === "limit" && (
              <div className="space-y-2">
                <label className="block text-xs text-white/70">Price ({quoteSymbol})</label>
                <input
                  type="number"
                  step="0.01"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  required
                  className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            )}

            <div className="space-y-2">
              <label className="block text-xs text-white/70">Quantity ({baseSymbol})</label>
              <input
                type="number"
                step="0.00000001"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                required
                className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {formError && (
              <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {formError}
              </div>
            )}

            {formSuccess && (
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                {formSuccess}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || tradingPaused}
              className={`w-full rounded-full px-6 py-3 text-sm font-semibold text-white shadow-lg transition ${
                side === "buy"
                  ? "bg-emerald-500 shadow-emerald-500/30 hover:bg-emerald-600"
                  : "bg-rose-500 shadow-rose-500/30 hover:bg-rose-600"
              } disabled:opacity-50`}
            >
              {submitting ? "Placing..." : `${side === "buy" ? "Buy" : "Sell"} ${market.split("/")[0]}`}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};

export default TradingPage;
