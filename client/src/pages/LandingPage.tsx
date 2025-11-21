import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import CoinIcon from "../components/CoinIcon";
import Sparkline from "../components/Sparkline";
import { apiRequest } from "../lib/api";

const FEATURES = [
  {
    title: "Live Market Data",
    description: "Streaming BTC and ETH quotes pulled in via scheduler-backed CoinGecko pricing with synthetic trades for realism.",
  },
  {
    title: "Secure Accounts",
    description: "Argon2id hashing, TOTP 2FA, and granular RBAC mirror hardened exchange infrastructure.",
  },
  {
    title: "Full Admin Suite",
    description: "Review KYC, credit test balances, replay audit logs, and manage user risk controls in one panel.",
  },
];

type MarketSymbol = "BTC/USDT" | "ETH/USDT";
type HistoryRange = "1d" | "1w" | "1m" | "1y" | "5y";

const MARKET_TABS: Array<{ label: string; value: MarketSymbol }> = [
  { label: "BTC", value: "BTC/USDT" },
  { label: "ETH", value: "ETH/USDT" },
];

const HISTORY_CONTROLS: Array<{ label: string; value: HistoryRange }> = [
  { label: "1D", value: "1d" },
  { label: "1W", value: "1w" },
  { label: "1M", value: "1m" },
  { label: "1Y", value: "1y" },
  { label: "5Y", value: "5y" },
];

interface PublicMarketSummary {
  market: string;
  ticker: {
    market: string;
    last_price: string | null;
    change_24h: string | null;
    high_24h: string | null;
    low_24h: string | null;
    volume_24h: string;
    trades_24h: number;
    reference_price?: string | null;
    reference_updated_at?: string | null;
  } | null;
  orderbook: {
    best_bid: string | null;
    best_ask: string | null;
    spread: string | null;
  };
  trades: Array<{
    id: number;
    price: string;
    quantity: string;
    quote_quantity: string;
    side: "buy" | "sell";
    time: string;
  }>;
}

interface PublicSummaryResponse {
  markets: PublicMarketSummary[];
  generated_at: string;
}

interface MarketHistoryPoint {
  time: string;
  price: string;
}

interface MarketHistoryResponse {
  market: string;
  range: string;
  series: MarketHistoryPoint[];
  generated_at: string;
}

const formatNumber = (value: string | null | undefined, fractionDigits = 2) => {
  if (!value) {
    return "—";
  }

  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed)) {
    return "—";
  }

  return parsed.toLocaleString(undefined, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
};

const LandingPage = () => {
  const [markets, setMarkets] = useState<PublicMarketSummary[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedMarket, setSelectedMarket] = useState<MarketSymbol>("BTC/USDT");
  const [historyRange, setHistoryRange] = useState<HistoryRange>("5y");
  const [historyCache, setHistoryCache] = useState<Record<string, MarketHistoryPoint[]>>({});
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const historyKey = `${selectedMarket}:${historyRange}`;
  const historySeries = historyCache[historyKey];

  const fetchSummary = useCallback(async () => {
    try {
      setError(null);
      const response = await apiRequest<PublicSummaryResponse>("/public/market/summary");
      setMarkets(response.markets);
      setGeneratedAt(response.generated_at);
    } catch (err) {
      console.error("Failed to load market summary", err);
      setError("Unable to reach the pricing service. Retrying…");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary().catch(() => undefined);
    const intervalId = window.setInterval(() => {
      fetchSummary().catch(() => undefined);
    }, 30000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [fetchSummary]);

  useEffect(() => {
    if (!markets.length) {
      return;
    }

    if (!markets.some((entry) => entry.market === selectedMarket)) {
      setSelectedMarket(markets[0].market as MarketSymbol);
    }
  }, [markets, selectedMarket]);

  useEffect(() => {
    if (historySeries) {
      setHistoryLoading(false);
      return;
    }

    let cancelled = false;

    setHistoryLoading(true);
    setHistoryError(null);

    apiRequest<MarketHistoryResponse>(
      `/public/market/history?market=${encodeURIComponent(selectedMarket)}&range=${historyRange}`
    )
      .then((response) => {
        if (cancelled) {
          return;
        }
        setHistoryCache((previous) => ({
          ...previous,
          [historyKey]: response.series,
        }));
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        setHistoryError("Unable to load historical pricing. Please try again.");
      })
      .finally(() => {
        if (!cancelled) {
          setHistoryLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [historyKey, historyRange, historySeries, selectedMarket]);

  const selectedSummary = useMemo(() => {
    if (!markets.length) {
      return undefined;
    }

    return markets.find((entry) => entry.market === selectedMarket) ?? markets[0];
  }, [markets, selectedMarket]);

  const secondaryMarkets = useMemo(
    () => markets.filter((entry) => entry.market !== (selectedSummary?.market ?? "")),
    [markets, selectedSummary?.market]
  );

  const historyValues = useMemo(
    () =>
      (historySeries ?? [])
        .map((point) => Number.parseFloat(point.price))
        .filter((value) => Number.isFinite(value)),
    [historySeries]
  );

  const historyTrendPositive = historyValues.length > 1 ? historyValues[historyValues.length - 1] >= historyValues[0] : true;
  const historyColor = historyTrendPositive ? "#22c55e" : "#f43f5e";

  const lastHistoryPrice = historySeries && historySeries.length > 0 ? historySeries[historySeries.length - 1].price : null;
  const displayPrice = selectedSummary
    ? selectedSummary.ticker?.last_price ?? selectedSummary.ticker?.reference_price ?? lastHistoryPrice
    : lastHistoryPrice;
  const bestBid = selectedSummary?.orderbook.best_bid ?? null;
  const bestAsk = selectedSummary?.orderbook.best_ask ?? null;

  const featureCards = useMemo(
    () =>
      FEATURES.map((feature) => (
        <article
          key={feature.title}
          className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur transition hover:border-accent/80"
        >
          <h3 className="text-xl font-semibold text-white">{feature.title}</h3>
          <p className="mt-3 text-sm text-white/70">{feature.description}</p>
        </article>
      )),
    []
  );

  const marketCards = useMemo(() => {
    if (!markets.length) {
      return null;
    }

    return markets.map((marketSummary) => {
      const [base] = marketSummary.market.split("/");
      const ticker = marketSummary.ticker;
      const lastPrice = ticker?.last_price ?? ticker?.reference_price ?? null;
      const changeRatio = ticker?.change_24h ? Number.parseFloat(ticker.change_24h) : null;
      const changePercent = changeRatio !== null && Number.isFinite(changeRatio) ? changeRatio * 100 : null;
      const positive = changePercent === null || changePercent >= 0;
      const sparkValues = marketSummary.trades
        .slice()
        .reverse()
        .map((trade) => Number.parseFloat(trade.price))
        .filter((value) => Number.isFinite(value));

      return (
        <article
          key={marketSummary.market}
          className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CoinIcon symbol={base as "BTC" | "ETH"} size={44} />
              <div>
                <p className="text-xs uppercase tracking-wide text-white/50">{marketSummary.market}</p>
                <p className="text-2xl font-semibold text-white">{formatNumber(lastPrice)}</p>
              </div>
            </div>
            <div className="text-right">
              {changePercent !== null ? (
                <p className={`text-sm font-semibold ${positive ? "text-emerald-300" : "text-rose-300"}`}>
                  {positive ? "+" : ""}
                  {changePercent.toFixed(2)}%
                </p>
              ) : (
                <p className="text-xs text-white/40">--</p>
              )}
              <p className="text-xs text-white/40">24h Vol: {formatNumber(ticker?.volume_24h, 3)}</p>
            </div>
          </div>
          <div className="rounded-2xl bg-black/20 p-3">
            <Sparkline values={sparkValues} color={positive ? "#22c55e" : "#f43f5e"} />
          </div>
          <dl className="grid grid-cols-3 gap-3 text-xs text-white/60">
            <div>
              <dt className="uppercase tracking-wide text-white/40">24h High</dt>
              <dd className="mt-1 text-white">{formatNumber(ticker?.high_24h)}</dd>
            </div>
            <div>
              <dt className="uppercase tracking-wide text-white/40">24h Low</dt>
              <dd className="mt-1 text-white">{formatNumber(ticker?.low_24h)}</dd>
            </div>
            <div>
              <dt className="uppercase tracking-wide text-white/40">Spread</dt>
              <dd className="mt-1 text-white">{formatNumber(marketSummary.orderbook.spread)}</dd>
            </div>
          </dl>
        </article>
      );
    });
  }, [markets]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-surface to-background text-white">
      <header className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(79,70,229,0.4),_transparent_55%)]" />
        <div className="relative mx-auto flex max-w-6xl flex-col gap-12 px-6 py-20 md:flex-row md:items-center">
          <div className="max-w-2xl space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-4 py-1 text-xs uppercase tracking-[0.3em] text-white/70">
              MannyTransfer
            </p>
            <h1 className="text-4xl font-black tracking-tight text-white sm:text-5xl lg:text-6xl">
              Trade Digital Assets with Confidence
            </h1>
            <p className="text-lg text-white/70">
              A full-stack sandbox exchange with real-time BTC and ETH pricing, classroom-ready controls, and a modern
              trading interface.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/app"
                className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition hover:bg-primary-light"
              >
                Launch Trading Desk
              </Link>
              <Link
                to="/auth/register"
                className="rounded-full border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition hover:border-accent hover:text-white"
              >
                Create Free Account
              </Link>
            </div>
            {selectedSummary && (
              <div className="mt-6 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/20">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <CoinIcon symbol={selectedSummary.market.split("/")[0] as "BTC" | "ETH"} size={40} />
                    <div>
                      <p className="text-xs uppercase tracking-wide text-white/50">Spot {selectedSummary.market}</p>
                      <p className="text-2xl font-semibold text-white">{formatNumber(displayPrice)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {MARKET_TABS.map((tab) => (
                      <button
                        key={tab.value}
                        type="button"
                        onClick={() => {
                          if (selectedMarket !== tab.value) {
                            setSelectedMarket(tab.value);
                          }
                        }}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          selectedMarket === tab.value
                            ? "bg-primary text-white shadow-lg shadow-primary/30"
                            : "bg-white/5 text-white/60 hover:bg-white/10"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-white/60">
                  <div className="flex flex-wrap gap-2">
                    {HISTORY_CONTROLS.map((control) => (
                      <button
                        key={control.value}
                        type="button"
                        onClick={() => {
                          if (historyRange !== control.value) {
                            setHistoryRange(control.value);
                          }
                        }}
                        className={`rounded-full px-3 py-1 font-semibold transition ${
                          historyRange === control.value
                            ? "bg-white text-background"
                            : "bg-white/5 text-white/60 hover:bg-white/10"
                        }`}
                      >
                        {control.label}
                      </button>
                    ))}
                  </div>
                  <div className="text-right">
                    <p>Best Bid: {formatNumber(bestBid)}</p>
                    <p>Best Ask: {formatNumber(bestAsk)}</p>
                  </div>
                </div>
                <div className="mt-4 rounded-2xl bg-black/20 p-4">
                  {historyLoading && (
                    <div className="flex h-36 items-center justify-center text-sm text-white/50">Loading history…</div>
                  )}
                  {!historyLoading && historySeries && historySeries.length > 0 && (
                    <Sparkline values={historyValues} height={120} color={historyColor} />
                  )}
                  {!historyLoading && (!historySeries || historySeries.length === 0) && (
                    <div className="flex h-36 items-center justify-center text-sm text-white/50">History unavailable.</div>
                  )}
                </div>
                {historyError && !historyLoading && (
                  <p className="mt-2 text-xs text-amber-300">{historyError}</p>
                )}
                {generatedAt && (
                  <p className="mt-3 text-right text-[0.7rem] text-white/40">
                    Snapshot refreshed {new Date(generatedAt).toLocaleTimeString()}
                  </p>
                )}
              </div>
            )}
            {error && <p className="text-sm text-amber-300">{error}</p>}
          </div>
          <div className="w-full max-w-lg space-y-4">
            <div className="rounded-3xl border border-white/10 bg-surface/70 p-6 shadow-lg shadow-primary/20">
              <div className="flex items-center justify-between text-sm text-white/70">
                <span>Environment</span>
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-400/10 px-3 py-1 text-emerald-300">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />Ready
                </span>
              </div>
              <div className="mt-4 grid gap-2 text-xs text-white/60">
                <p>docker compose up -d</p>
                <p>npm --prefix client run build</p>
                <p>php artisan market:prices</p>
              </div>
              {generatedAt && (
                <p className="mt-4 text-[0.7rem] text-white/40">Pricing snapshot generated {new Date(generatedAt).toLocaleTimeString()}</p>
              )}
            </div>
            {loading && (
              <div className="rounded-3xl border border-white/5 bg-white/5 p-6 text-sm text-white/60">
                Fetching live markets…
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-16 px-6 py-16">
        {marketCards && (
          <section className="space-y-6">
            <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-2xl font-semibold text-white">Live Markets</h2>
                <p className="text-sm text-white/60">Real-time spot data sourced from the MannyTransfer engine.</p>
              </div>
              {generatedAt && (
                <p className="text-xs text-white/40">Refreshed {new Date(generatedAt).toLocaleTimeString()}</p>
              )}
            </header>
            <div className="grid gap-6 md:grid-cols-2">{marketCards}</div>
          </section>
        )}

        {secondaryMarkets.length > 0 && (
          <section className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
            <h3 className="text-lg font-semibold text-white">Synthetic Trade Feed</h3>
            <p className="mt-2 text-sm text-white/60">
              Each market is continuously seeded with matching engine fills so you can practice reading tape data. Jump into
              the trading desk for full depth and execution controls.
            </p>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {secondaryMarkets.map((marketSummary) => (
                <div key={marketSummary.market} className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                  <div className="flex items-center justify-between text-sm text-white/70">
                    <span>{marketSummary.market}</span>
                    <span>{marketSummary.trades.length} trades / 24h</span>
                  </div>
                  <ul className="space-y-2 text-xs text-white/60">
                    {marketSummary.trades.slice(0, 4).map((trade) => (
                      <li
                        key={trade.id}
                        className={`flex items-center justify-between rounded-lg border px-3 py-1 ${
                          trade.side === "buy"
                            ? "border-emerald-500/10 bg-emerald-500/5 text-emerald-200"
                            : "border-rose-500/10 bg-rose-500/5 text-rose-200"
                        }`}
                      >
                        <span className="font-mono text-white">
                          {Number.parseFloat(trade.price).toFixed(2)}
                        </span>
                        <span>{Number.parseFloat(trade.quantity).toFixed(6)}</span>
                        <span className="text-white/40">{new Date(trade.time).toLocaleTimeString()}</span>
                      </li>
                    ))}
                    {marketSummary.trades.length === 0 && (
                      <li className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white/40">No trades yet.</li>
                    )}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="text-2xl font-semibold text-white">Secure Building Blocks</h2>
          <p className="mt-2 max-w-2xl text-sm text-white/60">
            MannyTransfer ships with a Laravel + React stack, Dockerized infrastructure, HTTPS by default, and a
            security-first roadmap so you can explore exchange workflows without touching real funds.
          </p>
          <div className="mt-10 grid gap-6 md:grid-cols-3">{featureCards}</div>
        </section>

        <section className="rounded-3xl border border-white/10 bg-surface/80 p-8 text-center shadow-lg shadow-primary/10">
          <h2 className="text-3xl font-semibold text-white">Ready to try the trading desk?</h2>
          <p className="mt-3 text-sm text-white/60">
            Log in with a classroom account and place instant simulated orders against the MannyTransfer liquidity pool.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/auth/login"
              className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition hover:bg-primary-light"
            >
              Sign In
            </Link>
            <Link
              to="/auth/register"
              className="rounded-full border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition hover:border-accent hover:text-white"
            >
              Create Account
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
};

export default LandingPage;
