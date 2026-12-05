"use client";

import { useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RotateCcw,
  Terminal,
} from "lucide-react";
import type { EntryAccount, PoolAccount } from "@sdk/client.ts";
import { explorerTxUrl } from "@/lib/config";
import {
  formatTestUsdc,
  formatUsdFrom1e8,
  formatUtcTimestamp,
} from "@/lib/format";
import {
  computeEntrySettlementMetrics,
  formatProtocolError,
  getPoolPhase,
} from "@/lib/pools";
import {
  claimWithWallet,
  enableRefundWithWallet,
  scoreEntriesWithWallet,
} from "@/lib/wallet-tx";

interface SettlementPanelProps {
  pool: PoolAccount;
  entries: EntryAccount[];
  nowMs: number;
  onUpdated: () => void;
}

export function SettlementPanel({
  pool,
  entries,
  nowMs,
  onUpdated,
}: SettlementPanelProps) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const { publicKey } = wallet;

  const [busy, setBusy] = useState<"score" | "claim" | "refund" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [txSig, setTxSig] = useState<string | null>(null);

  const nowSecs = Math.floor(nowMs / 1000);
  const phase = getPoolPhase(pool, nowSecs);

  const myEntry = useMemo(() => {
    if (!publicKey) return null;
    return entries.find((e) => e.user.equals(publicKey)) ?? null;
  }, [entries, publicKey]);

  const myMetrics = useMemo(() => {
    if (!myEntry) return null;
    return computeEntrySettlementMetrics(pool, myEntry, entries);
  }, [pool, myEntry, entries]);

  async function handleScoreAll() {
    setBusy("score");
    setError(null);
    setTxSig(null);
    try {
      const sigs = await scoreEntriesWithWallet(connection, wallet, pool, entries);
      if (sigs.length > 0) setTxSig(sigs[sigs.length - 1]!);
      onUpdated();
    } catch (err) {
      setError(formatProtocolError(err));
    } finally {
      setBusy(null);
    }
  }

  async function handleClaim() {
    setBusy("claim");
    setError(null);
    setTxSig(null);
    try {
      const sig = await claimWithWallet(connection, wallet, pool);
      setTxSig(sig);
      onUpdated();
    } catch (err) {
      setError(formatProtocolError(err));
    } finally {
      setBusy(null);
    }
  }

  async function handleEnableRefund() {
    setBusy("refund");
    setError(null);
    setTxSig(null);
    try {
      const sig = await enableRefundWithWallet(connection, wallet, pool);
      setTxSig(sig);
      onUpdated();
    } catch (err) {
      setError(formatProtocolError(err));
    } finally {
      setBusy(null);
    }
  }

  if (phase === "open") {
    return null;
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
      {/* Settled view */}
      {pool.isSettled && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-light text-accent">
                <Award className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-ink">
                  Pool settled via Pyth
                </h2>
                <p className="text-xs text-muted">
                  Published {formatUtcTimestamp(pool.settledPublishTime)}
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-accent/25 bg-accent-light/40 px-4 py-2 text-right">
              <p className="text-[11px] uppercase tracking-wide text-accent-dark">
                Settlement price
              </p>
              <p className="font-mono text-xl font-semibold tabular-nums text-ink">
                {formatUsdFrom1e8(pool.settledPrice)}
              </p>
            </div>
          </div>

          {pool.scoredCount < pool.entryCount && (
            <div className="flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-sky-950">
                <p className="font-medium">
                  Scoring in progress ({pool.scoredCount} of {pool.entryCount} entries
                  scored)
                </p>
                <p className="mt-0.5 text-sky-800">
                  Every entry must be scored on chain before claims open. Scoring is
                  permissionless.
                </p>
              </div>
              <button
                type="button"
                onClick={handleScoreAll}
                disabled={!publicKey || busy !== null}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2 text-xs font-medium text-white hover:bg-sky-800 disabled:opacity-50"
              >
                {busy === "score" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Score remaining entries
              </button>
            </div>
          )}

          {myEntry && myMetrics && (
            <div className="rounded-xl border border-line bg-canvas/60 p-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="grid grid-cols-2 gap-4 sm:flex sm:items-center sm:gap-6">
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-muted">
                      Your closeness
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
                      {myMetrics.closenessPct.toFixed(1)}%{" "}
                      <span className="text-xs font-normal text-muted">
                        (z={myMetrics.zNumber.toFixed(2)})
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wide text-muted">
                      Your payout
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-accent-dark">
                      {formatTestUsdc(myMetrics.payoutBaseUnits)} test USDC
                    </p>
                  </div>
                  {myMetrics.inExactBand && (
                    <span className="inline-flex items-center self-start rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                      1.5x exact band bonus
                    </span>
                  )}
                </div>

                {myEntry.isClaimed ? (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Claimed
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleClaim}
                    disabled={
                      !publicKey ||
                      busy !== null ||
                      pool.scoredCount < pool.entryCount
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-white transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy === "claim" && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    {myMetrics.isRefund ? "Claim refund" : "Claim payout"}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Refund open view */}
      {pool.refundEnabled && (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warm-light text-warm">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-ink">
                Refund path is open
              </h2>
              <p className="mt-1 text-sm text-muted">
                No Pyth settlement price was posted inside the 30 second window after
                expiry. Every entrant receives their full test USDC stake back.
              </p>
            </div>
          </div>

          {myEntry && (
            <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-warm-light/60 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-amber-950">
                <span className="text-muted">Refundable stake: </span>
                <span className="font-mono font-semibold">
                  {formatTestUsdc(myEntry.stake)} test USDC
                </span>
              </div>
              {myEntry.isClaimed ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" />
                  Refund claimed
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleClaim}
                  disabled={!publicKey || busy !== null}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-warm px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-50"
                >
                  {busy === "claim" && <Loader2 className="h-4 w-4 animate-spin" />}
                  Claim full refund
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Refund ready to be enabled */}
      {phase === "refund_ready" && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warm-light text-warm">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-ink">
                Refund path is open
              </h2>
              <p className="mt-1 text-sm text-muted">
                The 30 second Pyth settlement window passed more than five minutes ago.
                Anyone can open full refunds so every wallet recovers its test USDC
                stake.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleEnableRefund}
            disabled={!publicKey || busy !== null}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-warm px-4 py-2.5 text-sm font-medium text-white transition hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy === "refund" && <Loader2 className="h-4 w-4 animate-spin" />}
            {publicKey ? "Enable refund" : "Connect wallet to enable refund"}
          </button>
        </div>
      )}

      {/* Locked / Settling / Awaiting refund */}
      {(phase === "locked" ||
        phase === "settling" ||
        phase === "awaiting_refund") && (
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-canvas text-muted">
            <Terminal className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5 text-sm">
            <h2 className="font-semibold text-ink">
              {phase === "locked"
                ? "Pool locked, awaiting Pyth settlement"
                : phase === "settling"
                  ? "Settlement window is open now"
                  : "Settlement window passed, refund opens shortly"}
            </h2>
            <p className="text-xs leading-relaxed text-muted">
              Settlement runs via the server-side script so{" "}
              <code className="rounded bg-canvas px-1 py-0.5 font-mono text-ink">
                PYTH_API_KEY
              </code>{" "}
              never touches the browser. If no Pyth print is posted inside the 30 second
              window, the permissionless refund path unlocks five minutes after expiry.
            </p>
            <div className="overflow-x-auto rounded-lg border border-line bg-canvas/70 px-3 py-2 font-mono text-[11px] text-ink">
              PYTH_API_KEY=... npm run settle -- {pool.address.toBase58()}
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-warm-light p-3 text-xs font-medium text-amber-950">
          {error}
        </div>
      )}

      {txSig && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          Transaction confirmed.{" "}
          <a
            href={explorerTxUrl(txSig)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono underline"
          >
            View on Solana Explorer
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}
    </section>
  );
}
