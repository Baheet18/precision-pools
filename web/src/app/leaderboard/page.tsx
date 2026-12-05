"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { Award, ExternalLink, RefreshCw, Trophy, Users } from "lucide-react";
import type { EntryAccount, PoolAccount } from "@sdk/client.ts";
import { explorerAccountUrl } from "@/lib/config";
import {
  formatTestUsdc,
  formatUsdFrom1e8,
  shortenAddress,
} from "@/lib/format";
import {
  computeEntrySettlementMetrics,
  fetchAllEntries,
  fetchAllPools,
} from "@/lib/pools";

interface TraderLeaderboardRow {
  wallet: string;
  settledPools: number;
  avgClosenessPct: number;
  avgZ: number;
  exactBandHits: number;
  totalStaked: bigint;
  totalPayout: bigint;
}

export default function LeaderboardPage() {
  const { connection } = useConnection();
  const { publicKey } = useWallet();

  const [pools, setPools] = useState<PoolAccount[]>([]);
  const [entries, setEntries] = useState<EntryAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allPools, allEntries] = await Promise.all([
        fetchAllPools(connection),
        fetchAllEntries(connection),
      ]);
      setPools(allPools);
      setEntries(allEntries);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load leaderboard data from Solana devnet.",
      );
    } finally {
      setLoading(false);
    }
  }, [connection]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { rankedTraders, settledPoolCount, activeEntriesList } = useMemo(() => {
    const poolMap = new Map<string, PoolAccount>();
    for (const p of pools) poolMap.set(p.address.toBase58(), p);

    const entriesByPool = new Map<string, EntryAccount[]>();
    for (const e of entries) {
      const key = e.pool.toBase58();
      const list = entriesByPool.get(key) ?? [];
      list.push(e);
      entriesByPool.set(key, list);
    }

    const settledPools = pools.filter((p) => p.isSettled && p.settledPrice > 0n);

    const agg = new Map<
      string,
      {
        count: number;
        closenessSum: number;
        zSum: number;
        exactHits: number;
        staked: bigint;
        payout: bigint;
      }
    >();

    for (const pool of settledPools) {
      const poolEntries = entriesByPool.get(pool.address.toBase58()) ?? [];
      for (const entry of poolEntries) {
        const metrics = computeEntrySettlementMetrics(pool, entry, poolEntries);
        if (!metrics || metrics.isRefund) continue;
        const key = entry.user.toBase58();
        const prev = agg.get(key) ?? {
          count: 0,
          closenessSum: 0,
          zSum: 0,
          exactHits: 0,
          staked: 0n,
          payout: 0n,
        };
        prev.count += 1;
        prev.closenessSum += metrics.closenessPct;
        prev.zSum += metrics.zNumber;
        if (metrics.inExactBand) prev.exactHits += 1;
        prev.staked += entry.stake;
        prev.payout += metrics.payoutBaseUnits;
        agg.set(key, prev);
      }
    }

    const rows: TraderLeaderboardRow[] = Array.from(agg.entries())
      .map(([wallet, s]) => ({
        wallet,
        settledPools: s.count,
        avgClosenessPct: s.closenessSum / s.count,
        avgZ: s.zSum / s.count,
        exactBandHits: s.exactHits,
        totalStaked: s.staked,
        totalPayout: s.payout,
      }))
      .sort((a, b) => {
        if (b.avgClosenessPct !== a.avgClosenessPct) {
          return b.avgClosenessPct - a.avgClosenessPct;
        }
        if (a.avgZ !== b.avgZ) return a.avgZ - b.avgZ;
        return b.settledPools - a.settledPools;
      });

    const activeList = entries
      .map((entry) => ({
        entry,
        pool: poolMap.get(entry.pool.toBase58()) ?? null,
      }))
      .filter((item) => item.pool && !item.pool.isSettled && !item.pool.refundEnabled)
      .sort((a, b) => (b.entry.stake > a.entry.stake ? 1 : -1));

    return {
      rankedTraders: rows,
      settledPoolCount: settledPools.length,
      activeEntriesList: activeList,
    };
  }, [pools, entries]);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-accent" />
              <h1 className="text-xl font-semibold text-ink sm:text-2xl">
                Closeness Leaderboard
              </h1>
            </div>
            <p className="mt-1 text-sm text-muted">
              Traders ranked by average closeness across settled Solana devnet
              pools. Closer earns more.
            </p>
          </div>

          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-muted hover:text-ink sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh devnet
          </button>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-5">
          <div className="rounded-xl bg-canvas/70 px-4 py-3">
            <p className="text-xs text-muted">Settled pools</p>
            <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-ink">
              {loading ? "..." : settledPoolCount}
            </p>
          </div>
          <div className="rounded-xl bg-canvas/70 px-4 py-3">
            <p className="text-xs text-muted">Ranked traders</p>
            <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-ink">
              {loading ? "..." : rankedTraders.length}
            </p>
          </div>
          <div className="rounded-xl bg-canvas/70 px-4 py-3">
            <p className="text-xs text-muted">Open entries</p>
            <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-ink">
              {loading ? "..." : activeEntriesList.length}
            </p>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-warm-light p-4 text-sm text-amber-950">
          {error}
        </div>
      )}

      {/* Ranked settled traders */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <h2 className="text-base font-semibold text-ink">
            Settled pool rankings
          </h2>
          <p className="text-xs text-muted">
            Average closeness is mean exp(-z) across all settled pools, computed
            with the SDK fixed-point maths mirror.
          </p>
        </div>

        {loading ? (
          <div className="p-6">
            <div className="h-32 animate-pulse rounded-xl bg-canvas" />
          </div>
        ) : rankedTraders.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Award className="mx-auto h-8 w-8 text-muted/60" />
            <p className="mt-3 text-sm font-medium text-ink">
              No pools have settled on devnet yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
              Once a pool settles with a Pyth price via the server-side script,
              every entrant&apos;s closeness score and payout automatically
              appear here.
            </p>
            <Link
              href="/"
              className="mt-4 inline-flex items-center rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-dark"
            >
              View active pools
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-canvas/50 text-[11px] uppercase tracking-wide text-muted">
                  <th className="px-5 py-3 font-medium sm:px-6">Rank</th>
                  <th className="px-4 py-3 font-medium">Trader</th>
                  <th className="px-4 py-3 font-medium">Avg closeness</th>
                  <th className="px-4 py-3 font-medium">Avg distance (z)</th>
                  <th className="px-4 py-3 font-medium">1.5x exact hits</th>
                  <th className="px-4 py-3 font-medium">Pools</th>
                  <th className="px-5 py-3 font-medium sm:px-6">
                    Total payout (test USDC)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rankedTraders.map((row, index) => {
                  const isMe = publicKey
                    ? row.wallet === publicKey.toBase58()
                    : false;
                  return (
                    <tr
                      key={row.wallet}
                      className={isMe ? "bg-accent-light/25" : "hover:bg-canvas/40"}
                    >
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold sm:px-6">
                        #{index + 1}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <a
                            href={explorerAccountUrl(row.wallet)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs text-ink hover:text-accent hover:underline"
                          >
                            {shortenAddress(row.wallet, 5)}
                            <ExternalLink className="h-3 w-3 opacity-60" />
                          </a>
                          {isMe && (
                            <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-medium text-white">
                              You
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold tabular-nums text-accent-dark">
                        {row.avgClosenessPct.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-ink">
                        {row.avgZ.toFixed(2)} sigma
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-ink">
                        {row.exactBandHits}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-muted">
                        {row.settledPools}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold tabular-nums text-ink sm:px-6">
                        {formatTestUsdc(row.totalPayout)} test USDC
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Active entries awaiting settlement */}
      {activeEntriesList.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface shadow-card">
          <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-accent" />
              <div>
                <h2 className="text-base font-semibold text-ink">
                  Active devnet entries awaiting settlement
                </h2>
                <p className="text-xs text-muted">
                  Live on-chain targets that will enter the leaderboard once
                  their pools settle.
                </p>
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-canvas/50 text-[11px] uppercase tracking-wide text-muted">
                  <th className="px-5 py-3 font-medium sm:px-6">Trader</th>
                  <th className="px-4 py-3 font-medium">Pool</th>
                  <th className="px-4 py-3 font-medium">Target</th>
                  <th className="px-4 py-3 font-medium">Stake</th>
                  <th className="px-5 py-3 font-medium sm:px-6">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {activeEntriesList.map(({ entry, pool }) => (
                  <tr
                    key={entry.address.toBase58()}
                    className="hover:bg-canvas/40"
                  >
                    <td className="px-5 py-3 font-mono text-xs text-ink sm:px-6">
                      {shortenAddress(entry.user.toBase58(), 5)}
                    </td>
                    <td className="px-4 py-3">
                      {pool && (
                        <Link
                          href={`/pools/${pool.address.toBase58()}`}
                          className="font-mono text-xs text-accent hover:underline"
                        >
                          {shortenAddress(pool.address.toBase58(), 5)}
                        </Link>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-medium tabular-nums text-ink">
                      {formatUsdFrom1e8(entry.targetPrice)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-ink">
                      {formatTestUsdc(entry.stake)} test USDC
                    </td>
                    <td className="px-5 py-3 sm:px-6">
                      <span className="rounded-md border border-line bg-canvas px-2 py-0.5 font-mono text-[11px] text-muted">
                        {entry.builderCode || "DIRECT"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
