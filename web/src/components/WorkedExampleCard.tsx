"use client";

import { useMemo, useState } from "react";
import { payoutAmount, score, usdToPrice1e8 } from "@sdk/math.ts";
import { formatTestUsdc, formatUsdNumber } from "@/lib/format";

interface WorkedExampleCardProps {
  liveMarkUsd: number | null;
}

const EXAMPLE_STAKE = 10_000_000n; // 10.00 test USDC each
const EXAMPLE_POT = 30_000_000n; // 30.00 test USDC total
const WEEKLY_SIGMA_BPS = 600; // 6%
const EXACT_BAND_BPS = 2_500; // 0.25 sigma
const BONUS_BPS = 15_000; // 1.5x

export function WorkedExampleCard({ liveMarkUsd }: WorkedExampleCardProps) {
  const basePrice = useMemo(() => {
    const raw = liveMarkUsd ?? 68;
    return Math.max(10, Math.round(raw));
  }, [liveMarkUsd]);

  const scenarios = useMemo(
    () => [
      { id: "low", label: `Settles at $${basePrice - 4}`, settleUsd: basePrice - 4 },
      { id: "mid", label: `Settles at $${basePrice}`, settleUsd: basePrice },
      { id: "high", label: `Settles at $${basePrice + 6}`, settleUsd: basePrice + 6 },
    ],
    [basePrice],
  );

  const [selectedId, setSelectedId] = useState<string>("mid");
  const activeScenario =
    scenarios.find((s) => s.id === selectedId) ?? scenarios[1]!;

  const rows = useMemo(() => {
    const guesses = [
      { name: "Trader A", targetUsd: basePrice, note: "Close to today's price" },
      { name: "Trader B", targetUsd: basePrice + 5, note: "Mildly bullish" },
      { name: "Trader C", targetUsd: basePrice - 6, note: "Bearish guess" },
    ];
    const settled1e8 = usdToPrice1e8(activeScenario.settleUsd.toFixed(2));
    const scoredList = guesses.map((g) => {
      const target1e8 = usdToPrice1e8(g.targetUsd.toFixed(2));
      const s = score(
        target1e8,
        settled1e8,
        EXAMPLE_STAKE,
        WEEKLY_SIGMA_BPS,
        EXACT_BAND_BPS,
        BONUS_BPS,
      );
      return { ...g, scored: s };
    });

    const totalWeight = scoredList.reduce((acc, item) => acc + item.scored.weight, 0n);

    return scoredList
      .map((item) => {
        const payout =
          totalWeight > 0n
            ? payoutAmount(EXAMPLE_POT, item.scored.weight, totalWeight)
            : EXAMPLE_STAKE;
        const sharePct =
          totalWeight > 0n
            ? Number((item.scored.weight * 1000n) / totalWeight) / 10
            : 33.3;
        const net = payout - EXAMPLE_STAKE;
        return {
          ...item,
          payout,
          sharePct,
          net,
          inExactBand: item.scored.bonusBps > 10_000,
        };
      })
      .sort((a, b) => (b.payout > a.payout ? 1 : b.payout < a.payout ? -1 : 0));
  }, [basePrice, activeScenario.settleUsd]);

  return (
    <div className="rounded-2xl border border-line bg-canvas/70 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">
            Worked example (live protocol maths)
          </p>
          <p className="mt-0.5 text-sm font-medium text-ink">
            3 traders stake 10 test USDC each (30 test USDC pot)
          </p>
        </div>
      </div>

      {/* Scenario switcher */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {scenarios.map((sc) => {
          const active = sc.id === activeScenario.id;
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() => setSelectedId(sc.id)}
              className={`rounded-lg border px-2.5 py-1 font-mono text-xs transition ${
                active
                  ? "border-accent bg-accent text-white"
                  : "border-line bg-surface text-muted hover:border-accent/40 hover:text-ink"
              }`}
            >
              {sc.label}
            </button>
          );
        })}
      </div>

      {/* Payout rows */}
      <div className="mt-4 space-y-2.5">
        {rows.map((row) => {
          const isWinner = row.net > 0n;
          return (
            <div
              key={row.name}
              className="rounded-xl border border-line bg-surface px-3.5 py-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-ink">{row.name}</span>
                  <span className="text-muted">guessed</span>
                  <span className="font-mono font-semibold text-ink">
                    {formatUsdNumber(row.targetUsd)}
                  </span>
                  {row.inExactBand && (
                    <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                      1.5x exact hit
                    </span>
                  )}
                </div>
                <div className="text-right font-mono tabular-nums">
                  <span
                    className={`font-semibold ${
                      isWinner ? "text-accent-dark" : "text-ink"
                    }`}
                  >
                    {formatTestUsdc(row.payout)} test USDC
                  </span>
                  <span
                    className={`ml-1.5 text-[11px] ${
                      isWinner ? "text-emerald-700" : "text-muted"
                    }`}
                  >
                    ({row.net >= 0n ? "+" : ""}
                    {formatTestUsdc(row.net)})
                  </span>
                </div>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isWinner ? "bg-accent" : "bg-slate-300"
                  }`}
                  style={{ width: `${Math.max(4, Math.min(100, row.sharePct))}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-muted">
        Click another settlement price above to watch payouts shift. Unlike
        binary up/down bets, your payout scales smoothly with how close your
        exact price target lands.
      </p>
    </div>
  );
}
