"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Eye,
  Info,
  Loader2,
  Search,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { PoolAccount } from "@sdk/client.ts";
import { FEATURED_POOL_ADDRESS } from "@/lib/config";
import {
  formatShortTimestamp,
  formatTestUsdc,
  formatUsdNumber,
  shortenAddress,
} from "@/lib/format";
import { fetchAllPools, getPoolKindLabel, getPoolPhase } from "@/lib/pools";

interface PhoenixSuggestionResponse {
  symbol: string;
  marketPubkey: string;
  markPriceUsd: number;
  takeProfit: {
    symbol: string;
    subaccountIndex: number;
    takeProfitId: string;
    status: string;
    triggerPriceTicks: string;
    triggerPriceUsd: number;
    executionPriceTicks: string;
    side: string | null;
    source: "triggers" | "position";
  } | null;
  suggestedTargetUsd: number;
  suggestedTargetPrice: string;
  builderCode: "PHOENIX_PLUGIN";
  reason: string;
  error?: string;
}

export default function PhoenixPluginPage() {
  const router = useRouter();
  const { connection } = useConnection();

  const [pools, setPools] = useState<PoolAccount[]>([]);
  const [selectedPoolAddress, setSelectedPoolAddress] = useState<string>(
    FEATURED_POOL_ADDRESS,
  );
  const [suggestion, setSuggestion] = useState<PhoenixSuggestionResponse | null>(
    null,
  );
  const [loadingSuggestion, setLoadingSuggestion] = useState(true);
  const [traderInput, setTraderInput] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Mock order ticket fields
  const [sizeSol, setSizeSol] = useState("10");
  const [leverage, setLeverage] = useState("5");
  const [takeProfitInput, setTakeProfitInput] = useState("");
  const [userEditedTp, setUserEditedTp] = useState(false);
  const [launchingPool, setLaunchingPool] = useState(false);

  const loadPools = useCallback(async () => {
    try {
      const list = await fetchAllPools(connection);
      setPools(list);
      const nowSecs = Math.floor(Date.now() / 1000);
      const openPools = list.filter((p) => getPoolPhase(p, nowSecs) === "open");
      const featured = openPools.find(
        (p) => p.address.toBase58() === FEATURED_POOL_ADDRESS,
      );
      if (featured) {
        setSelectedPoolAddress(featured.address.toBase58());
      } else if (openPools.length > 0) {
        setSelectedPoolAddress(openPools[0]!.address.toBase58());
      } else if (list.length > 0) {
        setSelectedPoolAddress(list[0]!.address.toBase58());
      }
    } catch {
      // keep default featured pool
    }
  }, [connection]);

  const fetchSuggestion = useCallback(
    async (trader?: string, forceUpdateTp = false) => {
      const url = trader
        ? `/api/phoenix/suggest?trader=${encodeURIComponent(trader)}`
        : "/api/phoenix/suggest";
      const res = await fetch(url);
      const data = (await res.json()) as PhoenixSuggestionResponse;
      if (!res.ok) {
        throw new Error(data.error || "Could not read Phoenix API.");
      }
      setSuggestion(data);
      if (forceUpdateTp || !userEditedTp) {
        if (data.takeProfit) {
          setTakeProfitInput(data.takeProfit.triggerPriceUsd.toFixed(2));
        } else {
          // Default mock SOL long take-profit at +5% above live mark
          setTakeProfitInput((data.markPriceUsd * 1.05).toFixed(2));
        }
      }
      return data;
    },
    [userEditedTp],
  );

  useEffect(() => {
    loadPools();
    setLoadingSuggestion(true);
    fetchSuggestion()
      .catch((err) => {
        setLookupError(
          err instanceof Error ? err.message : "Could not reach Phoenix API.",
        );
      })
      .finally(() => setLoadingSuggestion(false));
  }, [loadPools, fetchSuggestion]);

  async function handleReadTrader(e: React.FormEvent) {
    e.preventDefault();
    setLookupError(null);
    setLookupBusy(true);
    try {
      const trimmed = traderInput.trim();
      await fetchSuggestion(trimmed || undefined, true);
      setUserEditedTp(false);
    } catch (err) {
      setLookupError(
        err instanceof Error
          ? err.message
          : "Could not read take-profit for this wallet.",
      );
    } finally {
      setLookupBusy(false);
    }
  }

  async function handleAddToPool() {
    setLaunchingPool(true);
    setLookupError(null);
    const parsedTp = Number(takeProfitInput);
    try {
      // Run suggestPoolEntry so builderCode PHOENIX_PLUGIN and live Phoenix state are fresh
      const fresh = await fetchSuggestion(
        traderInput.trim() || undefined,
        false,
      );
      const chosenTarget =
        fresh.takeProfit && !userEditedTp
          ? fresh.suggestedTargetUsd
          : Number.isFinite(parsedTp) && parsedTp > 0
            ? parsedTp
            : fresh.suggestedTargetUsd;

      const qs = new URLSearchParams({
        target: chosenTarget.toFixed(2),
        builderCode: fresh.builderCode,
        source: "phoenix",
      });
      router.push(`/pools/${selectedPoolAddress}?${qs.toString()}`);
    } catch (err) {
      if (Number.isFinite(parsedTp) && parsedTp > 0) {
        const qs = new URLSearchParams({
          target: parsedTp.toFixed(2),
          builderCode: "PHOENIX_PLUGIN",
          source: "phoenix",
        });
        router.push(`/pools/${selectedPoolAddress}?${qs.toString()}`);
        return;
      }
      setLookupError(
        err instanceof Error
          ? err.message
          : "Could not prepare pool entry suggestion.",
      );
      setLaunchingPool(false);
    }
  }

  const markUsd = suggestion?.markPriceUsd ?? null;
  const mockNotional = useMemo(() => {
    const size = Number(sizeSol);
    if (!markUsd || !Number.isFinite(size) || size <= 0) return null;
    return size * markUsd;
  }, [sizeSol, markUsd]);

  const mockEstimatedProfit = useMemo(() => {
    const size = Number(sizeSol);
    const tp = Number(takeProfitInput);
    if (
      !markUsd ||
      !Number.isFinite(size) ||
      size <= 0 ||
      !Number.isFinite(tp) ||
      tp <= 0
    ) {
      return null;
    }
    return (tp - markUsd) * size;
  }, [sizeSol, takeProfitInput, markUsd]);

  const openPools = useMemo(() => {
    const nowSecs = Math.floor(Date.now() / 1000);
    return pools.filter((p) => getPoolPhase(p, nowSecs) === "open");
  }, [pools]);

  return (
    <div className="space-y-6">
      {/* Mock integration banner */}
      <section className="rounded-2xl border border-amber-200 bg-warm-light/80 p-4 text-sm text-amber-950">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-warm" />
          <div>
            <p className="font-semibold">
              Mock Phoenix Perps Integration (read-only)
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">
              This order panel is a mock exchange interface showing how any
              perpetuals venue can plug into Precision Pools. Nothing is signed
              or submitted to Phoenix mainnet. The live SOL mark price and
              optional trader take-profit lookup below are read-only calls to{" "}
              <code className="rounded bg-white/70 px-1 py-0.5 font-mono">
                perp-api.phoenix.trade
              </code>
              .
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Mock Perps Order Panel */}
        <section className="min-w-0 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
                <TrendingUp className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-semibold text-ink">
                    SOL-PERP Long
                  </h1>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                    Mock order panel
                  </span>
                </div>
                <p className="text-xs text-muted">
                  Simulated Phoenix perps ticket with live mainnet mark price
                </p>
              </div>
            </div>

            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wide text-muted">
                Live SOL mark
              </p>
              <p className="font-mono text-lg font-semibold tabular-nums text-ink">
                {loadingSuggestion || markUsd === null
                  ? "Loading..."
                  : formatUsdNumber(markUsd)}
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mock-size"
                className="text-xs font-medium text-ink"
              >
                Position size (SOL)
              </label>
              <input
                id="mock-size"
                type="text"
                inputMode="decimal"
                value={sizeSol}
                onChange={(e) => setSizeSol(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-line bg-canvas/40 px-3 py-2.5 font-mono text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="mock-leverage"
                className="text-xs font-medium text-ink"
              >
                Leverage
              </label>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {["2", "5", "10", "20"].map((lev) => (
                  <button
                    key={lev}
                    type="button"
                    onClick={() => setLeverage(lev)}
                    className={`rounded-xl border py-2.5 font-mono text-xs font-medium transition ${
                      leverage === lev
                        ? "border-accent bg-accent-light/50 text-accent-dark"
                        : "border-line bg-canvas/40 text-muted hover:text-ink"
                    }`}
                  >
                    {lev}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between">
              <label
                htmlFor="mock-tp"
                className="text-xs font-medium text-ink"
              >
                Take-profit target (USD)
              </label>
              {markUsd !== null && (
                <div className="flex items-center gap-2 text-xs">
                  {[
                    { label: "+3%", mult: 1.03 },
                    { label: "+5%", mult: 1.05 },
                    { label: "+10%", mult: 1.1 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setTakeProfitInput((markUsd * preset.mult).toFixed(2));
                        setUserEditedTp(true);
                      }}
                      className="font-mono text-accent hover:underline"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-muted">
                $
              </span>
              <input
                id="mock-tp"
                type="text"
                inputMode="decimal"
                value={takeProfitInput}
                onChange={(e) => {
                  setTakeProfitInput(e.target.value);
                  setUserEditedTp(true);
                }}
                placeholder="72.50"
                className="w-full rounded-xl border border-line bg-canvas/40 py-2.5 pl-7 pr-3 font-mono text-sm font-semibold text-ink focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>
          </div>

          {/* Mock position summary */}
          <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl border border-line bg-canvas/60 p-3.5 text-xs">
            <div>
              <p className="text-muted">Notional</p>
              <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                {mockNotional !== null ? formatUsdNumber(mockNotional) : "..."}
              </p>
            </div>
            <div>
              <p className="text-muted">Est. margin ({leverage}x)</p>
              <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                {mockNotional !== null
                  ? formatUsdNumber(mockNotional / Number(leverage || 1))
                  : "..."}
              </p>
            </div>
            <div>
              <p className="text-muted">PnL at take-profit</p>
              <p
                className={`mt-0.5 font-mono font-semibold tabular-nums ${
                  mockEstimatedProfit !== null && mockEstimatedProfit >= 0
                    ? "text-emerald-700"
                    : "text-warm"
                }`}
              >
                {mockEstimatedProfit !== null
                  ? `${mockEstimatedProfit >= 0 ? "+" : ""}${formatUsdNumber(mockEstimatedProfit)}`
                  : "..."}
              </p>
            </div>
          </div>

          {/* Precision pool plug-in callout */}
          <div className="mt-5 rounded-2xl border border-accent/30 bg-accent-light/30 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent-dark">
                  <Sparkles className="h-3.5 w-3.5" />
                  Precision Pool Plug-in
                </p>
                <p className="mt-1 text-sm text-ink">
                  Already have a SOL take-profit? Stake test USDC on that exact
                  number in Friday&apos;s precision pool. Closer earns more.
                </p>
              </div>
            </div>

            {openPools.length > 0 && (
              <div className="mt-3">
                <label
                  htmlFor="pool-select"
                  className="text-[11px] font-medium text-muted"
                >
                  Destination devnet pool
                </label>
                <select
                  id="pool-select"
                  value={selectedPoolAddress}
                  onChange={(e) => setSelectedPoolAddress(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                >
                  {openPools.map((p) => (
                    <option key={p.address.toBase58()} value={p.address.toBase58()}>
                      {getPoolKindLabel(p)} ({shortenAddress(p.address.toBase58(), 5)})
                      {" | "}Settles {formatShortTimestamp(p.settleTs)}
                      {" | "}Pot {formatTestUsdc(p.totalStake)} test USDC
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-muted">
                Prefills builder code{" "}
                <code className="rounded bg-surface px-1.5 py-0.5 font-mono font-semibold text-ink">
                  PHOENIX_PLUGIN
                </code>
              </div>

              <button
                type="button"
                onClick={handleAddToPool}
                disabled={launchingPool || loadingSuggestion}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white transition hover:bg-accent-dark disabled:opacity-50"
              >
                {launchingPool ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparing entry...
                  </>
                ) : (
                  <>
                    Add to Friday&apos;s precision pool
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Read-only real Phoenix take-profit lookup */}
        <section className="min-w-0 space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-accent" />
              <h2 className="text-base font-semibold text-ink">
                Read a real Phoenix take-profit
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Paste any Solana wallet address to query Phoenix mainnet
              (read-only) via <code className="font-mono text-ink">suggestPoolEntry</code>.
              If an active SOL take-profit trigger exists, it loads directly
              into the panel.
            </p>

            <form onSubmit={handleReadTrader} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="phoenix-wallet"
                  className="text-xs font-medium text-ink"
                >
                  Solana wallet address (optional)
                </label>
                <input
                  id="phoenix-wallet"
                  type="text"
                  value={traderInput}
                  onChange={(e) => setTraderInput(e.target.value)}
                  placeholder="Paste a mainnet Solana address..."
                  className="mt-1.5 w-full rounded-xl border border-line bg-canvas/40 px-3 py-2.5 font-mono text-xs text-ink placeholder:text-muted/60 focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={lookupBusy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink transition hover:border-accent/40 hover:bg-surface disabled:opacity-50"
              >
                {lookupBusy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Reading Phoenix state...
                  </>
                ) : (
                  <>
                    <Search className="h-3.5 w-3.5 text-accent" />
                    Read Phoenix take-profit
                  </>
                )}
              </button>
            </form>

            {lookupError && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-warm-light p-3 text-xs text-amber-950">
                {lookupError}
              </div>
            )}

            {suggestion && (
              <div className="mt-4 space-y-3 rounded-xl border border-line bg-canvas/60 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-ink">
                    SDK suggestion output
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-accent">
                    <Activity className="h-3 w-3" />
                    {suggestion.symbol}
                  </span>
                </div>
                <p className="leading-relaxed text-muted">{suggestion.reason}</p>

                {suggestion.takeProfit ? (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-950">
                    <div className="flex items-center gap-1.5 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                      Active Phoenix take-profit found
                    </div>
                    <dl className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px]">
                      <div>
                        <dt className="text-emerald-800/80">Trigger price</dt>
                        <dd className="font-semibold">
                          {formatUsdNumber(suggestion.takeProfit.triggerPriceUsd)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-emerald-800/80">Trigger ID</dt>
                        <dd>{suggestion.takeProfit.takeProfitId || "Active"}</dd>
                      </div>
                      <div>
                        <dt className="text-emerald-800/80">Status</dt>
                        <dd>{suggestion.takeProfit.status}</dd>
                      </div>
                      <div>
                        <dt className="text-emerald-800/80">Subaccount</dt>
                        <dd>#{suggestion.takeProfit.subaccountIndex}</dd>
                      </div>
                    </dl>
                  </div>
                ) : (
                  <div className="flex items-center justify-between border-t border-line pt-2.5 font-mono text-[11px]">
                    <span className="text-muted">Fallback target (mark)</span>
                    <span className="font-semibold text-ink">
                      {formatUsdNumber(suggestion.suggestedTargetUsd)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-line pt-2.5 font-mono text-[11px]">
                  <span className="text-muted">Builder code</span>
                  <span className="font-semibold text-ink">
                    {suggestion.builderCode}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <h3 className="text-sm font-semibold text-ink">
              How exchange plug-ins work
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Precision Pools never touches perpetuals margin, orders, or
              liquidations. An exchange simply passes the trader&apos;s target
              price into the pool entry and records its 16-byte{" "}
              <code className="font-mono text-ink">builder_code</code> on chain
              so attribution is verifiable from day one.
            </p>
            <Link
              href="/"
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              Browse all devnet pools
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
