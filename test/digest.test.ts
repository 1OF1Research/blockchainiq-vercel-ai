import assert from "node:assert/strict";
import { test } from "node:test";
import { decodePaymentResponse, networkPath } from "../src/client.js";
import { digestBrief } from "../src/digest.js";

const sampleBrief = {
  source: "Blockchain IQ",
  data: {
    asOf: "2026-11-28T20:00:00.000Z",
    coins: [
      { symbol: "btc", price: 91234.5, change24h: 1.25, change7d: -2.1, marketCapRank: 1 },
      { symbol: "eth", price: 3012.75, change24h: -3.5, change7d: 0.4, marketCapRank: 2 },
      { symbol: "sol", price: 141.2, marketCapRank: 5 },
    ],
    events: [
      { title: "US CPI release", date: "2026-11-29", time: "08:30", category: "Macro" },
      { title: "FOMC minutes", date: "2026-11-30", category: "Monetary" },
    ],
    flags: ["Elevated leverage in perps."],
  },
};

test("digest names prices, the biggest mover, events and risk flags", () => {
  const lines = digestBrief(sampleBrief);
  const text = lines.join("\n");
  assert.match(text, /as of 2026-11-28/);
  assert.match(text, /BTC \$91234\.5 \(\+1\.25% 24h\)/);
  assert.match(text, /Biggest 24h mover: ETH at -3\.50%/);
  assert.match(text, /2 scheduled events in the next 48 hours/);
  assert.match(text, /US CPI release/);
  assert.match(text, /Flags: Elevated leverage in perps\./);
});

test("digest skips fields the brief does not carry instead of guessing", () => {
  assert.deepEqual(digestBrief(null), []);
  assert.deepEqual(digestBrief({}), []);
  assert.deepEqual(digestBrief({ data: { coins: [] } }), []);
  const lines = digestBrief({ data: { asOf: "2026-11-28", coins: [{ symbol: "xrp", price: 2.1 }] } });
  assert.equal(lines.length, 2);
  assert.match(lines[1], /XRP \$2\.1\./);
});

test("networkPath encodes the chain slug", () => {
  assert.equal(networkPath("solana"), "/network/solana");
  assert.equal(networkPath("a b"), "/network/a%20b");
});

test("decodePaymentResponse reads a base64 settlement header", () => {
  const payload = Buffer.from(
    JSON.stringify({
      transaction: "0xabc",
      network: "eip155:8453",
      payer: "0xdef",
    }),
  ).toString("base64");
  const response = new Response(null, {
    headers: { "payment-response": payload },
  });
  assert.deepEqual(decodePaymentResponse(response), {
    transaction: "0xabc",
    network: "eip155:8453",
    payer: "0xdef",
  });
});

test("decodePaymentResponse returns null without the header or on bad data", () => {
  assert.equal(decodePaymentResponse(new Response(null)), null);
  const bad = new Response(null, {
    headers: { "payment-response": "not-base64-json!!" },
  });
  assert.equal(decodePaymentResponse(bad), null);
});
