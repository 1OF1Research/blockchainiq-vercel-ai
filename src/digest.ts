/**
 * A plain-language digest of the Blockchain IQ market brief.
 *
 * The brief itself is a JSON document an agent can reason over. This helper
 * turns it into the short read a person (or a smaller model) wants first:
 * where the big coins stand, which one moved most in 24 hours, what is
 * scheduled in the next 48 hours, and the risk flags, each line traceable to
 * a field in the brief. It is defensive by design: fields the brief does not
 * carry are skipped, never guessed.
 */

type BriefCoin = {
  symbol?: string;
  price?: number;
  /** The brief's own field names are change24h/change7d/change30d; the
   * *Pct spellings are accepted as alternates. */
  change24h?: number;
  change24hPct?: number;
  change7d?: number;
  change30d?: number;
  marketCapRank?: number;
  rank?: number;
};

type BriefEvent = {
  title?: string;
  date?: string;
  time?: string;
  category?: string;
};

type BriefData = {
  asOf?: string;
  coins?: BriefCoin[];
  events?: BriefEvent[];
  /** The brief's own field name is `flags`; `riskFlags` is an alternate. */
  flags?: string[];
  riskFlags?: string[];
};

function change24hOf(coin: BriefCoin): number | undefined {
  return typeof coin.change24h === "number" ? coin.change24h : coin.change24hPct;
}

function briefData(result: unknown): BriefData | null {
  if (typeof result !== "object" || result === null) return null;
  const outer = result as { data?: unknown };
  const inner =
    typeof outer.data === "object" && outer.data !== null
      ? (outer.data as { data?: unknown }).data ?? outer.data
      : null;
  if (typeof inner !== "object" || inner === null) return null;
  return inner as BriefData;
}

function fmtPct(value: number | undefined): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

/** Build the digest lines for a brief response body. Returns [] when the
 * body does not carry a readable brief. */
export function digestBrief(result: unknown): string[] {
  const brief = briefData(result);
  if (!brief) return [];
  const lines: string[] = [];

  if (brief.asOf) lines.push(`Market brief as of ${brief.asOf}.`);

  const coins = (brief.coins ?? []).filter(
    (c) => typeof c?.symbol === "string" && typeof c?.price === "number",
  );
  if (coins.length > 0) {
    const stands = coins
      .map((c) => {
        const pct = fmtPct(change24hOf(c));
        return `${(c.symbol as string).toUpperCase()} $${c.price}${pct ? ` (${pct} 24h)` : ""}`;
      })
      .join(", ");
    lines.push(`Prices: ${stands}.`);

    let mover: BriefCoin | null = null;
    for (const c of coins) {
      const change = change24hOf(c);
      if (typeof change !== "number") continue;
      if (
        mover === null ||
        Math.abs(change) > Math.abs(change24hOf(mover) as number)
      ) {
        mover = c;
      }
    }
    if (mover) {
      lines.push(
        `Biggest 24h mover: ${(mover.symbol as string).toUpperCase()} at ${fmtPct(change24hOf(mover))}.`,
      );
    }
  }

  const events = (brief.events ?? []).filter((e) => typeof e?.title === "string");
  if (events.length > 0) {
    const first = events
      .slice(0, 3)
      .map((e) => `${e.title}${e.date ? ` (${e.date}${e.time ? ` ${e.time}` : ""})` : ""}`)
      .join("; ");
    lines.push(
      `${events.length} scheduled event${events.length === 1 ? "" : "s"} in the next 48 hours; first up: ${first}.`,
    );
  }

  const flags = (brief.flags ?? brief.riskFlags ?? []).filter(
    (f) => typeof f === "string",
  );
  if (flags.length > 0) {
    lines.push(`Flags: ${flags.join(" ")}`);
  }

  return lines;
}
