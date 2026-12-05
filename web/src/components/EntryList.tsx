"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { ExternalLink } from "lucide-react";
import type { EntryAccount, PoolAccount } from "@sdk/client.ts";
import { explorerAccountUrl } from "@/lib/config";
import {
  formatTestUsdc,
  formatUsdFrom1e8,
  shortenAddress,
} from "@/lib/format";
import { computeEntrySettlementMetrics } from "@/lib/pools";

interface EntryListProps {
  pool: PoolAccount;
  entries: EntryAccount[];
}

export function EntryList({ pool, entries }: EntryListProps) {
  const { publicKey } = useWallet();
  const showSettlementCols = pool.isSettled || pool.refundEnabled;

  const rows = entries
    .map((entry) => ({
      entry,
      metrics: computeEntrySettlementMetrics(pool, entry, entries),
    }))
    .sort((a, b) => {
      if (pool.isSettled && a.metrics && b.metrics) {
        return b.metrics.closenessPct - a.metrics.closenessPct;
      }
      if (b.entry.stake !== a.entry.stake) {
        return b.entry.stake > a.entry.stake ? 1 : -1;
      }
      return 0;
    });

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-base font-semibold text-ink">Entries</h2>
          <p className="text-xs text-muted">
            {entries.length} {entries.length === 1 ? "wallet" : "wallets"} staked{" "}
            {formatTestUsdc(pool.totalStake)} test USDC in total
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="px-6 py-10 text-center text-sm text-muted">
          No wallets have entered this pool yet.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-canvas/50 text-[11px] uppercase tracking-wide text-muted">
                <th className="px-5 py-3 font-medium sm:px-6">Trader</th>
                <th className="px-4 py-3 font-medium">Target</th>
                <th className="px-4 py-3 font-medium">Stake</th>
                <th className="px-4 py-3 font-medium">Source</th>
                {showSettlementCols && (
                  <>
                    <th className="px-4 py-3 font-medium">Closeness</th>
                    <th className="px-4 py-3 font-medium">
                      {pool.refundEnabled ? "Refund" : "Payout"}
                    </th>
                    <th className="px-5 py-3 font-medium sm:px-6">Status</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ entry, metrics }) => {
                const isMe = publicKey ? entry.user.equals(publicKey) : false;
                return (
                  <tr
                    key={entry.address.toBase58()}
                    className={isMe ? "bg-accent-light/25" : "hover:bg-canvas/40"}
                  >
                    <td className="px-5 py-3.5 sm:px-6">
                      <div className="flex items-center gap-2">
                        <a
                          href={explorerAccountUrl(entry.user)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-xs text-ink hover:text-accent hover:underline"
                        >
                          {shortenAddress(entry.user.toBase58(), 4)}
                          <ExternalLink className="h-3 w-3 opacity-60" />
                        </a>
                        {isMe && (
                          <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-medium text-white">
                            You
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs font-medium tabular-nums text-ink">
                      {formatUsdFrom1e8(entry.targetPrice)}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-ink">
                      {formatTestUsdc(entry.stake)} test USDC
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                          entry.builderCode === "PHOENIX_PLUGIN"
                            ? "border-slate-300 bg-slate-100 text-slate-800"
                            : "border-line bg-canvas text-muted"
                        }`}
                      >
                        {entry.builderCode || "DIRECT"}
                      </span>
                    </td>
                    {showSettlementCols && (
                      <>
                        <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                          {pool.refundEnabled ? (
                            <span className="text-muted">Refunded</span>
                          ) : metrics ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-ink">
                                {metrics.closenessPct.toFixed(1)}%
                              </span>
                              <span className="text-muted">
                                (z={metrics.zNumber.toFixed(2)})
                              </span>
                              {metrics.inExactBand && (
                                <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                                  1.5x
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted">Pending</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold tabular-nums text-accent-dark">
                          {metrics
                            ? `${formatTestUsdc(metrics.payoutBaseUnits)} test USDC`
                            : "..."}
                        </td>
                        <td className="px-5 py-3.5 text-xs sm:px-6">
                          {entry.isClaimed ? (
                            <span className="text-emerald-700 font-medium">Claimed</span>
                          ) : pool.refundEnabled ? (
                            <span className="text-warm font-medium">Refund ready</span>
                          ) : entry.isScored ? (
                            <span className="text-accent-dark font-medium">Scored</span>
                          ) : (
                            <span className="text-muted">Awaiting score</span>
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
