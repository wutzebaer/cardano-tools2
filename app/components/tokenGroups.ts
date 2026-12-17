/** Sorts the tokens of a wallet into groups to pick from. Imported by the tests: no path aliases in here. */

export interface GroupableToken {
  name: string;
  asset: { policyId: string; quantity: bigint };
  registry?: object;
  collection?: { name?: string | null; verified?: boolean };
}

export interface TokenGroup<T> {
  key: string;
  /** Undefined for a policy without a name: its id is shown */
  title?: string;
  policyId?: string;
  verified?: boolean;
  tokens: T[];
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });

/**
 * Currencies first, in one group as each has a policy of its own, then the collections by name, then the policies
 * without a name. Of those, the ones with a single token share a group at the end: a heading per token says nothing.
 */
export function groupTokens<T extends GroupableToken>(tokens: T[]): TokenGroup<T>[] {
  const currencies: T[] = [];
  const byPolicy = new Map<string, T[]>();
  for (const token of tokens) {
    if (token.registry && token.asset.quantity > 1n) currencies.push(token);
    else byPolicy.set(token.asset.policyId, [...(byPolicy.get(token.asset.policyId) ?? []), token]);
  }
  const named: TokenGroup<T>[] = [];
  const unnamed: TokenGroup<T>[] = [];
  const single: T[] = [];
  for (const [policyId, held] of byPolicy) {
    const collection = held[0].collection;
    const group = { key: policyId, policyId, tokens: held.sort(byName) };
    if (collection?.name) named.push({ ...group, title: collection.name, verified: collection.verified });
    else if (held.length > 1) unnamed.push(group);
    else single.push(held[0]);
  }
  named.sort((a, b) => byName({ name: a.title! }, { name: b.title! }) || a.key.localeCompare(b.key));
  unnamed.sort((a, b) => b.tokens.length - a.tokens.length || a.key.localeCompare(b.key));
  return [
    ...(currencies.length > 0 ? [{ key: "currencies", title: "Currencies", tokens: currencies.sort(byName) }] : []),
    ...named,
    ...unnamed,
    ...(single.length > 0 ? [{ key: "single", title: "Other tokens", tokens: single.sort(byName) }] : []),
  ];
}

/** The tokens whose name, collection or policy id contain what was typed. */
export function searchTokens<T extends GroupableToken>(tokens: T[], query: string): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return tokens;
  return tokens.filter((token) => token.name.toLowerCase().includes(needle) || token.collection?.name?.toLowerCase().includes(needle) || token.asset.policyId.includes(needle));
}
