# Blockchain IQ for the Vercel AI SDK

Vercel AI SDK tools for [Blockchain IQ](https://www.blockchainiq.co), the
pay-per-call crypto data API for agents. No account, no API key: the tools
pay in USDC on Base through the open [x402](https://www.x402.org) standard,
straight from the agent's own wallet, and return the data as JSON.

Built for the Blockchain IQ Happy Holidays Build Contest — Vercel AI SDK slot.

## The tools

`blockchainIqTools(privateKey)` returns a tool set for `generateText`,
`streamText`, or a `ToolLoopAgent`:

- **`blockchain_iq_brief`** — buys the market brief for **$0.01**: BTC, ETH,
  SOL and XRP prices with 24h, 7d and 30d moves and rank, scheduled macro and
  crypto events in the next 48 hours, and short risk flags, refreshed every
  minute. The result carries the brief, a **plain-language digest** of it
  (where the coins stand, the biggest 24h mover, what is scheduled, the risk
  flags — every line traceable to a field in the brief), and the payment's
  settlement proof: the on-chain transaction hash, the network, and the
  paying address, decoded from the response's PAYMENT-RESPONSE header.
- **`blockchain_iq_network`** — buys network activity for one chain for
  **$0.03**: transactions, active addresses, fees and related measures read
  from the chain itself, with the same settlement proof.
- **`blockchain_iq_sample`** — the free companion: Bitcoin network activity
  for its latest single day, unpaid, for proving the wiring before an agent
  spends anything. Error responses are never charged.

The full catalogue of priced resources (from $0.01) is at
https://www.blockchainiq.co/api/x402/v1 — the exported client helpers
(`createPaidFetch`, `callResource`) can reach any of them the same way.

## Run the example

The example makes one real paid call ($0.01) through the brief tool and
prints the digest and its settlement proof. No language model is needed:
the example calls the tool's execute function directly, exactly as the AI
SDK would inside `generateText`.

```sh
npm install

# First, the unpaid path — no wallet, no payment:
npm run demo:dry

# Then the paid call. Use a dedicated wallet with a small USDC balance on
# Base; the key stays in this process's environment and is never sent
# anywhere — the x402 client signs the payment authorization locally.
WALLET_PRIVATE_KEY=0x... npm run demo
```

## Use the tools in an agent

```ts
import { generateText } from "ai";
import { blockchainIqTools } from "blockchainiq-vercel-ai";

const { text } = await generateText({
  model: yourModel,
  tools: blockchainIqTools(process.env.WALLET_PRIVATE_KEY as `0x${string}`),
  prompt: "What is the market doing today, and what is scheduled this week?",
});
```

## Tests

```sh
npm test
```

Offline unit tests for the brief digest and the payment-response decoding —
no network, no wallet, no payment.

## How it is built

- Payments use Coinbase's official x402 client packages — `@x402/fetch`,
  `@x402/evm`, `@x402/core`, pinned at 2.26.0 — with a viem signer.
- The payment is an EIP-3009 authorization signed locally; the wallet needs
  USDC on Base and no ETH, since settlement is submitted by the facilitator.
- Market data and analysis, not investment advice.

## License

MIT — see `LICENSE`.
