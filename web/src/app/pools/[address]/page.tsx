"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import {
  Activity,
  ArrowLeft,
  Clock,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import type { EntryAccount, PoolAccount } from "@sdk/client.ts";
import { EnterPoolForm } from "@/components/EnterPoolForm";
import { EntryList } from "@/components/EntryList";
import { PoolSignalChart } from "@/components/PoolSignalChart";
import { SettlementPanel } from "@/components/SettlementPanel";
import { StatusBadge } from "@/components/StatusBadge";
import { explorerAccountUrl, feedAssetLabel } from "@/lib/config";
import {
  formatCountdown,
  formatSigmaPercent,
  formatTestUsdc,
  formatUsdNumber,
  formatUtcTimestamp,
  shortenAddress,
} from "@/lib/format";
import {
  fetchPoolByAddress,
  fetchPoolEntries,
  getPoolKindLabel,
  getPoolPhase,
} from "@/lib/pools";

function PoolPageContent() {
  const params = useParams<{ address: string }>();
  const searchParams = useSearchParams();
  const { connection } = useConnection();

  const poolAddress = params?.address || "";
  const prefillTarget = searchParams.get("target") || undefined;
  const prefillBuilderCode = searchParams.get("builderCode") || undefined;
  const fromPhoenix = searchParams.get("source") === "phoenix";

  const [pool, setPool] = useState<PoolAccount | null>(null);
  const [entries, setEntries] = useState<EntryAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveMarkUsd, setLiveMarkUsd] = useState<number | null>(null);
  const [markSlot, setMarkSlot] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadPoolData = useCallback(async () => {
    if (!poolAddress) return;
    setLoading(true);
    setError(null);
    try {
      const fetched = await fetchPoolByAddress(connection, poolAddress);
      if (!fetched) {
        setError("Pool account was not found on Solana devnet.");
        setPool(null);
        setEntries([]);
        return;
      }
      const list = await fetchPoolEntries(connection, fetched.address);
      setPool(fetched);
      setEntries(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load this pool from Solana devnet.",
      );
    } finally {
      setLoading(false);
    }
  }, [connection, poolAddress]);

  const loadMark = useCallback(async () => {
    try {
      const res = await fetch("/api/phoenix/mark");
      if (!res.ok) return;
      const data = (await res.json()) as { priceUsd?: number; slot?: number };
      if (typeof data.priceUsd === "number") setLiveMarkUsd(data.priceUsd);
      if (typeof data.slot === "number") setMarkSlot(data.slot);
    } catch {
      // Keep previous mark
    }
  }, []);

  useEffect(() => {
    loadPoolData();
    loadMark();
    const markTimer = setInterval(loadMark, 15_000);
    return () => clearInterval(markTimer);
  }, [loadPoolData, loadMark]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  if (loading && !pool) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-2xl border border-line bg-surface" />
        <div className="h-64 animate-pulse rounded-2xl border border-line bg-surface" />
      </div>
    );
  }

  if (error || !pool) {
    return (
      <div className="space-y-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to pools
        </Link>
        <div className="rounded-2xl border border-amber-200 bg-warm-light p-6 text-sm text-amber-950">
          {error || "Pool not found."}
        </div>
      </div>
    );
  }

  const nowSecs = Math.floor(nowMs / 1000);
  const phase = getPoolPhase(pool, nowSecs);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          All pools
        </Link>
        <button
          type="button"
          onClick={() => {
            loadPoolData();
            loadMark();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Pool header */}
      <section className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold text-ink sm:text-2xl">
                {feedAssetLabel(pool.pythFeedId)} Precision Pool
              </h1>
              <span className="rounded-md border border-line bg-canvas px-2 py-0.5 text-xs font-medium text-muted">
                {getPoolKindLabel(pool)}
              </span>
              <StatusBadge phase={phase} />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              <a
                href={explorerAccountUrl(pool.address)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono hover:text-accent hover:underline"
              >
                Pool {shortenAddress(pool.address.toBase58(), 6)}
                <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={explorerAccountUrl(pool.usdcMint)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono hover:text-accent hover:underline"
              >
                Test USDC mint {shortenAddress(pool.usdcMint.toBase58(), 5)}
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          {/* Live SOL mark price card */}
          <div className="rounded-xl border border-line bg-canvas/70 px-4 py-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">
              <Activity className="h-3.5 w-3.5 text-accent" />
              Live SOL mark (Phoenix)
            </div>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
              {liveMarkUsd !== null ? formatUsdNumber(liveMarkUsd) : "Loading..."}
            </p>
            {markSlot !== null && (
              <p className="mt-0.5 font-mono text-[11px] text-muted">
                Mainnet read, slot {markSlot.toLocaleString("en-GB")}
              </p>
            )}
          </div>
        </div>

        {/* Key pool parameters & countdowns */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-5 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl bg-canvas/60 px-3.5 py-2.5">
            <p className="text-[11px] text-muted">Total pot</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
              {formatTestUsdc(pool.totalStake)} test USDC
            </p>
          </div>
          <div className="rounded-xl bg-canvas/60 px-3.5 py-2.5">
            <p className="text-[11px] text-muted">Entries</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
              {pool.entryCount}
            </p>
          </div>
          <div className="rounded-xl bg-canvas/60 px-3.5 py-2.5">
            <p className="text-[11px] text-muted">Lock countdown</p>
            <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-sm font-semibold tabular-nums text-ink">
              <Clock className="h-3.5 w-3.5 text-accent" />
              {formatCountdown(pool.lockTs, nowMs)}
            </p>
            <p className="mt-0.5 text-[10px] text-muted">
              {formatUtcTimestamp(pool.lockTs)}
            </p>
          </div>
          <div className="rounded-xl bg-canvas/60 px-3.5 py-2.5">
            <p className="text-[11px] text-muted">Settlement</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
              {formatCountdown(pool.settleTs, nowMs)}
            </p>
            <p className="mt-0.5 text-[10px] text-muted">
              {formatUtcTimestamp(pool.settleTs)}
            </p>
          </div>
          <div className="rounded-xl bg-canvas/60 px-3.5 py-2.5">
            <p className="text-[11px] text-muted">Volatility (sigma)</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
              {formatSigmaPercent(pool.sigmaBps)}
            </p>
            <p className="mt-0.5 text-[10px] text-muted">{pool.sigmaBps} bps</p>
          </div>
          <div className="rounded-xl bg-canvas/60 px-3.5 py-2.5">
            <p className="text-[11px] text-muted">Exact band bonus</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
              {(pool.bonusMultiplierBps / 10_000).toFixed(1)}x
            </p>
            <p className="mt-0.5 text-[10px] text-muted">
              within {(pool.exactBandBps / 10_000).toFixed(2)} sigma
            </p>
          </div>
        </div>
      </section>

      {/* Settlement / Refund panel */}
      <SettlementPanel
        pool={pool}
        entries={entries}
        nowMs={nowMs}
        onUpdated={loadPoolData}
      />

      {/* Main grid: signal + entries on left, enter form + maths on right */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <PoolSignalChart
            pool={pool}
            entries={entries}
            liveMarkUsd={liveMarkUsd}
          />
          <EntryList pool={pool} entries={entries} />
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-5">
          <EnterPoolForm
            pool={pool}
            entries={entries}
            liveMarkUsd={liveMarkUsd}
            prefillTarget={prefillTarget}
            prefillBuilderCode={prefillBuilderCode}
            fromPhoenix={fromPhoenix}
            onEntered={loadPoolData}
          />

          <section className="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <h3 className="text-sm font-semibold text-ink">
              How payouts work (closer earns more)
            </h3>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-muted">
              <li>
                <span className="font-mono font-medium text-ink">
                  1. z = |ln(target) - ln(settlement)| / sigma
                </span>
                <span className="block">
                  Distance from the Pyth print, normalised by the pool&apos;s
                  log-volatility.
                </span>
              </li>
              <li>
                <span className="font-mono font-medium text-ink">
                  2. score = exp(-z) * bonus
                </span>
                <span className="block">
                  Targets within {(pool.exactBandBps / 10_000).toFixed(2)} sigma
                  receive a {(pool.bonusMultiplierBps / 10_000).toFixed(1)}x
                  bonus. Protocol fee is 0%.
                </span>
              </li>
              <li>
                <span className="font-mono font-medium text-ink">
                  3. payout = pot * (stake * score) / total_weight
                </span>
                <span className="block">
                  Every division floors in fixed-point integer arithmetic so the
                  pot is always solvent.
                </span>
              </li>
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function PoolPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-32 animate-pulse rounded-2xl border border-line bg-surface" />
          <div className="h-64 animate-pulse rounded-2xl border border-line bg-surface" />
        </div>
      }
    >
      <PoolPageContent />
    </Suspense>
  );
}
