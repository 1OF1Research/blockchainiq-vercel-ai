import { x402Client } from "@x402/core/client";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { privateKeyToAccount } from "viem/accounts";

/**
 * Client for the Blockchain IQ x402 API.
 *
 * Blockchain IQ sells crypto market data one call at a time. There is no
 * account and no API key: an unpaid request returns HTTP 402 with the price,
 * the client pays in USDC on Base through the x402 standard, and the data
 * comes back as JSON. Error responses are never charged.
 *
 * Docs and catalogue: https://www.blockchainiq.co/api/x402/v1
 */

export const BLOCKCHAIN_IQ_BASE_URL = "https://www.blockchainiq.co/api/x402/v1";

/** The cheapest paid resource: the market brief, $0.01 per call. */
export const BRIEF_PATH = "/brief";

/** A free resource, for testing an integration before paying. */
export const SAMPLE_PATH = "/sample";

/** Network activity for one chain, $0.03 per call. */
export function networkPath(chain: string): string {
  return `/network/${encodeURIComponent(chain)}`;
}

export type BlockchainIqResult = {
  /** HTTP status of the final response. */
  status: number;
  /** The JSON body returned by the resource. */
  data: unknown;
  /**
   * Settlement proof decoded from the PAYMENT-RESPONSE header, present when
   * the call was paid: the on-chain transaction hash, the network, and the
   * paying address.
   */
  payment: { transaction?: string; network?: string; payer?: string } | null;
};

export function decodePaymentResponse(
  response: Response,
): BlockchainIqResult["payment"] {
  const header =
    response.headers.get("payment-response") ??
    response.headers.get("x-payment-response");
  if (!header) return null;
  try {
    const decoded = JSON.parse(
      Buffer.from(header, "base64").toString("utf8"),
    ) as { transaction?: string; network?: string; payer?: string };
    return {
      transaction: decoded.transaction,
      network: decoded.network,
      payer: decoded.payer,
    };
  } catch {
    return null;
  }
}

/**
 * Build a fetch function that pays Blockchain IQ's 402 responses from the
 * given wallet. The wallet needs a small USDC balance on Base; it signs
 * EIP-3009 payment authorizations locally and never sends its key anywhere.
 */
export function createPaidFetch(privateKey: `0x${string}`) {
  const signer = privateKeyToAccount(privateKey);
  const client = new x402Client();
  registerExactEvmScheme(client, { signer });
  const fetchWithPayment = wrapFetchWithPayment(fetch, client);
  return { fetchWithPayment, payerAddress: signer.address };
}

async function toResult(response: Response): Promise<BlockchainIqResult> {
  const data: unknown = await response.json().catch(() => null);
  return {
    status: response.status,
    data,
    payment: decodePaymentResponse(response),
  };
}

/** Call one Blockchain IQ resource with a paying fetch. */
export async function callResource(
  fetchWithPayment: typeof fetch,
  path: string,
): Promise<BlockchainIqResult> {
  const response = await fetchWithPayment(`${BLOCKCHAIN_IQ_BASE_URL}${path}`);
  return toResult(response);
}

/** The market brief: BTC, ETH, SOL and XRP prices with 24h/7d/30d moves, the
 * next 48 hours of scheduled macro and crypto events, and short risk flags.
 * $0.01 per call, refreshed every minute. */
export async function getBrief(
  fetchWithPayment: typeof fetch,
): Promise<BlockchainIqResult> {
  return callResource(fetchWithPayment, BRIEF_PATH);
}

/** Network activity for one chain (transactions, addresses, fees and more,
 * read from the chain itself). $0.03 per call. */
export async function getNetwork(
  fetchWithPayment: typeof fetch,
  chain: string,
): Promise<BlockchainIqResult> {
  return callResource(fetchWithPayment, networkPath(chain));
}

/** The free sample: Bitcoin network activity for its latest single day.
 * Never paid; use it to prove the wiring before a paid call. */
export async function getSample(
  fetchImpl: typeof fetch = fetch,
): Promise<BlockchainIqResult> {
  const response = await fetchImpl(`${BLOCKCHAIN_IQ_BASE_URL}${SAMPLE_PATH}`);
  return toResult(response);
}
