import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { Navbar } from "@/components/Navbar";
import { WalletProvider } from "@/components/WalletProvider";
import {
  PRECISION_POOLS_PROGRAM_ID,
  SOLANA_DEVNET_FAUCET_URL,
  explorerAccountUrl,
} from "@/lib/config";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Precision Pools | Call the Exact Price on Solana",
  description:
    "Exact-price prediction pools on Solana. Pick the price at expiry, stake on your target, and earn a larger share the closer you land. Closer earns more.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" className={`${sans.variable} ${mono.variable}`}>
      <body className="flex min-h-screen flex-col bg-canvas font-sans text-ink">
        <WalletProvider>
          <Navbar />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
            {children}
          </main>
          <footer className="border-t border-line bg-surface/60">
            <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <p className="font-medium text-ink">
                  Precision Pools (Solana Devnet only)
                </p>
                <p className="mt-0.5">
                  All stakes and payouts use demo test USDC. Closer earns more, settled
                  by Pyth price feeds via server-side script.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href={explorerAccountUrl(PRECISION_POOLS_PROGRAM_ID)}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-ink hover:underline"
                >
                  Program {PRECISION_POOLS_PROGRAM_ID.toBase58().slice(0, 6)}...
                </a>
                <a
                  href={SOLANA_DEVNET_FAUCET_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-ink hover:underline"
                >
                  Devnet SOL Faucet
                </a>
              </div>
            </div>
          </footer>
        </WalletProvider>
      </body>
    </html>
  );
}
