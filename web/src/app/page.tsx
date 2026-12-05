"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import {
  Activity,
  ArrowRight,
  Clock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { EntryAccount, PoolAccount } from "@sdk/client.ts";
import { CreatePoolModal } from "@/components/CreatePoolModal";
import { StatusBadge } from "@/components/StatusBadge";
import { WorkedExampleCard } from "@/components/WorkedExampleCard";
import { feedAssetLabel } from "@/lib/config";
import {
  formatCountdown,
  formatShortTimestamp,
  formatSigmaPercent,
  formatTestUsdc,
  formatUsdNumber,
  shortenAddress,
} from "@/lib/format";
import {
  computePoolSignal,
  fetchAllEntries,
  fetchAllPools,
  getPoolKindLabel,
  getPoolPhase,
} from "@/lib/pools";

type FilterTab = "active" | "settled" | "refund" | "all";

function formatExpiryDay(tsSecs: bigint): string {
  const d = new Date(Number(tsSecs) * 1000);
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export default function PoolsPage() {
  const { connection } = useConnection();
  const [pools, setPools] = useState<PoolAccount[]>([]);
  const [entries, setEntries] = useState<EntryAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterTab>("active");
  const [showEmptyPools, setShowEmptyPools] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [markUsd, setMarkUsd] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const loadPools = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [poolList, entryList] = await Promise.all([
        fetchAllPools(connection),
        fetchAllEntries(connection),
      ]);
      setPools(poolList);
      setEntries(entryList);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load pools from Solana devnet.",
      );
    } finally {
      setLoading(false);
    }
  }, [connection]);

  const loadMark = useCallback(async () => {
    try {
      const res = await fetch("/api/phoenix/mark");
      if (!res.ok) return;
      const data = (await res.json()) as { priceUsd?: number };
      if (typeof data.priceUsd === "number") setMarkUsd(data.priceUsd);
    } catch {
      // ignore transient mark read errors
    }
  }, []);

  useEffect(() => {
    loadPools();
    loadMark();
  }, [loadPools, loadMark]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const nowSecs = Math.floor(nowMs / 1000);

  const entriesByPool = useMemo(() => {
    const map = new Map<string, EntryAccount[]>();
    for (const entry of entries) {
      const key = entry.pool.toBase58();
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }
    return map;
  }, [entries]);

  const featuredOpenPool = useMemo(() => {
    const openPools = pools.filter((p) => getPoolPhase(p, nowSecs) === "open");
    return openPools[0] ?? pools[0] ?? null;
  }, [pools, nowSecs]);

  const emptyActiveCount = useMemo(() => {
    return pools.filter((pool) => {
      const phase = getPoolPhase(pool, nowSecs);
      return (
        (phase === "open" || phase === "locked" || phase === "settling") &&
        pool.entryCount === 0
      );
    }).length;
  }, [pools, nowSecs]);

  const filteredPools = useMemo(() => {
    const byTab = pools.filter((pool) => {
      const phase = getPoolPhase(pool, nowSecs);
      if (filter === "all") return true;
      if (filter === "active") {
        return phase === "open" || phase === "locked" || phase === "settling";
      }
      if (filter === "settled") {
        return phase === "settled" || phase === "settled_scoring";
      }
      return (
        phase === "refund_open" ||
        phase === "refund_ready" ||
        phase === "awaiting_refund"
      );
    });

    if (filter === "active" && !showEmptyPools) {
      const nonEmpty = byTab.filter((p) => p.entryCount > 0);
      if (nonEmpty.length > 0) return nonEmpty;
    }
    return byTab;
  }, [pools, filter, showEmptyPools, nowSecs]);

  return (
    <div className="space-y-8">
      {/* Focused Precision Pools Hero + Interactive Payout Example */}
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-5 lg:col-span-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent-light/60 px-2.5 py-0.5 text-xs font-medium text-accent-dark">
                Solana Devnet &middot; Test USDC
              </span>
              {markUsd !== null && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-0.5 font-mono text-xs text-ink">
                  <Activity className="h-3 w-3 text-accent" />
                  SOL {formatUsdNumber(markUsd)}
                </span>
              )}
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl lg:leading-[1.12]">
                Call the exact price. Closer earns more.
              </h1>
              <p className="text-sm leading-relaxed text-muted sm:text-base">
                Precision Pools is an exact-price prediction pool on Solana.
                Pick the exact price where you expect an asset to settle at
                expiry and stake USDC on your target. When Pyth posts the
                settlement print, everyone in the pot is paid by accuracy: the
                closer your call lands, the larger your share.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {featuredOpenPool ? (
                <Link
                  href={`/pools/${featuredOpenPool.address.toBase58()}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white transition hover:bg-accent-dark"
                >
                  Enter live pool
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <a
                  href="#live-pools"
                  className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white transition hover:bg-accent-dark"
                >
                  Explore pools
                  <ArrowRight className="h-4 w-4" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm font-medium text-ink transition hover:border-accent/40 hover:bg-surface"
              >
                <Plus className="h-4 w-4 text-accent" />
                Open a test pool
              </button>
            </div>

            {/* 4-step flow */}
            <div className="grid grid-cols-2 gap-2 border-t border-line pt-4 text-xs sm:grid-cols-4">
              <div>
                <span className="font-mono font-semibold text-accent">01</span>
                <p className="mt-0.5 font-medium text-ink">Pick a pool</p>
                <p className="text-[11px] text-muted">Any supported asset</p>
              </div>
              <div>
                <span className="font-mono font-semibold text-accent">02</span>
                <p className="mt-0.5 font-medium text-ink">Set your price</p>
                <p className="text-[11px] text-muted">One exact target</p>
              </div>
              <div>
                <span className="font-mono font-semibold text-accent">03</span>
                <p className="mt-0.5 font-medium text-ink">Stake test USDC</p>
                <p className="text-[11px] text-muted">Locked before expiry</p>
              </div>
              <div>
                <span className="font-mono font-semibold text-accent">04</span>
                <p className="mt-0.5 font-medium text-ink">Claim payout</p>
                <p className="text-[11px] text-muted">Closer earns more</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <WorkedExampleCard liveMarkUsd={markUsd} />
          </div>
        </div>
      </section>

      {/* Live devnet pools */}
      <section id="live-pools" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-ink">Live pools</h2>
            <p className="text-xs text-muted">
              Select a pool to view where the crowd expects the price to settle
              and place your own exact call. SOL / USD is live on devnet first,
              with any Pyth price feed supported by the program.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                loadPools();
                loadMark();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium text-muted hover:text-ink"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-line bg-surface p-1">
            {(
              [
                { id: "active", label: "Open & active" },
                { id: "settled", label: "Settled" },
                { id: "refund", label: "Refund / Expired" },
                { id: "all", label: "All pools" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                  filter === tab.id
                    ? "bg-canvas text-ink shadow-sm"
                    : "text-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filter === "active" && emptyActiveCount > 0 && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={showEmptyPools}
                onChange={(e) => setShowEmptyPools(e.target.checked)}
                className="rounded border-line text-accent focus:ring-accent"
              />
              Show empty test pools ({emptyActiveCount})
            </label>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-amber-200 bg-warm-light p-4 text-sm text-amber-950">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-60 animate-pulse rounded-2xl border border-line bg-surface p-5"
              />
            ))}
          </div>
        ) : filteredPools.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
            <p className="text-sm font-medium text-ink">
              No pools match this filter on devnet right now.
            </p>
            <p className="mt-1 text-xs text-muted">
              Switch to &ldquo;All pools&rdquo; to inspect past runs, or open a
              fresh 3-minute test pool with your wallet.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredPools.map((pool) => {
              const phase = getPoolPhase(pool, nowSecs);
              const poolEntries = entriesByPool.get(pool.address.toBase58()) ?? [];
              const signal = computePoolSignal(poolEntries, 6);
              const lockCountdown = formatCountdown(pool.lockTs, nowMs);
              const settleCountdown = formatCountdown(pool.settleTs, nowMs);
              const kind = getPoolKindLabel(pool);
              const asset = feedAssetLabel(pool.pythFeedId);
              const baseTicker = asset.split(" ")[0] || "Asset";
              const title =
                kind === "3-minute demo"
                  ? `3-minute ${baseTicker} price pool`
                  : `${asset} expiry on ${formatExpiryDay(pool.settleTs)}`;

              const diffPct =
                signal.weightedMeanUsd !== null && markUsd !== null && markUsd > 0
                  ? ((signal.weightedMeanUsd - markUsd) / markUsd) * 100
                  : null;

              const ctaLabel =
                phase === "open"
                  ? "Enter pool"
                  : phase === "settled" || phase === "settled_scoring"
                    ? "View results & claim"
                    : phase === "refund_open" || phase === "refund_ready"
                      ? "View refund state"
                      : "Inspect pool";

              return (
                <Link
                  key={pool.address.toBase58()}
                  href={`/pools/${pool.address.toBase58()}`}
                  className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 shadow-card transition hover:border-accent/60"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-accent">
                          {asset} &middot; {kind}
                        </p>
                        <h3 className="mt-1 text-base font-semibold text-ink group-hover:text-accent">
                          {title}
                        </h3>
                      </div>
                      <StatusBadge phase={phase} />
                    </div>

                    {/* Crowd consensus strip */}
                    <div className="rounded-xl border border-line bg-canvas/60 px-4 py-3">
                      {signal.weightedMeanUsd !== null ? (
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <p className="text-[11px] text-muted">
                              Pool signal (weighted target)
                            </p>
                            <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-ink">
                              {formatUsdNumber(signal.weightedMeanUsd)}
                            </p>
                          </div>
                          {diffPct !== null && (
                            <span className="rounded-md bg-surface px-2 py-0.5 font-mono text-xs text-muted">
                              {diffPct >= 0 ? "+" : ""}
                              {diffPct.toFixed(1)}% vs live mark
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-muted">
                          No price targets staked yet. Enter first to set the
                          initial pool signal.
                        </p>
                      )}
                    </div>

                    {/* Scannable pool metrics */}
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-xl bg-canvas/50 px-3 py-2.5">
                        <p className="text-[11px] text-muted">Total staked</p>
                        <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
                          {formatTestUsdc(pool.totalStake)} test USDC
                        </p>
                      </div>
                      <div className="rounded-xl bg-canvas/50 px-3 py-2.5">
                        <p className="text-[11px] text-muted">Entries</p>
                        <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-sm font-semibold tabular-nums text-ink">
                          <Users className="h-3.5 w-3.5 text-muted" />
                          {pool.entryCount}{" "}
                          <span className="font-sans text-xs font-normal text-muted">
                            {pool.entryCount === 1 ? "wallet" : "wallets"}
                          </span>
                        </p>
                      </div>
                      <div className="rounded-xl bg-canvas/50 px-3 py-2.5">
                        <p className="text-[11px] text-muted">Lock countdown</p>
                        <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-ink">
                          <Clock className="h-3 w-3 text-accent" />
                          {lockCountdown}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-muted">
                          Locks {formatShortTimestamp(pool.lockTs)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-canvas/50 px-3 py-2.5">
                        <p className="text-[11px] text-muted">
                          Settlement countdown
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-ink">
                          {settleCountdown}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-muted">
                          Expiry {formatShortTimestamp(pool.settleTs)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3.5 text-xs">
                    <span className="font-mono text-[11px] text-muted">
                      {shortenAddress(pool.address.toBase58(), 4)} &middot;
                      sigma {formatSigmaPercent(pool.sigmaBps)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-accent group-hover:underline">
                      {ctaLabel}
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Protocol rules footer strip */}
      <section className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <ShieldCheck className="h-4 w-4 text-accent" />
            Five rules enforced on chain
          </div>
          <Link
            href="/phoenix"
            className="text-xs font-medium text-accent hover:underline"
          >
            Building an exchange integration? View Phoenix plug-in demo &rarr;
          </Link>
        </div>
        <div className="mt-3 grid gap-3 text-xs leading-relaxed text-muted sm:grid-cols-2 lg:grid-cols-5">
          <p>
            <strong className="font-medium text-ink">Tight 30s window:</strong>{" "}
            Settlement only accepts a verified Pyth print published within 30
            seconds of expiry.
          </p>
          <p>
            <strong className="font-medium text-ink">One entry per wallet:</strong>{" "}
            Each address submits one exact target per pool so nobody can cover
            the whole curve.
          </p>
          <p>
            <strong className="font-medium text-ink">Early lock window:</strong>{" "}
            Entries lock before expiry so no one can snipe the final settlement
            price.
          </p>
          <p>
            <strong className="font-medium text-ink">Zero protocol fee:</strong>{" "}
            100% of staked test USDC is distributed back to entrants weighted by
            closeness.
          </p>
          <p>
            <strong className="font-medium text-ink">Automatic refund valve:</strong>{" "}
            If no Pyth price lands inside the 30 second window, full refunds
            unlock 5 minutes later.
          </p>
        </div>
      </section>

      <CreatePoolModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={loadPools}
      />
    </div>
  );
}
