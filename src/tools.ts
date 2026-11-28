import { tool } from "ai";
import { z } from "zod";
import {
  createPaidFetch,
  getBrief,
  getNetwork,
  getSample,
  type BlockchainIqResult,
} from "./client.js";
import { digestBrief } from "./digest.js";

/**
 * Vercel AI SDK tools for Blockchain IQ.
 *
 * `blockchainIqTools(privateKey)` returns a tool set ready to pass to
 * `generateText` / `streamText` / `ToolLoopAgent`:
 *
 * - `blockchain_iq_brief` — the paid market brief ($0.01 in USDC on Base
 *   through x402, from the agent's own wallet; no account, no API key). The
 *   result carries the brief, a plain-language digest of it, and the
 *   payment's settlement proof (transaction hash, network, payer) decoded
 *   from the response, so the agent can show exactly what it paid.
 * - `blockchain_iq_network` — paid network activity for one chain ($0.03).
 * - `blockchain_iq_sample` — the free Bitcoin sample, for proving the wiring
 *   before the agent spends anything. Error responses are never charged.
 */

function paidShape(result: BlockchainIqResult) {
  return { data: result.data, payment: result.payment };
}

function errorShape(label: string, result: BlockchainIqResult) {
  return {
    error: `Blockchain IQ ${label} call returned HTTP ${result.status}. Error responses are never charged.`,
    data: result.data,
    payment: null,
  };
}

export function blockchainIqTools(privateKey: `0x${string}`) {
  const { fetchWithPayment } = createPaidFetch(privateKey);

  const blockchain_iq_brief = tool({
    description:
      "Buy the Blockchain IQ market brief for $0.01 in USDC on Base (paid through x402 from this agent's wallet; no account or API key). Returns BTC, ETH, SOL and XRP prices with 24h, 7d and 30d moves and rank, scheduled macro and crypto events in the next 48 hours, and short risk flags, plus a plain-language digest of the brief and the payment's settlement proof. Refreshed every minute. Market data and analysis, not investment advice.",
    inputSchema: z.object({}),
    execute: async () => {
      const result = await getBrief(fetchWithPayment);
      if (result.status !== 200) return errorShape("brief", result);
      return { ...paidShape(result), digest: digestBrief(result.data) };
    },
  });

  const blockchain_iq_network = tool({
    description:
      "Buy Blockchain IQ network activity for one chain for $0.03 in USDC on Base (paid through x402 from this agent's wallet; no account or API key). Returns the chain's own activity — transactions, active addresses, fees and related measures — read from the chain itself, plus the payment's settlement proof. Market data and analysis, not investment advice.",
    inputSchema: z.object({
      chain: z
        .string()
        .min(1)
        .describe(
          "Chain slug from the Blockchain IQ catalogue, e.g. 'bitcoin', 'ethereum', 'solana', 'base'.",
        ),
    }),
    execute: async ({ chain }) => {
      const result = await getNetwork(fetchWithPayment, chain);
      if (result.status !== 200) return errorShape("network", result);
      return paidShape(result);
    },
  });

  const blockchain_iq_sample = tool({
    description:
      "Fetch Blockchain IQ's free sample: Bitcoin network activity (transactions, active addresses, fees) for its latest single day. Free, no payment. Use it to check the integration before making a paid call.",
    inputSchema: z.object({}),
    execute: async () => {
      const result = await getSample();
      if (result.status !== 200) return errorShape("sample", result);
      return { data: result.data, payment: null };
    },
  });

  return { blockchain_iq_brief, blockchain_iq_network, blockchain_iq_sample };
}
