"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { CheckCircle2, Coins, ExternalLink, Info, Loader2, Sparkles } from "lucide-react";
import type { EntryAccount, PoolAccount } from "@sdk/client.ts";
import { FP, score, usdToPrice1e8 } from "@sdk/math.ts";
import { explorerTxUrl } from "@/lib/config";
import {
  formatClosenessScore,
  formatTestUsdc,
  formatUsdFrom1e8,
  formatUsdNumber,
  parseTestUsdcToBaseUnits,
} from "@/lib/format";
import { formatProtocolError, getPoolPhase } from "@/lib/pools";
import { enterPoolWithWallet, fetchWalletBalances } from "@/lib/wallet-tx";
import { FaucetModal } from "./FaucetModal";

interface EnterPoolFormProps {
  pool: PoolAccount;
  entries: EntryAccount[];
  liveMarkUsd: number | null;
  prefillTarget?: string;
  prefillBuilderCode?: string;
  fromPhoenix?: boolean;
  onEntered: () => void;
}

export function EnterPoolForm({
  pool,
  entries,
  liveMarkUsd,
  prefillTarget,
  prefillBuilderCode,
  fromPhoenix = false,
  onEntered,
}: EnterPoolFormProps) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const { publicKey } = wallet;

  const [targetInput, setTargetInput] = useState(prefillTarget || "");
  const [stakeInput, setStakeInput] = useState("10");
  const [builderCode, setBuilderCode] = useState(
    prefillBuilderCode?.trim().slice(0, 16) || "DIRECT",
  );
  const [balanceUsdc, setBalanceUsdc] = useState<bigint | null>(null);
  const [balanceSol, setBalanceSol] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txSig, setTxSig] = useState<string | null>(null);
  const [faucetOpen, setFaucetOpen] = useState(false);

  useEffect(() => {
    if (prefillTarget) setTargetInput(prefillTarget);
  }, [prefillTarget]);

  useEffect(() => {
    if (prefillBuilderCode) {
      setBuilderCode(prefillBuilderCode.trim().slice(0, 16) || "DIRECT");
    }
  }, [prefillBuilderCode]);

  const loadBalances = useCallback(async () => {
    if (!publicKey) {
      setBalanceUsdc(null);
      setBalanceSol(null);
      return;
    }
    try {
      const bal = await fetchWalletBalances(connection, publicKey, pool.usdcMint);
      setBalanceUsdc(bal.testUsdcBaseUnits);
      setBalanceSol(bal.sol);
    } catch {
      // ignore transient RPC errors
    }
  }, [connection, publicKey, pool.usdcMint]);

  useEffect(() => {
    loadBalances();
  }, [loadBalances]);

  const existingEntry = useMemo(() => {
    if (!publicKey) return null;
    return entries.find((e) => e.user.equals(publicKey)) ?? null;
  }, [entries, publicKey]);

  const phase = getPoolPhase(pool, Math.floor(Date.now() / 1000));
  const isOpen = phase === "open";

  // Live maths preview using SDK score()
  const preview = useMemo(() => {
    if (!liveMarkUsd || !targetInput.trim()) return null;
    try {
      const target1e8 = usdToPrice1e8(targetInput);
      const stakeUnits = parseTestUsdcToBaseUnits(stakeInput || "1");
      const mark1e8 = usdToPrice1e8(liveMarkUsd.toFixed(4));
      if (target1e8 <= 0n || mark1e8 <= 0n) return null;
      const atMark = score(
        target1e8,
        mark1e8,
        stakeUnits,
        pool.sigmaBps,
        pool.exactBandBps,
        pool.bonusMultiplierBps,
      );
      return {
        zAtMark: Number(atMark.zFp) / Number(FP),
        closenessAtMarkPct: formatClosenessScore(atMark.expNegFp),
        inExactBandAtMark: atMark.bonusBps > 10_000,
      };
    } catch {
      return null;
    }
  }, [targetInput, stakeInput, liveMarkUsd, pool]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setTxSig(null);

    if (!publicKey) {
      setError("Connect Phantom or Solflare on Solana devnet to enter.");
      return;
    }
    if (existingEntry) {
      setError("You already have an entry in this pool");
      return;
    }

    let targetPrice: bigint;
    let stake: bigint;
    try {
      targetPrice = usdToPrice1e8(targetInput);
      if (targetPrice <= 0n) {
        throw new Error("Target price must be greater than zero.");
      }
      stake = parseTestUsdcToBaseUnits(stakeInput);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check your target price and stake.");
      return;
    }

    setSubmitting(true);
    try {
      const sig = await enterPoolWithWallet(connection, wallet, pool, {
        targetPrice,
        stake,
        builderCode: builderCode.trim() || "DIRECT",
      });
      setTxSig(sig);
      await loadBalances();
      onEntered();
    } catch (err) {
      setError(formatProtocolError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <section className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">Enter this pool</h2>
            <p className="mt-0.5 text-xs text-muted">
              One entry per wallet. Closer earns more at Pyth settlement.
            </p>
          </div>
          {builderCode === "PHOENIX_PLUGIN" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
              <Sparkles className="h-3 w-3 text-accent" />
              PHOENIX_PLUGIN
            </span>
          )}
        </div>

        {fromPhoenix && (
          <div className="mt-4 rounded-xl border border-accent/25 bg-accent-light/40 p-3 text-xs text-accent-dark">
            Prefilled from the mock Phoenix plug-in with builder code{" "}
            <span className="font-mono font-semibold">{builderCode}</span>. Adjust your
            target or stake before submitting.
          </div>
        )}

        {existingEntry ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            <p className="font-medium">You already have an entry in this pool</p>
            <p className="mt-1 text-xs text-emerald-800">
              Each wallet can enter once. Your target is{" "}
              <span className="font-mono font-semibold">
                {formatUsdFrom1e8(existingEntry.targetPrice)}
              </span>{" "}
              with{" "}
              <span className="font-mono font-semibold">
                {formatTestUsdc(existingEntry.stake)} test USDC
              </span>{" "}
              staked ({existingEntry.builderCode || "DIRECT"}).
            </p>
          </div>
        ) : !isOpen ? (
          <div className="mt-4 rounded-xl border border-line bg-canvas/70 p-4 text-sm text-muted">
            The entry window for this pool is closed. New targets are no longer accepted.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="target-price"
                  className="text-xs font-medium text-ink"
                >
                  Target SOL price (USD)
                </label>
                {liveMarkUsd !== null && (
                  <button
                    type="button"
                    onClick={() => setTargetInput(liveMarkUsd.toFixed(2))}
                    className="text-xs font-medium text-accent hover:underline"
                  >
                    Use live mark ({formatUsdNumber(liveMarkUsd)})
                  </button>
                )}
              </div>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-muted">
                  $
                </span>
                <input
                  id="target-price"
                  type="text"
                  inputMode="decimal"
                  placeholder={liveMarkUsd ? liveMarkUsd.toFixed(2) : "70.00"}
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  className="w-full rounded-xl border border-line bg-canvas/40 py-2.5 pl-7 pr-3 font-mono text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:bg-surface focus:outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="stake-amount"
                  className="text-xs font-medium text-ink"
                >
                  Stake (test USDC)
                </label>
                {publicKey && balanceUsdc !== null && (
                  <span className="font-mono text-xs text-muted">
                    Balance: {formatTestUsdc(balanceUsdc)} test USDC
                  </span>
                )}
              </div>
              <div className="relative mt-1.5">
                <input
                  id="stake-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="10"
                  value={stakeInput}
                  onChange={(e) => setStakeInput(e.target.value)}
                  className="w-full rounded-xl border border-line bg-canvas/40 py-2.5 pl-3 pr-24 font-mono text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:bg-surface focus:outline-none"
                  required
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                  test USDC
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {["1", "5", "10", "25"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setStakeInput(preset)}
                    className="rounded-lg border border-line bg-canvas px-2.5 py-1 font-mono text-xs text-muted hover:border-accent/40 hover:text-ink"
                  >
                    {preset} test USDC
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setFaucetOpen(true)}
                  className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  <Coins className="h-3 w-3" />
                  Mint test USDC
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-line bg-canvas/50 px-3 py-2 text-xs">
              <span className="text-muted">Builder code</span>
              <span className="font-mono font-medium text-ink">{builderCode}</span>
            </div>

            {preview && (
              <div className="rounded-xl border border-line bg-canvas/50 p-3 text-xs text-muted">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  <p>
                    If SOL settles at today&apos;s mark (
                    <span className="font-mono text-ink">
                      {formatUsdNumber(liveMarkUsd!)}
                    </span>
                    ), this target sits{" "}
                    <span className="font-mono font-medium text-ink">
                      {preview.zAtMark.toFixed(2)} sigma
                    </span>{" "}
                    away (closeness{" "}
                    <span className="font-mono font-medium text-ink">
                      {preview.closenessAtMarkPct.toFixed(1)}%
                    </span>
                    {preview.inExactBandAtMark
                      ? ", inside the 1.5x exact bonus band"
                      : ""}
                    ).
                  </p>
                </div>
              </div>
            )}

            {publicKey && balanceSol !== null && balanceSol < 0.005 && (
              <div className="rounded-xl border border-amber-200 bg-warm-light p-3 text-xs text-amber-950">
                Your devnet SOL balance is low ({balanceSol.toFixed(4)} SOL). Top up
                devnet SOL to cover entry account rent (~0.002 SOL).
              </div>
            )}

            <button
              type="submit"
              disabled={!publicKey || submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting entry...
                </>
              ) : publicKey ? (
                "Stake test USDC"
              ) : (
                "Connect wallet to enter"
              )}
            </button>
          </form>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-warm-light p-3 text-xs font-medium text-amber-950">
            {error}
          </div>
        )}

        {txSig && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <div>
                <p className="font-medium">Entry confirmed on Solana devnet.</p>
                <a
                  href={explorerTxUrl(txSig)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 font-mono underline"
                >
                  View transaction
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>
        )}
      </section>

      <FaucetModal
        open={faucetOpen}
        onClose={() => setFaucetOpen(false)}
        mintAddress={pool.usdcMint.toBase58()}
        onMinted={loadBalances}
      />
    </>
  );
}
