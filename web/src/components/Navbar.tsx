"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Coins, ExternalLink, Menu, Target, X } from "lucide-react";
import { PRECISION_POOLS_PROGRAM_ID, explorerAccountUrl } from "@/lib/config";
import { FaucetModal } from "./FaucetModal";

const WalletMultiButton = dynamic(
  async () =>
    (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  {
    ssr: false,
    loading: () => (
      <div className="h-[38px] w-[142px] animate-pulse rounded-lg bg-line/70" />
    ),
  },
);

const NAV_ITEMS = [
  { href: "/", label: "Pools" },
  { href: "/phoenix", label: "Phoenix Plug-in" },
  { href: "/leaderboard", label: "Leaderboard" },
];

export function Navbar() {
  const pathname = usePathname();
  const [faucetOpen, setFaucetOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white">
                <Target className="h-4 w-4" />
              </div>
              <div className="leading-tight">
                <span className="block text-sm font-semibold tracking-tight text-ink">
                  Precision Pools
                </span>
                <span className="block text-[11px] text-muted">
                  Closer earns more
                </span>
              </div>
            </Link>

            <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/" || pathname.startsWith("/pools")
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                      active
                        ? "bg-canvas text-ink"
                        : "text-muted hover:bg-canvas/70 hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={explorerAccountUrl(PRECISION_POOLS_PROGRAM_ID)}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-muted transition hover:border-accent/40 hover:text-ink lg:inline-flex"
              title="View deployed program on Solana Devnet Explorer"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Devnet
              <ExternalLink className="h-3 w-3 opacity-70" />
            </a>

            <button
              type="button"
              onClick={() => setFaucetOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink transition hover:border-accent/40 hover:bg-canvas sm:text-sm"
            >
              <Coins className="h-3.5 w-3.5 text-accent" />
              <span className="hidden sm:inline">Test USDC Faucet</span>
              <span className="sm:hidden">Faucet</span>
            </button>

            <div className="hidden sm:block">
              <WalletMultiButton />
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg border border-line p-2 text-muted hover:bg-canvas hover:text-ink md:hidden"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-line bg-surface px-4 py-3 md:hidden">
            <nav className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/" || pathname.startsWith("/pools")
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`rounded-lg px-3 py-2 text-sm font-medium ${
                      active ? "bg-canvas text-ink" : "text-muted"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3 sm:hidden">
              <WalletMultiButton />
              <a
                href={explorerAccountUrl(PRECISION_POOLS_PROGRAM_ID)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-muted"
              >
                Devnet program
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        )}
      </header>

      <FaucetModal open={faucetOpen} onClose={() => setFaucetOpen(false)} />
    </>
  );
}
