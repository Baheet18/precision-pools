"use client";

import "@solana/wallet-adapter-react-ui/styles.css";
import { useMemo, type ComponentType, type ReactNode } from "react";
import {
  ConnectionProvider as RawConnectionProvider,
  WalletProvider as RawSolanaWalletProvider,
  type ConnectionProviderProps,
  type WalletProviderProps,
} from "@solana/wallet-adapter-react";
import {
  WalletModalProvider as RawWalletModalProvider,
  type WalletModalProviderProps,
} from "@solana/wallet-adapter-react-ui";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { SOLANA_RPC_URL } from "@/lib/config";

const ConnectionProvider =
  RawConnectionProvider as unknown as ComponentType<ConnectionProviderProps>;
const SolanaWalletProvider =
  RawSolanaWalletProvider as unknown as ComponentType<WalletProviderProps>;
const WalletModalProvider =
  RawWalletModalProvider as unknown as ComponentType<WalletModalProviderProps>;

export function WalletProvider({ children }: { children: ReactNode }) {
  const wallets = useMemo(
    () => [
      new PhantomWalletAdapter(),
      new SolflareWalletAdapter({ network: WalletAdapterNetwork.Devnet }),
    ],
    [],
  );

  return (
    <ConnectionProvider
      endpoint={SOLANA_RPC_URL}
      config={{ commitment: "confirmed" }}
    >
      <SolanaWalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </SolanaWalletProvider>
    </ConnectionProvider>
  );
}
