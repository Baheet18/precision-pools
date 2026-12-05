import type { PoolPhase } from "@/lib/pools";
import { getPoolPhaseLabel } from "@/lib/pools";

const PHASE_STYLES: Record<PoolPhase, string> = {
  open: "border-emerald-200 bg-emerald-50 text-emerald-800",
  locked: "border-slate-200 bg-slate-100 text-slate-700",
  settling: "border-teal-200 bg-teal-50 text-teal-800",
  awaiting_refund: "border-amber-200 bg-amber-50 text-amber-800",
  refund_ready: "border-amber-200 bg-amber-50 text-amber-900",
  settled_scoring: "border-sky-200 bg-sky-50 text-sky-800",
  settled: "border-accent/25 bg-accent-light/70 text-accent-dark",
  refund_open: "border-amber-300 bg-warm-light text-amber-950",
};

export function StatusBadge({ phase }: { phase: PoolPhase }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${PHASE_STYLES[phase]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          phase === "open"
            ? "bg-emerald-500"
            : phase === "settled" || phase === "settled_scoring"
              ? "bg-accent"
              : phase === "refund_open" ||
                  phase === "refund_ready" ||
                  phase === "awaiting_refund"
                ? "bg-amber-600"
                : "bg-slate-400"
        }`}
      />
      {getPoolPhaseLabel(phase)}
    </span>
  );
}
