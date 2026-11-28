/**
 * Example: one working paid call to Blockchain IQ through the Vercel AI SDK
 * tools — no language model needed, the tool's execute function is called
 * directly, exactly as the AI SDK would call it inside generateText.
 *
 * Dry mode (no wallet, no payment):
 *   npm run demo:dry
 * Shows the unpaid path: the brief resource answers HTTP 402 with its price,
 * and the free sample comes back with no payment at all.
 *
 * Paid mode (one $0.01 call):
 *   WALLET_PRIVATE_KEY=0x... npm run demo
 * The wallet needs a small USDC balance on Base. The key stays in the
 * environment of this process; it is never sent anywhere — the x402 client
 * signs the payment authorization locally.
 */
import {
  BLOCKCHAIN_IQ_BASE_URL,
  BRIEF_PATH,
  blockchainIqTools,
} from "../src/index.js";

const dry = process.argv.includes("--dry");

if (dry) {
  const unpaid = await fetch(`${BLOCKCHAIN_IQ_BASE_URL}${BRIEF_PATH}`);
  console.log(`Unpaid brief request: HTTP ${unpaid.status}`);
  const required = unpaid.headers.get("payment-required");
  if (required) {
    const terms = JSON.parse(Buffer.from(required, "base64").toString("utf8")) as {
      accepts: Array<{ network: string; amount: string; payTo: string }>;
    };
    const base = terms.accepts.find((a) => a.network === "eip155:8453");
    if (base) {
      console.log(
        `Price on Base: ${Number(base.amount) / 1e6} USDC, pay to ${base.payTo}`,
      );
    }
  }
  const tools = blockchainIqTools(
    "0x0000000000000000000000000000000000000000000000000000000000000001",
  );
  const sample = (await tools.blockchain_iq_sample.execute!(
    {},
    { toolCallId: "dry", messages: [], context: {} },
  )) as { data?: { data?: { asOf?: string; transactions?: { value?: number } } } };
  console.log(
    `Free sample: Bitcoin network activity as of ${sample.data?.data?.asOf}, ${sample.data?.data?.transactions?.value} transactions. No payment made.`,
  );
  process.exit(0);
}

const privateKey = process.env.WALLET_PRIVATE_KEY;
if (!privateKey || !privateKey.startsWith("0x")) {
  console.error(
    "Set WALLET_PRIVATE_KEY to the paying wallet's key (a dedicated wallet with a small USDC balance on Base).",
  );
  process.exit(1);
}

const tools = blockchainIqTools(privateKey as `0x${string}`);

// Unpaid path first: the free sample, through the free tool.
const sample = (await tools.blockchain_iq_sample.execute!(
  {},
  { toolCallId: "sample", messages: [], context: {} },
)) as { data?: { data?: { asOf?: string } }; error?: string };
if (sample.error) {
  console.error(sample.error);
  process.exit(1);
}
console.log(`Free sample OK (as of ${sample.data?.data?.asOf}). No payment made.`);

// The paid call: the market brief, $0.01, through the brief tool.
const brief = (await tools.blockchain_iq_brief.execute!(
  {},
  { toolCallId: "brief", messages: [], context: {} },
)) as {
  digest?: string[];
  payment?: { transaction?: string; network?: string; payer?: string } | null;
  error?: string;
};
if (brief.error) {
  console.error(brief.error);
  process.exit(1);
}
for (const line of brief.digest ?? []) console.log(line);
console.log(
  `Payment settled: transaction ${brief.payment?.transaction} on ${brief.payment?.network}, paid by ${brief.payment?.payer}.`,
);
