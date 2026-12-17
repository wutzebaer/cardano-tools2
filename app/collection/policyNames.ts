"use server";

import { getTokenSearch } from "@cardano/dbsync";
import { isPolicyId } from "@cardano/validation";
import { getCollectionInfos } from "@cardano/wayup";

/** A name is looked up with a request or two per policy, so only for this many. */
const MAX_POLICIES = 40;

/**
 * A name for each policy to pick it by: the collection's name on Wayup or registered on chain (CIP-88), else the name of
 * one of its tokens, which is all a policy of a single fungible token has. Policies without either are left out.
 */
export async function loadPolicyNames(policyIds: string[]): Promise<Record<string, string>> {
  const ids = [...new Set(policyIds.filter((id) => isPolicyId(id)))].slice(0, MAX_POLICIES);
  const collections = await getCollectionInfos(ids);
  const names = await Promise.all(
    ids.map(async (id) => {
      const name = collections.get(id)?.name?.trim();
      if (name) return [id, name] as const;
      const token = await getTokenSearch(id)
        .then((tokens) => tokens.find((token) => token.maPolicyId === id && token.name))
        .catch(() => undefined);
      return [id, token?.name ?? ""] as const;
    })
  );
  return Object.fromEntries(names.filter(([, name]) => name));
}
