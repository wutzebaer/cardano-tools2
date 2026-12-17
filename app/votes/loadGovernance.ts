import { loadHandles } from "@cardano/handles";
import { getGovernance, getStakeCheck } from "@cardano/dbsync";
import { ipfsApiUrl, ipfsCat } from "@cardano/ipfsApi";
import { POOL_ID } from "@cardano/pool";
import { isDrepId } from "@cardano/validation";
import { drepKind, DrepKind } from "../check/checkLogic";
import { resolveStakeAddress } from "../check/loadCheck";
import { sortActions } from "./governanceLogic";

type Overview = NonNullable<Awaited<ReturnType<typeof getGovernance>>>;
/** An action as the API tells it, with the reasons of the pool and of the DRep for their votes where the file behind a vote could be read */
export type GovAction = Overview["actions"][number] & { poolVoteReasons?: string; drepVoteReasons?: string };

export interface GovernanceData {
  currentEpoch: number;
  actions: GovAction[];
  /** Whose votes the actions carry: an address with its DRep and pool, or this site's pool if no address was asked for */
  voter: {
    /** What was asked for, a `$handle` keeps its name. Null for the general page */
    label: string | null;
    stakeAddress: string | null;
    /** True when a DRep was asked for instead of an address: the page shows how that DRep voted */
    drepOnly: boolean;
    vote: DrepKind;
    drepId: string | null;
    drepName: string | null;
    poolHash: string | null;
    poolTicker: string | null;
  };
}

const ANCHOR_TIMEOUT_MS = 4000;
const ANCHOR_BYTES = 200_000;
const REASONS_LENGTH = 6000;

/** Metadata files read once, kept for as long as the server runs: an anchor never changes. */
const anchorBodies = new Map<string, Record<string, unknown> | null>();

/** The body of a metadata file (CIP-100 and its extensions), read from the IPFS node or the web. Null when it cannot be read. */
async function anchorBody(url: string) {
  if (anchorBodies.has(url)) return anchorBodies.get(url)!;
  let found: Record<string, unknown> | null = null;
  try {
    const ipfsApi = ipfsApiUrl();
    const cid = url.startsWith("ipfs://") ? url.slice("ipfs://".length) : null;
    let response: Response | null = null;
    if (cid && ipfsApi && /^[A-Za-z0-9]+$/.test(cid)) {
      response = await ipfsCat(ipfsApi, cid, ANCHOR_BYTES, ANCHOR_TIMEOUT_MS);
    } else if (url.startsWith("https://")) {
      response = await fetch(url, { signal: AbortSignal.timeout(ANCHOR_TIMEOUT_MS), cache: "no-store" });
    }
    if (response?.ok) {
      const body = (JSON.parse((await response.text()).slice(0, ANCHOR_BYTES)) as { body?: unknown }).body;
      if (body && typeof body === "object" && !Array.isArray(body)) found = body as Record<string, unknown>;
    }
  } catch {
    // unreachable or not the expected format: tried again after the next start of the server
  }
  anchorBodies.set(url, found);
  return found;
}

const anchorText = (value: unknown, length = 2000) => (typeof value === "string" && value.trim() ? value.trim().slice(0, length) : undefined);

/**
 * Title and summary of an action whose metadata db-sync could not fetch.
 * Nothing found is fine, the page describes the action by its type then.
 */
async function anchorTitle(url: string) {
  const body = await anchorBody(url);
  return body ? { title: anchorText(body.title), summary: anchorText(body.abstract) } : null;
}

/** What a voter wrote about a vote, as plain text: the comment of CIP-100, or the summary and statement of a CIP-136 rationale. */
async function voteReasons(url: string) {
  const body = await anchorBody(url);
  if (!body) return undefined;
  const parts = [body.comment, body.summary, body.rationaleStatement, body.rationale, body.motivation].map((part) => anchorText(part, REASONS_LENGTH)).filter((part): part is string => !!part);
  return parts.length ? parts.join("\n\n").slice(0, REASONS_LENGTH) : undefined;
}

/** The actions with the votes of an address, or of this site's pool without one. */
export async function loadGovernance(input?: string): Promise<GovernanceData | { error: string }> {
  let voter: GovernanceData["voter"] = { label: null, stakeAddress: null, drepOnly: false, vote: "none", drepId: null, drepName: null, poolHash: POOL_ID, poolTicker: null };

  if (input && isDrepId(input.trim())) {
    const drepId = input.trim();
    voter = { label: drepId, stakeAddress: null, drepOnly: true, vote: "drep", drepId, drepName: null, poolHash: null, poolTicker: null };
  } else if (input) {
    const { stakeAddress, error } = await resolveStakeAddress(input);
    if (!stakeAddress) return { error: error ?? "Address not found." };
    // an address that owns a handle is shown under it, like in the staking check
    const [check, ownHandle] = await Promise.all([
      getStakeCheck(stakeAddress),
      input.trim().startsWith("$") ? input.trim().slice(1).toLowerCase() : loadHandles([stakeAddress]).then((handles) => handles[stakeAddress]),
    ]);
    voter = {
      label: ownHandle ? `$${ownHandle}` : stakeAddress,
      stakeAddress,
      drepOnly: false,
      vote: drepKind(check?.registered ? check.drepId : null),
      drepId: check?.registered ? (check.drepId ?? null) : null,
      drepName: null,
      poolHash: check?.pool?.poolHash ?? null,
      poolTicker: check?.pool?.ticker ?? null,
    };
  }

  const overview = await getGovernance(voter.vote === "drep" ? voter.drepId : null, voter.poolHash);
  if (!overview) return { error: "The governance actions could not be loaded, please try again in a moment." };
  voter.drepName = overview.drepName ?? null;

  const actions = await Promise.all(
    overview.actions.map(async (action): Promise<GovAction> => {
      const [fetched, poolVoteReasons, drepVoteReasons] = await Promise.all([
        action.title || !action.anchorUrl ? null : anchorTitle(action.anchorUrl),
        action.poolVote && action.poolVoteAnchorUrl ? voteReasons(action.poolVoteAnchorUrl) : undefined,
        action.drepVote && action.drepVoteAnchorUrl ? voteReasons(action.drepVoteAnchorUrl) : undefined,
      ]);
      return {
        ...action,
        title: fetched?.title ?? action.title,
        summary: fetched?.summary ?? action.summary,
        ...(poolVoteReasons ? { poolVoteReasons } : {}),
        ...(drepVoteReasons ? { drepVoteReasons } : {}),
      };
    })
  );
  return { currentEpoch: overview.currentEpoch, actions: sortActions(actions, overview.currentEpoch), voter };
}
