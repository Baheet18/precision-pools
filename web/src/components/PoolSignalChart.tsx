"use client";

import { useMemo, useState } from "react";
import type { EntryAccount, PoolAccount } from "@sdk/client.ts";
import { price1e8ToUsd } from "@sdk/math.ts";
import { formatTestUsdc, formatUsdNumber } from "@/lib/format";
import { computePoolSignal } from "@/lib/pools";

interface PoolSignalChartProps {
  pool: PoolAccount;
  entries: EntryAccount[];
  liveMarkUsd: number | null;
}

export function PoolSignalChart({
  pool,
  entries,
  liveMarkUsd,
}: PoolSignalChartProps) {
  const signal = useMemo(() => computePoolSignal(entries, 10), [entries]);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const settledUsd =
    pool.isSettled && pool.settledPrice > 0n
      ? Number(price1e8ToUsd(pool.settledPrice))
      : null;

  // Compute exact band bounds around settlement price: exp(+- exactBand * sigma)
  const exactBandRange = useMemo(() => {
    if (!settledUsd) return null;
    const sigma = pool.sigmaBps / 10_000;
    const band = (pool.exactBandBps / 10_000) * sigma;
    return {
      low: settledUsd * Math.exp(-band),
      high: settledUsd * Math.exp(band),
    };
  }, [settledUsd, pool.sigmaBps, pool.exactBandBps]);

  const maxShare = Math.max(
    1,
    ...signal.buckets.map((b) => b.shareOfPot),
  );

  // Domain for reference marker positioning
  const domain = useMemo(() => {
    const values: number[] = [];
    if (signal.minTargetUsd !== null) values.push(signal.minTargetUsd);
    if (signal.maxTargetUsd !== null) values.push(signal.maxTargetUsd);
    if (liveMarkUsd !== null) values.push(liveMarkUsd);
    if (settledUsd !== null) values.push(settledUsd);
    if (values.length === 0) return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max(0.5, (max - min) * 0.12);
    return { min: min - pad, max: max + pad };
  }, [signal.minTargetUsd, signal.maxTargetUsd, liveMarkUsd, settledUsd]);

  function pctPos(value: number): number {
    if (!domain || domain.max <= domain.min) return 50;
    const raw = ((value - domain.min) / (domain.max - domain.min)) * 100;
    return Math.max(2, Math.min(98, raw));
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-ink">Pool signal</h2>
          <p className="mt-0.5 text-sm text-muted">
            Where staked test USDC expects SOL to settle at expiry.
          </p>
        </div>
        {signal.weightedMeanUsd !== null && (
          <div className="flex flex-wrap gap-3 text-xs">
            <div className="rounded-lg border border-line bg-canvas/70 px-3 py-1.5">
              <span className="text-muted">Weighted mean </span>
              <span className="font-mono font-semibold tabular-nums text-ink">
                {formatUsdNumber(signal.weightedMeanUsd)}
              </span>
            </div>
            {signal.weightedMedianUsd !== null && (
              <div className="rounded-lg border border-line bg-canvas/70 px-3 py-1.5">
                <span className="text-muted">Median </span>
                <span className="font-mono font-semibold tabular-nums text-ink">
                  {formatUsdNumber(signal.weightedMedianUsd)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-line bg-canvas/50 px-4 py-8 text-center">
          <p className="text-sm font-medium text-ink">No price targets staked yet</p>
          <p className="mt-1 text-xs text-muted">
            Once traders stake test USDC, the distribution of targets appears here.
          </p>
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {/* Distribution bar chart */}
          {signal.buckets.length === 1 ? (
            <div className="rounded-xl border border-line bg-canvas/60 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted">Single consensus target</span>
                <span className="font-mono font-semibold tabular-nums text-ink">
                  {formatUsdNumber(signal.buckets[0]!.midPrice)}
                </span>
              </div>
              <div className="mt-2.5 h-3 w-full overflow-hidden rounded-full bg-line/70">
                <div className="h-full w-full rounded-full bg-accent" />
              </div>
              <p className="mt-2 text-xs text-muted">
                {signal.buckets[0]!.entryCount}{" "}
                {signal.buckets[0]!.entryCount === 1 ? "entry" : "entries"} staking{" "}
                <span className="font-mono text-ink">
                  {formatTestUsdc(signal.buckets[0]!.totalStakeBaseUnits)} test USDC
                </span>
                . Add another target to spread the distribution.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-line bg-canvas/40 p-4">
              <div className="flex h-40 items-end gap-1.5 sm:gap-2">
                {signal.buckets.map((bucket, idx) => {
                  const heightPct =
                    bucket.entryCount === 0
                      ? 4
                      : Math.max(12, Math.round((bucket.shareOfPot / maxShare) * 100));
                  const isHovered = hoveredIdx === idx;
                  const inExact =
                    exactBandRange !== null &&
                    bucket.maxPrice >= exactBandRange.low &&
                    bucket.minPrice <= exactBandRange.high;
                  return (
                    <button
                      key={`${bucket.minPrice}-${idx}`}
                      type="button"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onFocus={() => setHoveredIdx(idx)}
                      onBlur={() => setHoveredIdx(null)}
                      className="group relative flex h-full flex-1 flex-col items-center justify-end focus:outline-none"
                      aria-label={`Target band ${formatUsdNumber(bucket.minPrice)} to ${formatUsdNumber(bucket.maxPrice)}: ${bucket.shareOfPot.toFixed(1)}% of pot`}
                    >
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t-md transition-all ${
                          bucket.entryCount === 0
                            ? "bg-line/70"
                            : inExact
                              ? "bg-emerald-600"
                              : isHovered
                                ? "bg-accent-dark"
                                : "bg-accent/85 group-hover:bg-accent"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center justify-between font-mono text-[11px] tabular-nums text-muted">
                <span>{formatUsdNumber(signal.minTargetUsd ?? 0)}</span>
                <span>{formatUsdNumber(((signal.minTargetUsd ?? 0) + (signal.maxTargetUsd ?? 0)) / 2)}</span>
                <span>{formatUsdNumber(signal.maxTargetUsd ?? 0)}</span>
              </div>

              <div className="mt-3 min-h-[20px] text-xs text-muted">
                {hoveredIdx !== null && signal.buckets[hoveredIdx] ? (
                  <p>
                    Band{" "}
                    <span className="font-mono font-medium text-ink">
                      {formatUsdNumber(signal.buckets[hoveredIdx]!.minPrice)} to{" "}
                      {formatUsdNumber(signal.buckets[hoveredIdx]!.maxPrice)}
                    </span>
                    :{" "}
                    <span className="font-mono font-medium text-ink">
                      {formatTestUsdc(signal.buckets[hoveredIdx]!.totalStakeBaseUnits)} test USDC
                    </span>{" "}
                    ({signal.buckets[hoveredIdx]!.shareOfPot.toFixed(1)}% of pot,{" "}
                    {signal.buckets[hoveredIdx]!.entryCount}{" "}
                    {signal.buckets[hoveredIdx]!.entryCount === 1 ? "entry" : "entries"})
                  </p>
                ) : (
                  <p>Hover or tap a bar to inspect stake weight in each target band.</p>
                )}
              </div>
            </div>
          )}

          {/* Reference price strip (live mark, consensus mean, settlement price) */}
          {domain && (
            <div className="space-y-2">
              <div className="relative h-8 rounded-lg border border-line bg-canvas/60">
                {exactBandRange && (
                  <div
                    className="absolute top-0 bottom-0 bg-emerald-500/15"
                    style={{
                      left: `${pctPos(exactBandRange.low)}%`,
                      width: `${Math.max(2, pctPos(exactBandRange.high) - pctPos(exactBandRange.low))}%`,
                    }}
                    title="1.5x exact bonus band around Pyth settlement price"
                  />
                )}
                {signal.weightedMeanUsd !== null && (
                  <div
                    className="absolute top-1 bottom-1 w-0.5 bg-accent"
                    style={{ left: `${pctPos(signal.weightedMeanUsd)}%` }}
                    title={`Pool signal mean: ${formatUsdNumber(signal.weightedMeanUsd)}`}
                  />
                )}
                {liveMarkUsd !== null && (
                  <div
                    className="absolute top-1 bottom-1 w-0.5 bg-slate-700"
                    style={{ left: `${pctPos(liveMarkUsd)}%` }}
                    title={`Phoenix live mark: ${formatUsdNumber(liveMarkUsd)}`}
                  />
                )}
                {settledUsd !== null && (
                  <div
                    className="absolute top-0 bottom-0 w-1 rounded-full bg-emerald-700"
                    style={{ left: `${pctPos(settledUsd)}%` }}
                    title={`Pyth settlement price: ${formatUsdNumber(settledUsd)}`}
                  />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                {signal.weightedMeanUsd !== null && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-accent" />
                    Pool signal {formatUsdNumber(signal.weightedMeanUsd)}
                  </span>
                )}
                {liveMarkUsd !== null && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-slate-700" />
                    Phoenix mark {formatUsdNumber(liveMarkUsd)}
                  </span>
                )}
                {settledUsd !== null && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
                    <span className="h-2 w-2 rounded-full bg-emerald-700" />
                    Pyth settlement {formatUsdNumber(settledUsd)}
                  </span>
                )}
                {exactBandRange && (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <span className="h-2 w-3 rounded-sm bg-emerald-500/30" />
                    1.5x exact band ({formatUsdNumber(exactBandRange.low)} to{" "}
                    {formatUsdNumber(exactBandRange.high)})
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
