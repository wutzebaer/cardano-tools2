/**
 * What the tokens of a wallet are worth, as an estimate: a fungible token at its price on Minswap, an NFT at the
 * average of the last sales of its collection on the Wayup marketplace. Imported by the tests: no path aliases.
 */

/** The price of one whole token in ADA and the decimals the DEX counts it with. */
export interface TokenPrice {
  ada: number;
  decimals?: number;
}

export interface TokenValue {
  /** In ADA. */
  ada: number;
  /** A market price, or what NFTs of the collection sold for lately: what a single NFT is worth can be far from that. */
  kind: "price" | "sales";
}

export interface ValuedToken {
  maPolicyId: string;
  maName: string;
  maFingerprint: string;
  quantity: number;
}

/** A token traded in a pool with less than this much liquidity has no price worth showing. */
const MIN_LIQUIDITY = 1_000;

/** What Minswap answers for a token, null for one it does not trade or hardly trades. */
export function parseTokenPrice(answer: unknown): TokenPrice | null {
  const metrics = answer as { price?: unknown; liquidity?: unknown; asset?: { metadata?: { decimals?: unknown } } } | null;
  const price = metrics?.price;
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
    return null;
  }
  if (typeof metrics?.liquidity !== "number" || metrics.liquidity < MIN_LIQUIDITY) {
    return null;
  }
  const decimals = metrics.asset?.metadata?.decimals;
  return { ada: price, decimals: typeof decimals === "number" && Number.isInteger(decimals) && decimals >= 0 && decimals <= 19 ? decimals : undefined };
}

/** How many of the last sales of a collection make its price. */
export const SALES_COUNTED = 10;

/** The average price in ADA of the sales the marketplace lists for a collection, null without one. */
export function parseSalesAverage(answer: unknown): number | null {
  const results = (answer as { result?: { data?: { results?: unknown } } }[] | null)?.[0]?.result?.data?.results;
  const prices = (Array.isArray(results) ? results : [])
    .map((sale) => (sale as { price?: unknown } | null)?.price)
    .filter((price): price is number => typeof price === "number" && Number.isFinite(price) && price > 0)
    .slice(0, SALES_COUNTED);
  return prices.length > 0 ? prices.reduce((sum, price) => sum + price, 0) / prices.length / 1_000_000 : null;
}

/**
 * The value of each token by its fingerprint. A token with a price counts with its amount, in the decimals of the
 * DEX or else those given for it; a single token without a price counts with what its policy sold for.
 */
export function estimateValues(tokens: ValuedToken[], prices: Record<string, TokenPrice>, sold: Record<string, number>, decimals: Record<string, number | undefined> = {}): Record<string, TokenValue> {
  const values: Record<string, TokenValue> = {};
  for (const token of tokens) {
    const unit = `${token.maPolicyId}${token.maName}`;
    const price = prices[unit];
    if (price) {
      values[token.maFingerprint] = { ada: (token.quantity / 10 ** (price.decimals ?? decimals[unit] ?? 0)) * price.ada, kind: "price" };
    } else if (token.quantity === 1 && sold[token.maPolicyId]) {
      values[token.maFingerprint] = { ada: sold[token.maPolicyId], kind: "sales" };
    }
  }
  return values;
}

const PRICED_FOR = 600_000;
const UNPRICED_FOR = 3_600_000;
const MAX_REMEMBERED = 20_000;
const rememberedPrices = new Map<string, { price: TokenPrice | null; until: number }>();

/**
 * The prices of the given tokens (policy and asset name in hex), one request each for those not asked for lately and
 * at most `lookups` of them. Tokens without a price are not in the answer.
 */
export async function getTokenPrices(units: string[], lookups = 40): Promise<Record<string, TokenPrice>> {
  const now = Date.now();
  const wanted = [...new Set(units)];
  const open = wanted.filter((unit) => (rememberedPrices.get(unit)?.until ?? 0) < now).slice(0, lookups);
  await Promise.all(
    open.map(async (unit) => {
      try {
        const response = await fetch(`https://api-mainnet-prod.minswap.org/v1/assets/${unit}/metrics`, { cache: "no-store", signal: AbortSignal.timeout(4_000) });
        if (!response.ok) {
          return;
        }
        const price = parseTokenPrice(await response.json());
        if (rememberedPrices.size > MAX_REMEMBERED) {
          rememberedPrices.clear();
        }
        rememberedPrices.set(unit, { price, until: now + (price ? PRICED_FOR : UNPRICED_FOR) });
      } catch {
        // no price this time
      }
    })
  );
  const prices: Record<string, TokenPrice> = {};
  for (const unit of wanted) {
    const price = rememberedPrices.get(unit)?.price;
    if (price) {
      prices[unit] = price;
    }
  }
  return prices;
}

/** The ways an NFT is sold on the marketplace: bought from its listing, or an offer for it or for its collection accepted. */
const SALE_EVENTS = ["sweep", "acceptOffer", "acceptCollectionOffer"];

/**
 * What an NFT of the given policies sold for lately, in ADA: the average of the last sales of the collection on the
 * marketplace, kept for ten minutes. Collections that were never sold there are not in the answer.
 */
export async function getCollectionSalePrices(policyIds: string[]): Promise<Record<string, number>> {
  const sold: Record<string, number> = {};
  await Promise.all(
    [...new Set(policyIds)].map(async (policyId) => {
      try {
        const input = encodeURIComponent(JSON.stringify({ "0": { identifier: policyId, limit: SALES_COUNTED, eventTypes: SALE_EVENTS } }));
        const response = await fetch(`https://prod.api.ada-anvil.app/marketplace/trpc/getCollectionActivities?batch=1&input=${input}`, { next: { revalidate: 600 }, signal: AbortSignal.timeout(5_000) });
        const average = response.ok ? parseSalesAverage(await response.json()) : null;
        if (average) {
          sold[policyId] = average;
        }
      } catch {
        // no price this time
      }
    })
  );
  return sold;
}

/** What one ADA costs in dollars and euros, from the last trades on Kraken. Empty when it does not answer. */
export async function getAdaPrice(): Promise<{ usd?: number; eur?: number }> {
  try {
    const response = await fetch("https://api.kraken.com/0/public/Ticker?pair=ADAUSD,ADAEUR", { next: { revalidate: 300 }, signal: AbortSignal.timeout(4_000) });
    const result = ((await response.json()) as { result?: Record<string, { c?: string[] }> }).result ?? {};
    const last = (pair: string) => {
      const price = Number(result[pair]?.c?.[0]);
      return Number.isFinite(price) && price > 0 ? price : undefined;
    };
    return { usd: last("ADAUSD"), eur: last("ADAEUR") };
  } catch {
    return {};
  }
}
