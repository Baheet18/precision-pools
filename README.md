# Precision pools for perps

This project was started during the Solana Perps and Prediction Markets hackathon (submissions close 8 December 2026).

It is a shared pool on Solana that sits beside a trader's take-profit. A trader with a target price can stake test USDC on that exact number, in a pool for one asset and one expiry. When the pool settles, people closer to the Pyth print receive a larger share of the pot. The pool is a standalone pari-mutuel program. It never opens, changes, or closes the perpetual. Traders can also enter with no perp at all. An exchange plug-in is only a distribution path, recorded on chain as a 16-byte `builder_code`.

There is no frontend in this repository. The program, the fixed-point maths, a TypeScript client, a Pyth settlement client, and a read-only Phoenix adapter are here.

## The maths

V1 uses continuous weights, integer arithmetic, and a protocol fee of zero. There is no median cutoff and nothing is sorted on chain. `SCALE` is `1_000_000` for 1.0. Prices are integers with 8 decimal places, so 1 USD is `100_000_000`. That matches the usual Pyth SOL/USD exponent.

`sigma` is the asset's expected log-volatility over the life of the pool. It is passed when the pool is created and then locked. A weekly SOL pool uses 600 basis points (0.06). The 3-minute demo uses 150 basis points (0.015).

1. `z_i = |ln(target_i) - ln(settlement)| / sigma`
2. `s_i = exp(-z_i) * bonus_i`. The bonus is 1.5 when `z_i` is at most 0.25 (the exact band, 2500 basis points). Otherwise the bonus is 1.
3. `w_i = stake_i * s_i`
4. `payout_i = total_stake * w_i / total_weight`

`fee_bps` is a `u16` on the pool and is initialised to 0, so a later version can split a builder-code fee without changing the account layout. V1 does not charge it. Division floors. The sum of payouts is therefore at most the pot, and any dust stays in the vault until every entry has claimed, when anyone can sweep it to the pool authority. The authority cannot settle the pool or move stakes before that. Natural log and `exp(-z)` are fixed-point and stay within 0.01% of `Math.log` and `Math.exp` on the range that still moves a payout (`z` up to 20). Farther out, the weight is dust or zero.

## Five safety rules

1. **Tight settlement window.** `settle_pool` accepts a Pyth price only when `settle_ts <= publish_time <= settle_ts + 30 seconds`. The first valid post wins. A settled pool cannot be settled again.
2. **Early lock.** `initialize_pool` requires `lock_ts` in the future and `settle_ts >= lock_ts + 60 seconds`. The constant is stored on the pool so the gap that was enforced is visible. The demo scripts lock a weekly pool 24 hours before settlement, and the 3-minute demo 60 seconds after creation (120 seconds before settlement).
3. **One entry per wallet.** The entry account is a PDA of `[b"entry", pool, user]`, so a second entry cannot be created. The TypeScript client checks for that account first and throws `AlreadyEnteredError` with the message `You already have an entry in this pool`, which a UI can show directly.
4. **Scoring starts as soon as the pool is settled.** `score_entry` is permissionless and scores one wallet, so a crowded pool does not have to fit every entrant in one transaction. `sdk/simulate.ts` settles and then cranks every entry, batched eight at a time.
5. **A missed oracle cannot trap the pot.** If nobody settles inside the 30 second window, then five minutes after `settle_ts` anyone can call `enable_refund`. Every stake is returned. A wider fallback price was rejected because it would pay the pool out on a print from a different moment than the expiry, which changes the bet. A full refund has no second price path. A pool with no entrants can be closed the same way. A single entrant is paid their whole stake, either by a normal settlement or by the refund. If every scored weight is zero, claims also refund the stake.

Settlement reads a `PriceUpdateV2` account owned by the Pyth Solana receiver (`rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ`). The feed id must match the pool. The update must carry full Wormhole verification, or at least five guardian signatures, which is the partial level the Pyth client uses when a full guardian set does not fit in one transaction.

The default feed is SOL/USD:

`0xef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d`

## Program id

Declared id, also in `Anchor.toml` and `sdk/codec.ts`:

`qJuxmeLCLwMwjQCAnan2GAanW4cU6DRqEsYEWf5yZj5`

This build was not deployed. The public devnet RPC faucet is closed. `requestAirdrop` returns HTTP 410, and `solana airdrop` reports that as a rate limit. The local deployer `8NmHXaYFsbWDyKvtgWNg62q3vvfp1hAd5EFU7HT1pFve` had 0 SOL, and program rent is about 0.70 SOL before fees, so `solana program deploy` stopped with insufficient funds. No devnet transaction signatures exist yet.

Fund that deployer (the keypair is `keypairs/devnet-deployer.json` and is not committed), then run:

```bash
bash scripts/deploy-devnet.sh
```

The matching program keypair is `keypairs/program-keypair.json`, also not committed. If that file is missing, the script generates a new address and tells you to copy it into `declare_id!`, `Anchor.toml`, and `sdk/codec.ts` before building.

A human can request devnet SOL at `https://faucet.solana.com`. The public faucet page asks agents not to use it. `devnet-pow` 0.1.4 is the documented programmatic faucet, but it does not compile on Rust 1.97 (`wasm-bindgen` 0.2.86).

## Tests

```bash
cargo test --workspace
npm test
```

`cargo test` covers fixed-point accuracy against `f64` `ln` and `exp`, randomised solvency (the sum of floored payouts never exceeds the pot, including large stakes), and LiteSVM program tests: entry after the lock, a second entry, settlement outside the window, settling twice, claiming before every entry is scored, claiming twice, the refund valve, a zero-weight refund, an empty pool, and a single entrant.

`npm test` checks that the TypeScript maths matches the Rust vectors, that `ln` and `exp(-z)` stay within 0.01% of `Math.log` and `Math.exp`, that instruction discriminators match the Anchor IDL, that an existing entry becomes `AlreadyEnteredError`, and that the saved Phoenix payloads parse.

`PHOENIX_LIVE=1 npm run test:phoenix-live` reads the live Phoenix API.

## Devnet demo

```bash
npm run simulate
```

The script loads `keypairs/devnet-deployer.json`, creates a 6-decimal SPL mint, and prints it as test USDC. It opens the 3-minute demo (sigma 150 bps, lock after 1 minute, settle after 3 minutes) and a weekly SOL pool (sigma 600 bps, lock 24 hours before a settlement one week out). It enters three wallets: an exact target at the Phoenix SOL mark, a 2% miss, and a 15% miss, with builder codes `PHOENIX_PLUGIN`, `DIRECT`, and `DEMO_WIDE`. It also places one weekly entry.

Settlement needs `PYTH_API_KEY`. Hermes has required `Authorization: Bearer` since 26 August 2026. Without the key the script leaves the pools and entries in place and prints the reason. With a key it waits for the window, fetches the signed SOL/USD update from `https://hermes.pyth.network`, posts a `PriceUpdateV2` through `@pythnetwork/pyth-solana-receiver`, calls `settle_pool`, scores every entry, claims, and prints the payout table with devnet explorer links.

`npm run simulate` first runs `scripts/prepare-node-client.mjs`. Pyth's 0.17 JavaScript package does not load under plain Node: two import paths omit a file extension, and `jito-ts` expects `rpc-websockets` 7.5.1. The script patches the local `node_modules` copy only.

## What is mocked, what is devnet, what is test USDC

- LiteSVM tests mock the Pyth account. They write a `PriceUpdateV2` owned by the receiver program and do not check a Wormhole signature. On devnet the receiver program does that check before the account exists.
- The SOL/USD feed id, the 30 second window, the refund delay, and the payout maths in those tests are the same rules as the program.
- Phoenix calls are mainnet reads against `https://perp-api.phoenix.trade`. Nothing is signed there. On 3 December 2026 the SOL perp's symbol in `GET /v1/view/exchange/markets` is `SOL`, not `SOL-PERP` (`SOL-PERP` is a 404). That list has no mark price. The mark is `GET /v1/market/SOL/mark-price`. Take-profit triggers are on `GET /v1/trader/state/{pubkey}`, under `snapshot.subaccounts[].triggers[]`. An empty trader omits that array. Saved copies of those responses are in `sdk/fixtures/`.
- The demo mint is a new SPL token with 6 decimals. It is test USDC in name only. It is not Circle USDC and it is not redeemable.
- The program was not deployed to devnet in this session, for the faucet reason above. `sdk/simulate.ts` was not able to land entries either, because the same wallet has no SOL.

## What a frontend would add

A wallet UI can call `PrecisionPoolClient` for create, enter, score, claim, and refund. `AlreadyEnteredError` is the message to show when the wallet is already in the pool. `suggestPoolEntry` turns a Phoenix take-profit, or the SOL mark when there is none, into a target and the builder code `PHOENIX_PLUGIN`. The widget should not sign anything on Phoenix mainnet.

## Credits

- [Anchor](https://github.com/otter-sec/anchor) 1.2.2 (the Coral / OtterSec fork) for the program framework.
- [Pyth](https://pyth.network) `pyth-solana-receiver-sdk` 2.0.0 and Hermes for signed SOL/USD prices. The receiver program verifies the update. This program only reads the posted account.
- SPL Token for the vault.
- [Phoenix](https://phoenix.trade) public REST API for the read-only mark and take-profit adapter.
- [LiteSVM](https://github.com/LiteSVM/litesvm) for the program tests.
- Agave / Solana CLI for builds and deploys.
