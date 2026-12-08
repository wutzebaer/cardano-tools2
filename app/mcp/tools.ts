/**
 * What the tools of the MCP server answer: the same loaders the pages use, turned into plain JSON for an AI agent.
 * Balances stay out, as on the pages that can be shared: an agent learns where an address stakes, not what it holds.
 * Server only.
 */
import { chainJson } from "@cardano/chain";
import { components } from "@cardano/dbsync.schema";
import { getPoolCheck, getPoolList, getPoolPerformance, getTokenDetails, getTokenDetailsByFingerprint, getTokenSearch, getTransactionMetadata, isTransactionConfirmed } from "@cardano/dbsync";
import { LOVELACE_PER_ADA } from "@cardano/format";
import { currentEpoch, explorerAssetUrl, explorerPoolUrl, explorerTxUrl, NETWORK } from "@cardano/network";
import { assetNameText } from "@cardano/readableName";
import { SITE_URL } from "@cardano/site";
import { parseMetadata } from "@cardano/tokenMetadata";
import { isAssetNameHex, isPolicyId, isPoolId, isTxHash } from "@cardano/validation";
import { drepFinding, drepKind, poolFindings, saturation } from "../check/checkLogic";
import { loadCheck, PoolCheck, PoolPerformance } from "../check/loadCheck";
import { loadPrices, loadStatement, type Currency } from "../statement/loadStatement";
import { priceAt } from "../statement/statement";
import { isPaid, monthTotals, rewardEntries, yearTotals } from "../tax/rewardReport";
import { actionStatus, actionTitle, typeLabel, typeText, voteOfAddress, voteOfPool } from "../votes/governanceLogic";
import { loadGovernance } from "../votes/loadGovernance";

/** A failure the agent should read, the message says what to change. */
export class ToolError extends Error {}

const ada = (lovelace: number) => Math.round((lovelace / LOVELACE_PER_ADA) * 1_000_000) / 1_000_000;
const percent = (share: number) => Math.round(share * 10_000) / 100;

function poolFacts(pool: PoolCheck, performance: PoolPerformance | null) {
  return {
    poolId: pool.poolHash,
    ticker: pool.ticker ?? null,
    name: pool.name ?? null,
    homepage: pool.homepage ?? null,
    marginPercent: percent(pool.margin),
    fixedCostAdaPerEpoch: ada(pool.fixedCost),
    pledgeAda: ada(pool.pledge),
    ...(pool.nextMargin != null || pool.nextFixedCost != null
      ? { upcomingChange: { marginPercent: pool.nextMargin != null ? percent(pool.nextMargin) : null, fixedCostAdaPerEpoch: pool.nextFixedCost != null ? ada(pool.nextFixedCost) : null } }
      : {}),
    retiringEpoch: pool.retiringEpoch ?? null,
    activeStakeAda: Math.round(pool.activeStake / LOVELACE_PER_ADA),
    delegators: pool.delegators,
    saturationPercent: percent(saturation(pool)),
    operatorVotesWithDrep: pool.operatorDrepId ? { drepId: pool.operatorDrepId, name: pool.operatorDrepName ?? null } : null,
    performance: performance
      ? {
          epochs: `${performance.fromEpoch}-${performance.toEpoch}`,
          returnPercentPerYear: performance.roa ?? null,
          networkReturnPercentPerYear: performance.networkRoa,
          blocksPerEpoch: performance.blocks,
          lifetimeBlocks: performance.lifetimeBlocks,
          note: "Returns of the past epochs, no promise for the future. A small pool makes blocks irregularly, so its short-term return varies a lot.",
        }
      : null,
    explorer: explorerPoolUrl(pool.poolHash),
  };
}

/** The staking check of an address or `$handle`: pool, its condition, the vote delegation and what stands out. */
export async function checkStaking(address: string) {
  const data = await loadCheck(address);
  if ("error" in data) throw new ToolError(data.error);
  const { check, performance, drepName, findings, alternatives, label, stakeAddress, known } = data;
  const voteFinding = drepFinding(check.drepId, check.drepStatus);
  return {
    address: label,
    stakeAddress,
    knownOnChain: known,
    currentEpoch: check.currentEpoch || currentEpoch(),
    delegated: check.registered && check.pool != null,
    pool: check.pool ? poolFacts(check.pool, performance) : null,
    voteDelegation: { kind: drepKind(check.drepId), drepId: check.drepId ?? null, drepName, drepStatus: check.drepStatus ?? null },
    // what is wrong with the DRep stands with the findings about the pool
    findings: [...findings, ...(voteFinding ? [voteFinding] : [])],
    alternativePools: alternatives.map((option) => poolFacts(option.pool, option.performance)),
    page: `${SITE_URL}/check/${encodeURIComponent(label)}`,
    note: "Balances are left out on purpose. Chain data as of the current epoch; information, not financial advice.",
  };
}

/** A pool by its id or ticker, with fees, saturation, returns and what stands out. Several pools may share a ticker. */
export async function poolInfo(query: string) {
  const text = query.trim().replace(/^\[|\]$/g, "");
  let ids: string[];
  if (isPoolId(text)) {
    ids = [text];
  } else {
    const list = await getPoolList();
    ids = list.filter((pool) => pool.tickerName?.toLowerCase() === text.toLowerCase()).map((pool) => pool.poolHash);
    if (ids.length === 0) throw new ToolError(`No pool with the ticker ${text}. Give a ticker or a pool id (pool1…).`);
  }
  const epoch = currentEpoch();
  const pools = await Promise.all(
    ids.slice(0, 5).map(async (id) => {
      const [pool, performance] = await Promise.all([getPoolCheck(id), getPoolPerformance(id)]);
      if (!pool) return null;
      return { ...poolFacts(pool, performance), findings: poolFindings(pool, performance, epoch) };
    })
  );
  const found = pools.filter((pool) => pool != null);
  if (found.length === 0) throw new ToolError(`The pool ${text} is not known to the chain data.`);
  return { currentEpoch: epoch, pools: found };
}

/** Governance actions with the votes of an address's DRep and pool, or of the pool behind this site without one. */
export async function governance(address: string | undefined, includeClosed: boolean) {
  const data = await loadGovernance(address);
  if ("error" in data) throw new ToolError(data.error);
  const { voter } = data;
  const actions = data.actions
    .map((action) => ({ action, status: actionStatus(action, data.currentEpoch) }))
    .filter(({ status }) => includeClosed || status.state === "open")
    .map(({ action, status }) => ({
      id: `${action.txHash}#${action.index}`,
      title: actionTitle(action),
      type: typeLabel(action.type),
      whatItDoes: typeText(action.type),
      summary: action.summary ?? null,
      status: status.label,
      statusText: status.text,
      submittedEpoch: action.submittedEpoch,
      votingEndsEpoch: action.expiresEpoch,
      ...(action.withdrawal ? { treasuryWithdrawalAda: Math.round(action.withdrawal / LOVELACE_PER_ADA) } : {}),
      votesCast: {
        dreps: { yes: action.drepYes, no: action.drepNo, abstain: action.drepAbstain },
        pools: { yes: action.poolYes, no: action.poolNo, abstain: action.poolAbstain },
        constitutionalCommittee: { yes: action.committeeYes, no: action.committeeNo },
      },
      ...(voter.drepOnly
        ? { thisDrep: voteOfAddress("drep", action.drepVote, status.state) }
        : {
            ...(voter.stakeAddress ? { yourDrep: voteOfAddress(voter.vote, action.drepVote, status.state) } : {}),
            [voter.stakeAddress ? "yourPool" : "poolTools"]: voter.poolHash ? voteOfPool(action.type, action.poolVote, status.state) : "not delegated to a pool",
          }),
      metadata: action.anchorUrl ?? null,
    }));
  return {
    currentEpoch: data.currentEpoch,
    voter: voter.label
      ? { address: voter.label, voteDelegation: voter.vote, drepId: voter.drepId, drepName: voter.drepName, pool: voter.poolTicker ?? voter.poolHash }
      : { note: "No address given: the pool votes are those of [TOOLS], the stake pool behind this site." },
    actions,
    page: `${SITE_URL}/votes${voter.label ? `/${encodeURIComponent(voter.label)}` : ""}`,
  };
}

type TokenListItem = components["schemas"]["TokenListItem"];

export const tokenItem = (token: TokenListItem) => ({
  name: token.name ?? assetNameText(token.maName) ?? null,
  fingerprint: token.maFingerprint,
  policyId: token.maPolicyId,
  assetNameHex: token.maName,
  quantity: token.quantity,
  cip: token.cip ?? null,
  image: token.image ?? null,
});

/** The tokens of a policy (a collection), or one token by its fingerprint or `$handle`, the newest first. */
export async function tokenSearch(query: string) {
  const text = query.trim();
  if (!isPolicyId(text) && !/^asset1[0-9a-z]{38}$/.test(text) && !/^\$[a-z0-9_.-]{1,15}$/i.test(text)) {
    throw new ToolError("Give a policy id (56 hex characters), a fingerprint (asset1…) or an ADA Handle ($name). Searching by token name is not supported.");
  }
  const tokens = await getTokenSearch(encodeURIComponent(text.startsWith("$") ? text.toLowerCase() : text));
  return { query: text, tokens: tokens.slice(0, 25).map(tokenItem), more: tokens.length > 25 };
}

/** One token by its fingerprint (asset1…) or by policy id and asset name. */
export async function tokenDetails(id: string) {
  const text = id.trim();
  let details: components["schemas"]["TokenDetails"] | null = null;
  try {
    if (/^asset1[0-9a-z]{38}$/.test(text)) {
      details = await getTokenDetailsByFingerprint(text);
    } else {
      const [policyId, assetName = ""] = text.includes(".") ? text.split(".") : [text.slice(0, 56), text.slice(56)];
      if (!isPolicyId(policyId) || (assetName !== "" && !isAssetNameHex(assetName))) {
        throw new ToolError("Give a fingerprint (asset1…) or a policy id followed by the asset name in hex, as policyId.assetNameHex.");
      }
      details = await getTokenDetails(policyId, assetName);
    }
  } catch (error) {
    if (error instanceof ToolError) throw error;
    details = null;
  }
  if (!details?.maPolicyId) throw new ToolError(`The token ${text} was not found.`);
  const metadata = parseMetadata(details.metadata, details.maPolicyId, details.maName);
  return {
    name: (typeof metadata.name === "string" ? metadata.name : null) ?? assetNameText(details.maName) ?? null,
    fingerprint: details.fingerprint,
    policyId: details.maPolicyId,
    assetNameHex: details.maName,
    totalSupply: details.totalSupply,
    standard: details.cip ? `CIP-${details.cip}` : null,
    lastMintTx: details.txHash,
    policyScript: details.maPolicyScript,
    metadata,
    page: `${SITE_URL}/browse/token/${details.fingerprint}`,
    explorer: explorerAssetUrl(details.fingerprint),
  };
}

/** The outputs, metadata and the state of a transaction, and the message in it if it carries one (CIP-20). */
export async function explainTransaction(txHash: string) {
  const hash = txHash.trim().toLowerCase();
  if (!isTxHash(hash)) throw new ToolError("A transaction hash is 64 hex characters.");
  const [outputs, metadataText, confirmed] = await Promise.all([
    chainJson<components["schemas"]["TxOut"][]>(`/transaction/${hash}/outputs`).catch(() => null),
    getTransactionMetadata(hash).catch(() => null),
    isTransactionConfirmed(hash).catch(() => null),
  ]);
  if (!outputs?.length) throw new ToolError(`The transaction ${hash} is not on chain, or not yet.`);
  let metadata: unknown = null;
  try {
    metadata = metadataText ? JSON.parse(metadataText as string) : null;
  } catch {
    metadata = metadataText;
  }
  const values = Array.isArray(metadata) ? metadata : metadata ? [metadata] : [];
  const message = values
    .flatMap((value) => (value && typeof value === "object" && "msg" in value && Array.isArray(value.msg) ? (value.msg as unknown[]) : []))
    .filter((line) => typeof line === "string")
    .join("\n");
  return {
    txHash: hash,
    confirmed,
    outputs: outputs.map((output) => ({ address: output.targetAddress, ada: ada(output.value) })),
    outputsTotalAda: ada(outputs.reduce((sum, output) => sum + output.value, 0)),
    message: message || null,
    metadata: values.length ? values : null,
    note: "Outputs show their ADA only, tokens in them are not listed. Metadata values are given without their labels.",
    explorer: explorerTxUrl(hash),
  };
}

const CURRENCIES: Currency[] = ["EUR", "USD"];

/**
 * Staking rewards of one calendar year (UTC) with their value on the payout day, per month and per payout. What the
 * rewards report page shows, for an agent.
 */
export async function rewardsReport(address: string, year: number, currency: string) {
  const fiat = currency.toUpperCase() as Currency;
  if (!CURRENCIES.includes(fiat)) throw new ToolError("The currency is EUR or USD.");
  const [statement, prices] = await Promise.all([loadStatement([address.trim()]), loadPrices(fiat)]);
  if (!statement.ok) throw new ToolError(statement.error);
  if (!prices.ok) throw new ToolError(prices.error);
  const now = Date.now() / 1000;
  const entries = rewardEntries(statement.value, (unix) => priceAt(prices.value, unix), NETWORK.epochSeconds).filter(
    (entry) => isPaid(entry, now) && new Date(entry.payoutTime).getUTCFullYear() === year
  );
  const total = yearTotals(entries)[0] ?? { year, rewards: 0, lovelace: 0, fiat: 0, unpriced: 0 };
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    address: address.trim(),
    year,
    currency: fiat,
    timeZone: "UTC",
    total: { payouts: total.rewards, ada: ada(total.lovelace), value: round(total.fiat), payoutsWithoutPrice: total.unpriced },
    months: monthTotals(entries, year).map((month) => ({ month: month.month, payouts: month.rewards, ada: ada(month.lovelace), value: round(month.fiat), payoutsWithoutPrice: month.unpriced })),
    payouts: entries.map((entry) => ({
      date: entry.payoutTime.slice(0, 10),
      payoutEpoch: entry.payoutEpoch,
      earnedInEpoch: entry.earnedEpoch,
      kind: entry.operator ? "pool operator reward" : "staking reward",
      ada: ada(entry.lovelace),
      price: entry.price ?? null,
      value: entry.fiat != null ? round(entry.fiat) : null,
    })),
    method:
      "Rewards count when they reach the reward account, two epochs after the epoch they were earned in. Value = ADA price (Kraken daily close, weekly before the last two years) on that day times the reward.",
    note: "Information for a tax return, not tax advice. Whether and how staking rewards are taxed depends on the country.",
    page: `${SITE_URL}/tax`,
  };
}
